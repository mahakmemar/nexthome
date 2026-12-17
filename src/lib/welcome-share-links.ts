import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { encryptWelcomeToken, decryptWelcomeToken } from "@/lib/welcome-link-crypto";
import { WelcomeError } from "@/lib/welcome-invites";

// Called only from the administrator-protected POST action, never from a page GET.
export async function welcomeShareToken(id: string) {
  return db.$transaction(async tx => {
    const invite = await tx.welcomeInvite.findUnique({ where: { id } });
    if (!invite) throw new WelcomeError("Welcome link not found", 404);
    if (invite.revokedAt || invite.expiresAt <= currentTime()) throw new WelcomeError("This link has expired or was revoked. Create a new invitation to share these ads.", 410);
    if (invite.shareTokenEncrypted) return decryptWelcomeToken(invite.shareTokenEncrypted);
    // Legacy invitations retain their original tokenHash, so existing messages still work.
    const token = randomBytes(32).toString("hex");
    await tx.welcomeInvite.update({ where: { id }, data: { shareTokenHash: createHash("sha256").update(token).digest("hex"), shareTokenEncrypted: encryptWelcomeToken(token) } });
    return token;
  });
}
