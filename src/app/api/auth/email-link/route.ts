import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { forgotPasswordSchema } from "@/lib/validation";
import { createEmailLink, EMAIL_LINK_COOKIE, EMAIL_LINK_LIFETIME_MS } from "@/lib/email-link";
import { emailDeliveryAvailable, sendMail } from "@/lib/mailer";
import { clientKey, tooMany } from "@/lib/rate-limit";
import { appUrl } from "@/lib/oauth";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (req.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(appUrl()).origin)) {
    return NextResponse.json({ error: "Open SwapCommunity to request a sign-in link." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success || parsed.data.email.length > 254 || typeof body?.next === "string" && body.next.length > 2048) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (!emailDeliveryAvailable()) return NextResponse.json({ error: "We can't send sign-in emails right now. Please try again later." }, { status: 503 });
  const email = parsed.data.email;
  const emailKey = createHash("sha256").update(email).digest("hex");
  if (tooMany(`email-link:ip:${clientKey(req)}`, 20, 15 * 60_000) || tooMany(`email-link:email:${emailKey}`, 6, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many link requests. Please try again later." }, { status: 429 });
  }
  const browserSecret = randomBytes(32).toString("base64url");
  const challenge = await createEmailLink(email, browserSecret, body.next, req.headers.get("x-swap-pickup-journey") ?? undefined);
  if ("retryAfter" in challenge) return NextResponse.json({ error: `Wait ${challenge.retryAfter} seconds before requesting another link.` },
    { status: 429, headers: { "Retry-After": String(challenge.retryAfter) } });
  const link = new URL("/email-sign-in", appUrl());
  // Fragments never reach HTTP servers, access logs, or referrer headers.
  link.hash = new URLSearchParams({ token: challenge.token }).toString();
  let sent = false;
  try {
    sent = await sendMail({ to: email, subject: "Your SwapCommunity sign-in link",
      text: `Sign in to SwapCommunity by clicking this verification link:\n\n${link}\n\nNo password needed. This link works once and expires in 15 minutes.\n\nIf you didn't request this email, you can ignore it.` });
  } catch { /* Never authenticate or claim delivery when the provider fails. */ }
  if (!sent) {
    await db.emailSignInLink.deleteMany({ where: { tokenHash: challenge.tokenHash } });
    return NextResponse.json({ error: "We couldn't send your sign-in link. Please try again." }, { status: 503 });
  }
  (await cookies()).set(EMAIL_LINK_COOKIE, browserSecret, { httpOnly: true,
    secure: process.env.NODE_ENV === "production" && process.env.SIMULATE !== "1", sameSite: "lax",
    path: "/api/auth/email-link", maxAge: EMAIL_LINK_LIFETIME_MS / 1000 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
export const POST = observeRoute("auth.email_link.request", "/api/auth/email-link", handlePOST);
