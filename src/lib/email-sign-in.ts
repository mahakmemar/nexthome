import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";

export const EMAIL_CODE_LIFETIME_MS = 10 * 60_000;
export const EMAIL_CODE_COOLDOWN_MS = 60_000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;
export const EMAIL_CODE_COOKIE = "swap-email-sign-in";

const browserHash = (secret: string) => createHash("sha256").update(secret).digest("hex");
function codeHash(id: string, email: string, code: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must contain at least 32 characters.");
  // A keyed hash protects a six-digit code against offline guessing from a DB copy.
  return createHmac("sha256", secret).update(`${id}:${email}:${code}`).digest("hex");
}

export async function createEmailSignIn(email: string, browserSecret: string, now = currentTime()) {
  return db.$transaction(async tx => {
    const existing = await tx.emailSignIn.findUnique({ where: { email } });
    if (existing && existing.createdAt.getTime() + EMAIL_CODE_COOLDOWN_MS > now.getTime()) {
      return { retryAfter: Math.ceil((existing.createdAt.getTime() + EMAIL_CODE_COOLDOWN_MS - now.getTime()) / 1000) };
    }
    const id = randomBytes(24).toString("base64url");
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    const data = { id, codeHash: codeHash(id, email, code), browserHash: browserHash(browserSecret), attempts: 0,
      createdAt: now, expiresAt: new Date(now.getTime() + EMAIL_CODE_LIFETIME_MS), usedAt: null };
    await tx.emailSignIn.upsert({ where: { email }, create: { email, ...data }, update: data });
    await tx.emailSignIn.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 86_400_000) } } });
    return { id, code };
  });
}

export async function verifyEmailSignIn(id: string, code: string, browserSecret: string, now = currentTime()) {
  return db.$transaction(async tx => {
    const challenge = await tx.emailSignIn.findUnique({ where: { id } });
    if (!challenge || challenge.usedAt || challenge.expiresAt <= now || challenge.attempts >= EMAIL_CODE_MAX_ATTEMPTS
      || challenge.browserHash !== browserHash(browserSecret)) return null;
    const supplied = codeHash(id, challenge.email, code);
    const valid = timingSafeEqual(Buffer.from(supplied, "hex"), Buffer.from(challenge.codeHash, "hex"));
    // Guard the update as well as the read, so concurrent uses can succeed only once.
    const updated = await tx.emailSignIn.updateMany({
      where: { id, usedAt: null, attempts: { lt: EMAIL_CODE_MAX_ATTEMPTS }, expiresAt: { gt: now }, browserHash: browserHash(browserSecret) },
      data: { attempts: { increment: 1 }, ...(valid ? { usedAt: now } : {}) },
    });
    if (!valid || updated.count !== 1) return null;
    return tx.user.upsert({
      where: { email: challenge.email },
      create: { email: challenge.email, name: challenge.email.split("@")[0] },
      update: {},
      select: { id: true, email: true },
    });
  });
}
