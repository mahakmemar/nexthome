import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { encryptWelcomeToken, decryptWelcomeToken } from "@/lib/welcome-link-crypto";
import { preparedAdSchema, type PreparedAd } from "@/lib/welcome-schema";
import { validatePhotoUrls } from "@/lib/uploads";
import { z } from "zod";
import { adPriceSchema } from "@/lib/validation";

export function marketplaceProfileId(input: string) {
  const url = new URL(input);
  const match = /^\/marketplace\/profile\/(\d+)\/?$/.exec(url.pathname);
  if (url.protocol !== "https:" || !["www.facebook.com", "facebook.com"].includes(url.hostname) || url.port || url.username || url.password || !match) {
    throw new Error("Use an https://www.facebook.com/marketplace/profile/<id>/ URL");
  }
  return match[1];
}
export const marketplaceCaptureSchema = z.object({
  profileUrl: z.string().transform(value => { marketplaceProfileId(value); return value; }),
  sellerName: z.string().trim().min(1).max(100),
  complete: z.literal(true),
  listings: z.array(z.discriminatedUnion("status", [z.object({
    id: z.string().regex(/^\d+$/),
    sellerId: z.string().regex(/^\d+$/),
    status: z.literal("available"),
    title: z.string().trim().min(1),
    description: z.string(),
    price: z.number().min(0).max(1000000),
    currency: z.string().regex(/^[A-Z]{3}$/),
    publicArea: z.string().trim().min(1).max(120),
    photos: z.array(z.string().url()).min(1),
  }), z.object({ id: z.string().regex(/^\d+$/), sellerId: z.string().regex(/^\d+$/), status: z.literal("sold") }),
  z.object({ id: z.string().regex(/^\d+$/), sellerId: z.string().regex(/^\d+$/), status: z.literal("pending") })])).max(1000),
}).superRefine((data, ctx) => {
  const sellerId = marketplaceProfileId(data.profileUrl);
  for (const [index, item] of data.listings.entries()) {
    if (item.sellerId !== sellerId) ctx.addIssue({ code: "custom", path: ["listings", index, "sellerId"], message: "Listing belongs to a different seller" });
  }
});
export type MarketplaceCapture = z.infer<typeof marketplaceCaptureSchema>;

// Preserve source currency in captures. The application prices are CAD, so importing
// another currency always requires an explicit choice rather than relabelling money.
export function marketplaceImportableListings(capture: MarketplaceCapture, skipNonCad = false, cadPrices: Record<string, number> = {}) {
  const source = capture.listings.filter(item => item.status === "available");
  for (const [id, price] of Object.entries(cadPrices)) {
    if (!source.some(item => item.id === id) || price > 1000000 || !adPriceSchema.safeParse({ price, priceMode: "charge" }).success) throw new Error(`Invalid CAD price override for listing ${id}`);
  }
  const available = source.map(item => Object.hasOwn(cadPrices, item.id) ? { ...item, price: cadPrices[item.id], currency: "CAD" } : item);
  const unsupported = available.filter(item => item.currency !== "CAD");
  if (unsupported.length && !skipNonCad) throw new Error(`${unsupported.length} listing(s) use a currency other than CAD (${unsupported.map(item => item.id + ": " + item.currency).join(", ")}). Prices were not converted. Use --skip-non-cad to omit them.`);
  return { items: available.filter(item => item.currency === "CAD"), skippedCurrency: unsupported.length };
}

// When the operator supplies a shared pickup address, remove duplicate location-only
// lines while keeping collection instructions such as bringing help or arranging a time.
export function marketplacePickupDetails(description: string, address = "", publicArea = "") {
  if (!address) return { description, address: "", publicArea };
  const cleaned = description.split(/\r?\n/).filter(line => {
    const normalized = line.trim();
    return !/^(?:pick\s*up|puck\s*up)\b/i.test(normalized) || !/(?:doman|46th|killarney)/i.test(normalized);
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { description: cleaned, address: address.trim(), publicArea };
}

// The adapter has already copied photos into our uploads. Existing draft data is never replaced.
export async function importMarketplaceDrafts(input: {
  profileId: string; sellerName: string; createdById: string;
  items: { sourceId: string; data: PreparedAd }[];
}) {
  if (!/^\d+$/.test(input.profileId)) throw new Error("Invalid seller profile ID");
  if (input.items.length > 1000) throw new Error("More than 1000 listings; nothing imported");
  for (const item of input.items) {
    if (!/^\d+$/.test(item.sourceId)) throw new Error("Invalid listing ID");
    preparedAdSchema.parse(item.data);
    const photos = await validatePhotoUrls(item.data.photos);
    if (!photos.ok) throw new Error(photos.error);
  }
  return db.$transaction(async tx => {
    const admin = await tx.user.findUnique({ where: { id: input.createdById }, select: { isAdmin: true } });
    if (!admin?.isAdmin) throw new Error("Choose an existing administrator with --admin-id");
    const existing = await tx.welcomeInvite.findUnique({ where: { sourceProfileId: input.profileId } });
    if (existing?.revokedAt) throw new Error("This seller’s welcome link was revoked; nothing imported");
    const seen = new Set<string>(existing ? JSON.parse(existing.sourceListingIds) : []);
    const fresh = input.items.filter(item => {
      if (seen.has(item.sourceId)) return false;
      seen.add(item.sourceId); return true;
    });
    if (!existing && !fresh.length) throw new Error("No available listings to import");
    const token = existing?.shareTokenEncrypted ? decryptWelcomeToken(existing.shareTokenEncrypted) : randomBytes(32).toString("hex");
    const expiresAt = new Date(Math.max(existing?.expiresAt.getTime() ?? 0, currentTime().getTime() + 7 * 86400_000));
    const added = fresh.map(item => ({ id: randomUUID(), data: preparedAdSchema.parse(item.data) }));
    // Published drafts remain owned by the original account. The same link now opens only the new batch.
    const drafts = [...(existing && !existing.redeemedAt ? JSON.parse(existing.drafts) : []), ...added];
    if (drafts.length > 1000) throw new Error("More than 1000 pending drafts; nothing imported");
    const credential = { shareTokenEncrypted: encryptWelcomeToken(token), shareTokenHash: createHash("sha256").update(token).digest("hex") };
    const invite = existing ? await tx.welcomeInvite.update({ where: { id: existing.id }, data: {
      ...credential, expiresAt,
      ...(fresh.length ? { drafts: JSON.stringify(drafts), sourceListingIds: JSON.stringify([...seen]), draftVersion: { increment: 1 }, redeemedAt: null } : {}),
    } }) : await tx.welcomeInvite.create({ data: {
      ...credential, tokenHash: createHash("sha256").update(token).digest("hex"),
      name: input.sellerName, email: "", createdById: input.createdById, expiresAt,
      sourceProfileId: input.profileId, sourceListingIds: JSON.stringify([...seen]), drafts: JSON.stringify(drafts),
    } });
    return { id: invite.id, token, added: fresh.length, skipped: input.items.length - fresh.length, expiresAt };
  });
}
