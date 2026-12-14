import { observeRoute } from "@/lib/observe-route";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { changePasswordSchema } from "@/lib/validation";
import { appUrl } from "@/lib/oauth";

async function handlePOST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (req.headers.get("sec-fetch-site") === "cross-site" || origin && origin !== new URL(appUrl()).origin) return NextResponse.json({ error: "Open SwapCommunity to change your password." }, { status: 403 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in first", code: "AUTH_REQUIRED" }, { status: 401 });

  const parsed = changePasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check your details" }, { status: 400 });
  }
  const { currentPassword, password } = parsed.data;

  // Passwordless accounts can add their first password from their authenticated session.
  // Existing password accounts must prove they know the current password.
  if (user.passwordHash) {
    if (!currentPassword || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      return NextResponse.json({ error: "Your current password is not correct", field: "currentPassword" }, { status: 400 });
    }
    if (currentPassword === password) {
      return NextResponse.json({ error: "Choose a password you haven't used here before", field: "password" }, { status: 400 });
    }
  }

  const saved = await db.user.updateMany({ where: { id: user.id, passwordHash: user.passwordHash }, data: { passwordHash: await bcrypt.hash(password, 10) } });
  if (!saved.count) return NextResponse.json({ error: "Your password changed in another window. Refresh and try again." }, { status: 409 });
  return NextResponse.json({ ok: true });
}

export const POST = observeRoute("auth.change_password", "/api/auth/change-password", handlePOST);
