import { observeRoute } from "@/lib/observe-route";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { changePasswordSchema } from "@/lib/validation";

async function handlePOST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in first", code: "AUTH_REQUIRED" }, { status: 401 });

  const parsed = changePasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details" }, { status: 400 });
  }
  const { currentPassword, password } = parsed.data;

  // Someone who signed up with Google or Facebook has no password yet, so there is nothing to
  // check. Everyone else has to prove they know the current one.
  if (user.passwordHash) {
    if (!currentPassword || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      return NextResponse.json({ error: "Your current password is not correct", field: "currentPassword" }, { status: 400 });
    }
    if (currentPassword === password) {
      return NextResponse.json({ error: "Choose a password you haven't used here before", field: "password" }, { status: 400 });
    }
  }

  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
  return NextResponse.json({ ok: true });
}

export const POST = observeRoute("auth.change_password", "/api/auth/change-password", handlePOST);
