import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifyEmailSignIn, EMAIL_CODE_COOKIE } from "@/lib/email-sign-in";
import { startSession } from "@/lib/session";
import { clientKey, tooMany } from "@/lib/rate-limit";
import { appUrl } from "@/lib/oauth";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (req.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(appUrl()).origin)) {
    return NextResponse.json({ error: "Open SwapCommunity to verify your code." }, { status: 403 });
  }
  if (tooMany(`email-code:verify:${clientKey(req)}`, 40, 15 * 60_000)) {
    return NextResponse.json({ error: "Too many tries. Please try again later." }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  if (typeof body?.code !== "string" || !/^\d{6}$/.test(body.code)) {
    return NextResponse.json({ error: "Enter the six-digit code from your email." }, { status: 400 });
  }
  const store = await cookies();
  const [id, browserSecret] = (store.get(EMAIL_CODE_COOKIE)?.value ?? "").split(".");
  const user = id && browserSecret ? await verifyEmailSignIn(id, body.code, browserSecret) : null;
  if (!user) return NextResponse.json({ error: "This code is invalid, expired, or already used. Check the latest email or request a new code." }, { status: 400 });
  await startSession(user.id, "email_code");
  store.set(EMAIL_CODE_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production" && process.env.SIMULATE !== "1", sameSite: "lax", path: "/api/auth/email-code", maxAge: 0 });
  return NextResponse.json({ id: user.id, email: user.email });
}

export const POST = observeRoute("auth.email_code.verify", "/api/auth/email-code/verify", handlePOST);
