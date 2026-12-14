import { trackPickupFromRequest } from "@/lib/pickup-funnel-request";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { forgotPasswordSchema } from "@/lib/validation";
import { clientKey, tooMany } from "@/lib/rate-limit";
import { emailDeliveryAvailable } from "@/lib/mailer";

// New pickup visitors can create an account immediately; existing emails must verify a link.
// This response reveals whether an email is registered, so it is rate limited.
async function handlePOST(req: NextRequest) {
  if (tooMany(`check-email:${clientKey(req)}`, 30, 60_000)) {
    return NextResponse.json({ error: "Too many tries. Wait a minute and try again." }, { status: 429 });
  }
  const parsed = forgotPasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Enter a valid email address" }, { status: 400 });
  }
  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  await trackPickupFromRequest("email_submitted");
  return NextResponse.json({ exists: Boolean(user), hasPassword: Boolean(user?.passwordHash), emailCodeAvailable: emailDeliveryAvailable() });
}
import { observeRoute } from "@/lib/observe-route";

export const POST = observeRoute("auth.check_email", "/api/auth/check-email", handlePOST);
