import { NextRequest, NextResponse } from "next/server";
import { appUrl } from "@/lib/oauth";
import { getSessionUser, startSession } from "@/lib/session";
import { createPickupAccount } from "@/lib/pickup-signup";
import { pickupSignupSchema } from "@/lib/validation";
import { trackPickupFromRequest } from "@/lib/pickup-funnel-request";
import { clientKey, tooMany } from "@/lib/rate-limit";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(request: NextRequest) {
  if (request.headers.get("origin") !== new URL(appUrl()).origin || request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Open SwapCommunity to continue." }, { status: 403 });
  }
  if (tooMany(`pickup-signup:${clientKey(request)}`, 20, 15 * 60_000)) return NextResponse.json({ error: "Too many signup attempts. Please try again later." }, { status: 429 });
  if (await getSessionUser()) return NextResponse.json({ error: "You're already signed in. Return to the ad to confirm your pickup." }, { status: 409 });
  const parsed = pickupSignupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and choose a pickup time." }, { status: 400 });
  const result = await createPickupAccount(parsed.data);
  if ("error" in result) return NextResponse.json({
    error: result.error === "ACCOUNT_EXISTS" ? "This email already has an account. Continue again to sign in." : "This pickup time is no longer available. Return to the ad to choose a time.",
    code: result.error,
  }, { status: 409 });
  await trackPickupFromRequest("email_submitted");
  await startSession(result.user.id, "email_signup");
  return NextResponse.json(result.user, { status: 201, headers: { "Cache-Control": "no-store" } });
}
export const POST = observeRoute("auth.pickup_signup", "/api/auth/signup-pickup", handlePOST);
