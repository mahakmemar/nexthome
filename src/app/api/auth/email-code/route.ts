import { randomBytes, createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { forgotPasswordSchema } from "@/lib/validation";
import { createEmailSignIn, EMAIL_CODE_COOKIE, EMAIL_CODE_LIFETIME_MS } from "@/lib/email-sign-in";
import { emailDeliveryAvailable, sendMail } from "@/lib/mailer";
import { clientKey, tooMany } from "@/lib/rate-limit";
import { appUrl } from "@/lib/oauth";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (req.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(appUrl()).origin)) {
    return NextResponse.json({ error: "Open SwapCommunity to request a sign-in code." }, { status: 403 });
  }
  const parsed = forgotPasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.email.length > 254) return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  if (!emailDeliveryAvailable()) return NextResponse.json({ error: "Email sign-in is temporarily unavailable. Please try again later." }, { status: 503 });
  const email = parsed.data.email;
  const emailKey = createHash("sha256").update(email).digest("hex");
  if (tooMany(`email-code:ip:${clientKey(req)}`, 20, 15 * 60_000) || tooMany(`email-code:email:${emailKey}`, 6, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many code requests. Please try again later." }, { status: 429 });
  }
  const browserSecret = randomBytes(32).toString("base64url");
  const challenge = await createEmailSignIn(email, browserSecret);
  if ("retryAfter" in challenge) {
    return NextResponse.json({ error: `Wait ${challenge.retryAfter} seconds before requesting another code.` }, { status: 429, headers: { "Retry-After": String(challenge.retryAfter) } });
  }
  let sent = false;
  try {
    sent = await sendMail({ to: email, subject: "Your SwapCommunity sign-in code",
      text: `Your SwapCommunity sign-in code is ${challenge.code}.\n\nEnter it in the browser where you requested it. It works once and expires in 10 minutes.\n\nIf you didn't request this code, you can ignore this email.` });
  } catch { /* Delivery errors must not authenticate a visitor or claim a code was sent. */ }
  if (!sent) {
    await db.emailSignIn.deleteMany({ where: { id: challenge.id } });
    return NextResponse.json({ error: "We couldn't send your sign-in code. Please try again." }, { status: 503 });
  }
  (await cookies()).set(EMAIL_CODE_COOKIE, `${challenge.id}.${browserSecret}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production" && process.env.SIMULATE !== "1",
    sameSite: "lax", path: "/api/auth/email-code", maxAge: EMAIL_CODE_LIFETIME_MS / 1000,
  });
  return NextResponse.json({ ok: true });
}

export const POST = observeRoute("auth.email_code.request", "/api/auth/email-code", handlePOST);
