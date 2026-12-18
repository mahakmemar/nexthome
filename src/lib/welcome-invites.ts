import { createHash, randomBytes, randomUUID } from "node:crypto";
import { encryptWelcomeToken } from "@/lib/welcome-link-crypto";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { validatePhotoUrls } from "@/lib/uploads";
import { validateOfferedSlots } from "@/lib/slots";
import { preparedAdSchema, welcomeCreateSchema, welcomePublishSchema, welcomeEditSchema } from "@/lib/welcome-schema";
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
    tokenHash: hash(token), shareTokenHash: hash(token), shareTokenEncrypted: encryptWelcomeToken(token), name: data.name, email: data.email,
    drafts: JSON.stringify(data.items.map(data => ({ id: randomUUID(), data }))), createdById,
    expiresAt: new Date(currentTime().getTime() + 7 * 86400_000),
  } });
  return { id: invite.id, token, expiresAt: invite.expiresAt };
}
function checkInvite(invite: WelcomeInvite | null) {
  if (!invite || invite.revokedAt || invite.expiresAt <= currentTime()) throw new WelcomeError("This welcome link has expired or is no longer available. Ask for a new link.", 410);
  return invite;
}
export async function readWelcomeInvite(token: string, secret: string, userId?: string, recordAccess = false) {
  if (!/^[a-f0-9]{64}$/.test(secret)) throw new WelcomeError("Invalid welcome access", 400);
  const invite = checkInvite(await db.welcomeInvite.findFirst({ where: { OR: [{ tokenHash: hash(token) }, { shareTokenHash: hash(token) }] } }));
  if (invite.redeemedAt && invite.userId !== userId) throw new WelcomeError("These ads have already been published. Sign in to manage them.", 410);
  const drafts = JSON.parse(invite.drafts) as { id: string; data: unknown }[];
  const items = drafts.map(item => preparedAdSchema.parse(item.data));
  if (recordAccess) {
    const now = currentTime();
    await db.$transaction(async tx => {
      // Keep the first opening stable across reloads and concurrent requests.
      await tx.welcomeInvite.updateMany({ where: { id: invite.id, firstOpenedAt: null }, data: { firstOpenedAt: now } });
      await tx.welcomeInvite.updateMany({ where: { id: invite.id, OR: [{ lastOpenedAt: null }, { lastOpenedAt: { lt: now } }] }, data: { lastOpenedAt: now } });
    });
  }
  const saved = invite.redeemedAt ? await db.adDraft.findMany({ where: { id: { in: drafts.map(d => d.id) }, ownerId: invite.userId! }, select: { id: true, publishedAdId: true } }) : undefined;
  const existing = saved ? await db.ad.findMany({ where: { id: { in: saved.flatMap(draft => draft.publishedAdId ? [draft.publishedAdId] : []) } }, select: { id: true } }) : [];
  const available = new Set(existing.map(ad => ad.id));
  return { name: invite.name, itemIds: drafts.map(draft => draft.id), draftVersion: invite.draftVersion, items, authenticated: invite.userId === userId, ...(saved ? { removedCount: drafts.length - existing.length, ads: drafts.flatMap((draft, index) => {
    const ad = saved.find(record => record.id === draft.id);
    return ad?.publishedAdId && available.has(ad.publishedAdId) ? [{ id: ad.publishedAdId, title: items[index].title }] : [];
  }) } : {}) };
}

export async function publishWelcomeInvite(input: z.input<typeof welcomePublishSchema>, signedIn?: { id: string; email: string | null }) {
  const data = welcomePublishSchema.parse(input);
  if (!signedIn) throw new WelcomeError("Choose Facebook to publish your reviewed ads.", 401);
  // The authenticated identity claims the guest bundle; invitation email is contact information only.
  return db.$transaction(async tx => {
    const invite = checkInvite(await tx.welcomeInvite.findFirst({ where: { OR: [{ tokenHash: hash(data.token) }, { shareTokenHash: hash(data.token) }] } }));
    const drafts = JSON.parse(invite.drafts) as { id: string; data: unknown }[];
    if (invite.redeemedAt) {
      if (invite.userId !== signedIn.id) throw new WelcomeError("These ads have already been published. Sign in to manage them.", 410);
      const saved = await tx.adDraft.findMany({ where: { id: { in: drafts.map(d => d.id) }, ownerId: invite.userId! }, select: { publishedAdId: true } });
      const ads = await tx.ad.findMany({ where: { id: { in: saved.map(d => d.publishedAdId!) } }, select: { id: true, title: true } });
      return { userId: invite.userId!, ads };
    }
    if (data.expectedVersion !== invite.draftVersion) throw new WelcomeError("An ad was updated. Refresh and review the latest details before publishing.", 409);
    if (invite.userId && invite.userId !== signedIn.id) throw new WelcomeError("Sign in with the account that published this seller’s previous ads.", 403);
    if (data.timeSlots.length !== drafts.length) throw new WelcomeError("Choose pickup times for every ad");
    const items = [];
    for (const [index, draft] of drafts.entries()) {
      const item = preparedAdSchema.parse(draft.data);
      if (item.address.trim().length < 3) throw new WelcomeError("Add your exact pickup address to every ad before publishing.");
      const slots = validateOfferedSlots(data.timeSlots[index]);
      if (!slots.ok) throw new WelcomeError(slots.error);
      const photos = await validatePhotoUrls(item.photos);
      if (!photos.ok) throw new WelcomeError(photos.error);
      items.push({ ...item, id: draft.id, timeSlots: slots.slots, photos: photos.photos });
    }
    const user = await tx.user.findUnique({ where: { id: signedIn.id }, select: { id: true } });
    if (!user) throw new WelcomeError("Sign in again to publish your ads.", 401);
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


export async function editWelcomeDraft(input: z.input<typeof welcomeEditSchema>) {
  const data = welcomeEditSchema.parse(input);
  return db.$transaction(async tx => {
    const invite = checkInvite(await tx.welcomeInvite.findFirst({ where: { OR: [{ tokenHash: hash(data.token) }, { shareTokenHash: hash(data.token) }] } }));
    if (invite.redeemedAt) throw new WelcomeError("This ad is already published. Sign in and edit it from My ads.", 409);
    if (invite.draftVersion !== data.expectedVersion) throw new WelcomeError("These drafts changed in another tab. Reload to get the latest details before saving.", 409);
    const drafts = JSON.parse(invite.drafts) as { id: string; data: unknown }[];
    const index = drafts.findIndex(draft => draft.id === data.draftId);
    if (index < 0) throw new WelcomeError("This ad is not part of your welcome link.", 404);
    const photos = await validatePhotoUrls(data.data.photos);
    if (!photos.ok) throw new WelcomeError(photos.error);
    drafts[index] = { id: data.draftId, data: { ...data.data, photos: photos.photos } };
    const updated = await tx.welcomeInvite.updateMany({ where: { id: invite.id, draftVersion: data.expectedVersion, redeemedAt: null, revokedAt: null, expiresAt: { gt: currentTime() } }, data: { drafts: JSON.stringify(drafts), draftVersion: { increment: 1 } } });
    if (!updated.count) throw new WelcomeError("These drafts changed. Reload before saving.", 409);
    return { draftVersion: data.expectedVersion + 1 };
  });
}
