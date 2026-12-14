import fs from "node:fs";
import path from "node:path";
import { isSimulate } from "@/lib/sim/state";
import { observeOperation } from "@/lib/observe-operation";

// Server-only. Sends an email through Resend when RESEND_API_KEY is set. Without a key nothing
// leaves this computer: simulate mode keeps the mail in .sim/outbox.json (read by the tests at
// /api/sim/outbox) and a normal dev run prints it in the server log.

export type Mail = { to: string; subject: string; text: string };

const OUTBOX = path.join(process.cwd(), ".sim", "outbox.json");

export function readOutbox(): (Mail & { sentAt: string })[] {
  try {
    return JSON.parse(fs.readFileSync(OUTBOX, "utf8"));
  } catch {
    return [];
  }
}

export function emailDeliveryAvailable() {
  return isSimulate() || Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

export async function sendMail(mail: Mail) {
  return observeOperation("email.send", {}, async span => {
    if (isSimulate()) {
      fs.mkdirSync(path.dirname(OUTBOX), { recursive: true });
      fs.writeFileSync(OUTBOX, JSON.stringify([...readOutbox(), { ...mail, sentAt: new Date().toISOString() }], null, 2));
      span.setAttribute("app.outcome", "simulated");
      return true;
    }
    const key = process.env.RESEND_API_KEY?.trim();
    if (!key) {
      span.setAttribute("app.outcome", "not_configured");
      // Never print a reset link in a production log.
      if (process.env.NODE_ENV !== "production") {
        console.log(`\n[email not configured] To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
      }
      return false;
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: mail.to, subject: mail.subject, text: mail.text }),
    });
    span.setAttributes({ "http.response.status_code": res.status, "app.outcome": res.ok ? "success" : "error" });
    if (!res.ok) console.error("Sending email failed:", res.status);
    return res.ok;
  });
}
