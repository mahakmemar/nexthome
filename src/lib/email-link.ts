import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { safeNext } from "@/lib/redirect";

export const EMAIL_LINK_LIFETIME_MS = 15 * 60_000;
export const EMAIL_LINK_COOLDOWN_MS = 60_000;
export const EMAIL_LINK_COOKIE = "swap-email-link";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function createEmailLink(email: string, browserSecret: string, next: unknown, pickupToken?: string, now = currentTime()) {
  return db.$transaction(async tx => {
    const existing = await tx.emailSignInLink.findUnique({ where: { email } });
    if (existing && existing.createdAt.getTime() + EMAIL_LINK_COOLDOWN_MS > now.getTime()) {
      return { retryAfter: Math.ceil((existing.createdAt.getTime() + EMAIL_LINK_COOLDOWN_MS - now.getTime()) / 1000) };
    }
    const token = randomBytes(32).toString("base64url");
    const data = { tokenHash: hash(token), browserHash: hash(browserSecret), next: safeNext(next),
      pickupToken: pickupToken && pickupToken.length <= 1024 ? pickupToken : null,
      createdAt: now, expiresAt: new Date(now.getTime() + EMAIL_LINK_LIFETIME_MS), usedAt: null };
    await tx.emailSignInLink.upsert({ where: { email }, create: { email, ...data }, update: data });
    await tx.emailSignInLink.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 86_400_000) } } });
    return { token, tokenHash: data.tokenHash };
  });
}

export async function verifyEmailLink(token: string, browserSecret: string, confirmed = false, now = currentTime()) {
  if (!/^[a-zA-Z0-9_-]{43}$/.test(token)) return null;
  return db.$transaction(async tx => {
    const link = await tx.emailSignInLink.findUnique({ where: { tokenHash: hash(token) } });
    if (!link || link.usedAt || link.expiresAt <= now) return null;
    // Prevent login CSRF when a link is opened on a different browser or device.
    // Ordinary email previews cannot consume a link: verification is a same-origin POST.
    if (link.browserHash !== hash(browserSecret) && !confirmed) return { needsConfirmation: true as const, email: link.email };
    const consumed = await tx.emailSignInLink.updateMany({
      where: { tokenHash: link.tokenHash, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now },
    });
    if (consumed.count !== 1) return null;
    const user = await tx.user.upsert({ where: { email: link.email },
      create: { email: link.email, name: link.email.split("@")[0] }, update: {}, select: { id: true, email: true } });
    return { needsConfirmation: false as const, user, next: safeNext(link.next), pickupToken: link.pickupToken };
  });
}
