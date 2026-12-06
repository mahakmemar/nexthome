import { observeRoute } from "@/lib/observe-route";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { resetPasswordSchema } from "@/lib/validation";
import { findValidReset, markResetUsed } from "@/lib/password-reset";

async function handlePOST(req: NextRequest) {
  const parsed = resetPasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details" }, { status: 400 });
  }

  const reset = await findValidReset(parsed.data.token);
  if (!reset || !(await markResetUsed(reset.id))) {
    return NextResponse.json(
      { error: "This link has expired or was already used. Ask for a new one.", code: "LINK_INVALID" },
      { status: 400 },
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  await db.user.update({ where: { id: reset.userId }, data: { passwordHash } });
  // Any other unused links for this person are void now.
  await db.passwordReset.deleteMany({ where: { userId: reset.userId, usedAt: null } });
  return NextResponse.json({ ok: true });
}

export const POST = observeRoute("auth.reset_password", "/api/auth/reset-password", handlePOST);
