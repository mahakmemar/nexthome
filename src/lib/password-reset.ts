import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { currentMs } from "@/lib/now";

// Server-only. The link a person receives holds a random token; the database holds only its hash.

export const RESET_LINK_LIFETIME_MS = 60 * 60 * 1000; // 1 hour
/** Asking again within this time of the last request is ignored, so nobody can flood an inbox. */
export const RESET_REQUEST_COOLDOWN_MS = 60 * 1000;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Makes a new link for this user, or returns null if one was just sent. Older links stop working. */
export async function createResetToken(userId: string): Promise<string | null> {
  const now = currentMs();
  const recent = await db.passwordReset.findFirst({
    where: { userId, createdAt: { gt: new Date(Date.now() - RESET_REQUEST_COOLDOWN_MS) } },
  });
  if (recent) return null;

  const token = randomBytes(32).toString("base64url");
  await db.$transaction([
    db.passwordReset.deleteMany({ where: { userId, usedAt: null } }),
    db.passwordReset.create({
      data: { userId, tokenHash: hash(token), expiresAt: new Date(now + RESET_LINK_LIFETIME_MS) },
    }),
  ]);
  return token;
}

/** The reset record for a token that is genuine, unused and unexpired, otherwise null. */
export async function findValidReset(token: string) {
  const reset = await db.passwordReset.findUnique({ where: { tokenHash: hash(token) } });
  if (!reset || reset.usedAt || reset.expiresAt.getTime() < currentMs()) return null;
  return reset;
}

export async function markResetUsed(id: string) {
  // Only the first use counts, even if two requests arrive together.
  const done = await db.passwordReset.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
  return done.count === 1;
}
