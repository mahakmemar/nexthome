import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifyEmailLink, EMAIL_LINK_COOKIE } from "@/lib/email-link";
import { startSession } from "@/lib/session";
import { clientKey, tooMany } from "@/lib/rate-limit";
import { appUrl } from "@/lib/oauth";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (req.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(appUrl()).origin)) {
    return NextResponse.json({ error: "Open your verification link on SwapCommunity." }, { status: 403 });
  }
  if (tooMany(`email-link:verify:${clientKey(req)}`, 40, 15 * 60_000)) return NextResponse.json({ error: "Too many tries. Please try again later." }, { status: 429 });
  const body = await req.json().catch(() => null);
  if (typeof body?.token !== "string" || !/^[a-zA-Z0-9_-]{43}$/.test(body.token)) {
    return NextResponse.json({ error: "This sign-in link is invalid. Please request a new one." }, { status: 400 });
  }
  const store = await cookies();
  const result = await verifyEmailLink(body.token, store.get(EMAIL_LINK_COOKIE)?.value ?? "", body.confirmed === true);
  if (!result) return NextResponse.json({ error: "This sign-in link has expired or was already used. Please request a new one." }, { status: 400 });
  if (result.needsConfirmation) return NextResponse.json({ needsConfirmation: true, email: result.email }, { headers: { "Cache-Control": "no-store" } });
  await startSession(result.user.id, "email_link", result.pickupToken ?? undefined);
  store.set(EMAIL_LINK_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production" && process.env.SIMULATE !== "1",
    sameSite: "lax", path: "/api/auth/email-link", maxAge: 0 });
  return NextResponse.json({ id: result.user.id, email: result.user.email, next: result.next }, { headers: { "Cache-Control": "no-store" } });
}
export const POST = observeRoute("auth.email_link.verify", "/api/auth/email-link/verify", handlePOST);
