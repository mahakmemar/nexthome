import { observeRoute } from "@/lib/observe-route";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { forgotPasswordSchema } from "@/lib/validation";
import { createResetToken } from "@/lib/password-reset";
import { sendMail } from "@/lib/mailer";
import { appUrl } from "@/lib/oauth";

// Always answers the same way, whether or not the email has an account, so this can't be used
// to find out who is registered.
const SAME_ANSWER = { ok: true };

async function handlePOST(req: NextRequest) {
  const parsed = forgotPasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Enter a valid email address" }, { status: 400 });
  }

  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (user?.email) {
    const token = await createResetToken(user.id);
    if (token) {
      await sendMail({
        to: user.email,
        subject: "Reset your SwapCommunity password",
        text:
          `Hi ${user.name},\n\nUse this link to choose a new password. It works once and expires in 1 hour:\n\n` +
          `${appUrl()}/reset-password?token=${token}\n\n` +
          `If you didn't ask for this, you can ignore this email. Your password stays the same.`,
      });
    }
  }
  return NextResponse.json(SAME_ANSWER);
}

export const POST = observeRoute("auth.forgot_password", "/api/auth/forgot-password", handlePOST);
