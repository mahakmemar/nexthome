import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { validatePhotoUrls } from "@/lib/uploads";
import { validateOfferedSlots } from "@/lib/slots";
import { preparedAdSchema, welcomeCreateSchema, welcomePublishSchema } from "@/lib/welcome-schema";
import type { WelcomeInvite } from "@/generated/prisma/client";
import type { z } from "zod";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export class WelcomeError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export async function createWelcomeInvite(input: z.infer<typeof welcomeCreateSchema>, createdById: string) {
  const data = welcomeCreateSchema.parse(input);
  for (const item of data.items) {
    const photos = await validatePhotoUrls(item.photos);
    if (!photos.ok) throw new WelcomeError(photos.error);
  }
  const token = randomBytes(32).toString("hex");
  const invite = await db.welcomeInvite.create({ data: {
    tokenHash: hash(token), name: data.name, email: data.email,
    drafts: JSON.stringify(data.items.map(data => ({ id: randomUUID(), data }))), createdById,
    expiresAt: new Date(currentTime().getTime() + 7 * 86400_000),
  } });
  return { id: invite.id, token, expiresAt: invite.expiresAt };
}
function checkInvite(invite: WelcomeInvite | null) {
  if (!invite || invite.revokedAt || invite.expiresAt <= currentTime()) throw new WelcomeError("This welcome link has expired or is no longer available. Ask for a new link.", 410);
  return invite;
}
function canRecover(invite: WelcomeInvite, secret: string, userId?: string) {
  return invite.userId && (invite.userId === userId || (
    invite.redemptionHash === hash(secret) && invite.redeemedAt &&
    currentTime().getTime() - invite.redeemedAt.getTime() < 10 * 60_000
  ));
}
export async function readWelcomeInvite(token: string, secret: string, userId?: string) {
  const invite = checkInvite(await db.welcomeInvite.findUnique({ where: { tokenHash: hash(token) } }));
  if (invite.redeemedAt && !canRecover(invite, secret, userId)) throw new WelcomeError("These ads have already been published. Sign in to manage them.", 410);
  const drafts = JSON.parse(invite.drafts) as { id: string; data: unknown }[];
  const items = drafts.map(item => preparedAdSchema.parse(item.data));
  const saved = invite.redeemedAt ? await db.adDraft.findMany({ where: { id: { in: drafts.map(d => d.id) }, ownerId: invite.userId! }, select: { id: true, publishedAdId: true } }) : undefined;
  return { name: invite.name, items, authenticated: invite.userId === userId, ...(saved ? { ads: drafts.flatMap((draft, index) => {
    const ad = saved.find(record => record.id === draft.id);
    return ad?.publishedAdId ? [{ id: ad.publishedAdId, title: items[index].title }] : [];
  }) } : {}) };
}

export async function publishWelcomeInvite(input: z.infer<typeof welcomePublishSchema>, signedIn?: { id: string; email: string | null }) {
  const data = welcomePublishSchema.parse(input);
  // One transaction publishes the entire batch, claims the email and redeems the link.
  return db.$transaction(async tx => {
    const invite = checkInvite(await tx.welcomeInvite.findUnique({ where: { tokenHash: hash(data.token) } }));
    if (signedIn && signedIn.email !== invite.email) throw new WelcomeError("You are signed in to another account. Sign out before publishing these ads.", 409);
    const drafts = JSON.parse(invite.drafts) as { id: string; data: unknown }[];
    if (invite.redeemedAt) {
      if (!canRecover(invite, data.browserSecret, signedIn?.id)) throw new WelcomeError("These ads have already been published. Sign in to manage them.", 410);
      const saved = await tx.adDraft.findMany({ where: { id: { in: drafts.map(d => d.id) }, ownerId: invite.userId! }, select: { publishedAdId: true } });
      const ads = await tx.ad.findMany({ where: { id: { in: saved.map(d => d.publishedAdId!) } }, select: { id: true, title: true } });
      return { userId: invite.userId!, ads };
    }
    if (data.timeSlots.length !== drafts.length) throw new WelcomeError("Choose pickup times for every ad");
    const items = [];
    for (const [index, draft] of drafts.entries()) {
      const item = preparedAdSchema.parse(draft.data);
      const slots = validateOfferedSlots(data.timeSlots[index]);
      if (!slots.ok) throw new WelcomeError(slots.error);
      const photos = await validatePhotoUrls(item.photos);
      if (!photos.ok) throw new WelcomeError(photos.error);
      items.push({ ...item, id: draft.id, timeSlots: slots.slots, photos: photos.photos });
    }
    let user = await tx.user.findUnique({ where: { email: invite.email }, select: { id: true } });
    // An invitation can never grant access to an existing account by itself.
    if (user && user.id !== signedIn?.id) throw new WelcomeError("An account already uses this email. Sign in with your email link, then return here to publish.", 401);
    user ??= await tx.user.create({ data: { name: invite.name, email: invite.email }, select: { id: true } });
    const claimed = await tx.welcomeInvite.updateMany({ where: { id: invite.id, redeemedAt: null, revokedAt: null }, data: { redeemedAt: currentTime(), redemptionHash: hash(data.browserSecret), userId: user.id } });
    if (!claimed.count) throw new WelcomeError("This link has already been used. Refresh to see your ads.", 409);
    const ads = [];
    for (const item of items) {
      const price = item.priceMode === "pay" ? -item.price : item.price;
      const ad = await tx.ad.create({ data: {
        title: item.title, description: item.description, category: "GIVE_AWAY", size: item.size,
        photos: JSON.stringify(item.photos), address: item.address, publicArea: item.publicArea || null,
        latitude: item.latitude, longitude: item.longitude, timeSlots: JSON.stringify(item.timeSlots),
        price, serviceFee: 0, total: price, posterId: user.id, createdAt: currentTime(),
      }, select: { id: true, title: true } });
      await tx.adDraft.create({ data: { id: item.id, ownerId: user.id, data: JSON.stringify(item), publishedAdId: ad.id } });
      ads.push(ad);
    }
    return { userId: user.id, ads };
  });
}
