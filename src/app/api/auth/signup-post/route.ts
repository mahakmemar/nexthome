import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { appUrl } from "@/lib/oauth";
import { getSessionUser, startSession } from "@/lib/session";
import { forgotPasswordSchema } from "@/lib/validation";
import { POSTING_SIGNUP_PATHS } from "@/lib/posting-signup-context";
import { currentTime } from "@/lib/now";
import { clientKey, tooMany } from "@/lib/rate-limit";
import { observeRoute } from "@/lib/observe-route";

const input = forgotPasswordSchema.extend({ email: forgotPasswordSchema.shape.email.max(254), next: z.enum(POSTING_SIGNUP_PATHS) });
async function handlePOST(request: NextRequest) {
  if (request.headers.get("origin") !== new URL(appUrl()).origin || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Open SwapCommunity to continue." }, { status: 403 });
  }
  if (tooMany(`posting-signup:${clientKey(request)}`, 20, 15 * 60_000)) return NextResponse.json({ error: "Too many signup attempts. Please try again later." }, { status: 429 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and return to ad creation." }, { status: 400 });
  if (await getSessionUser()) return NextResponse.json({ error: "You're already signed in. Return to your ads." }, { status: 409 });
  const exists = () => NextResponse.json({ error: "This email already has an account. Sign in with an email link.", code: "ACCOUNT_EXISTS" }, { status: 409 });
  if (await db.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } })) return exists();
  let user;
  try {
    // Never upsert: a new email is sufficient only for creating a NEW account.
    user = await db.user.create({ data: { email: parsed.data.email, name: parsed.data.email.split("@")[0], createdAt: currentTime() }, select: { id: true } });
  } catch (error) {
    // A simultaneous signup may have claimed the email. That account must verify a link.
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return exists();
    throw error;
  }
  await startSession(user.id, "email_signup");
  return NextResponse.json({ id: user.id, next: parsed.data.next }, { status: 201 });
}
export const POST = observeRoute("auth.posting_signup", "/api/auth/signup-post", handlePOST);
