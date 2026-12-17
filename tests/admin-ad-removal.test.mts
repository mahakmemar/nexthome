import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
const directory = mkdtempSync(join(tmpdir(), "swap-admin-remove-"));
Object.assign(process.env, { DATABASE_URL: `file:${directory}/test.db`, SESSION_SECRET: "admin-removal-tests-secret-at-least-32-characters" });
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: process.env, stdio: "pipe" });
const { db } = await import("../src/lib/db");
const { removeAdminAd } = await import("../src/lib/admin-ad-removal");
after(async () => { await db.$disconnect(); rmSync(directory, { recursive: true, force: true }); });
const seller = await db.user.create({ data: { name: "Seller" } });
const buyer = await db.user.create({ data: { name: "Buyer" } });
async function item(title: string) {
  return db.ad.create({ data: { title, description: "Fixture", category: "GIVE_AWAY", size: "M", photos: '[]', address: "Fixture address", timeSlots: '[]', price: 0, serviceFee: 0, total: 0, posterId: seller.id } });
}

test("removal deletes one ad and its related records, preserves accounts, other ads and the published-draft marker", async () => {
  const ad = await item("Remove booked fixture");
  const retained = await item("Keep this ad");
  await db.ad.update({ where: { id: ad.id }, data: { status: "CLAIMED", claimedById: buyer.id, claimedSlot: "2026-12-20@14-15" } });
  await db.rating.create({ data: { adId: ad.id, raterId: seller.id, ratedUserId: buyer.id, outcome: "ON_TIME", stars: 5, source: "POSTER" } });
  await db.message.create({ data: { adId: ad.id, buyerId: buyer.id, senderId: seller.id, body: "Fixture message" } });
  await db.adView.create({ data: { adId: ad.id, visitorKey: "fixture-view", userId: buyer.id } });
  await db.adWaitlist.create({ data: { adId: ad.id, userId: buyer.id } });
  await db.pickupJourney.create({ data: { adId: ad.id, visitorKey: "fixture-visit", journeyKey: "fixture-journey", userId: buyer.id } });
  const draftId = randomUUID();
  await db.adDraft.create({ data: { id: draftId, ownerId: seller.id, publishedAdId: ad.id, data: '{}' } });
  const current = await db.ad.findUniqueOrThrow({ where: { id: ad.id } });
  const input = { confirmed: true as const, confirmedAgain: true as const, expectedVersion: current.contentVersion, expectedUpdatedAt: current.updatedAt.toISOString() };
  assert.deepEqual(await removeAdminAd(ad.id, input), { removed: true });
  assert.equal(await db.ad.findUnique({ where: { id: ad.id } }), null);
  for (const model of [db.message, db.rating, db.adView, db.adWaitlist, db.pickupJourney]) {
    assert.equal(await (model.count as (args: { where: { adId: string } }) => Promise<number>)({ where: { adId: ad.id } }), 0);
  }
  assert(await db.ad.findUnique({ where: { id: retained.id } }));
  assert.equal(await db.user.count(), 2);
  assert.equal((await db.adDraft.findUniqueOrThrow({ where: { id: draftId } })).publishedAdId, ad.id);
  assert.deepEqual(await removeAdminAd(ad.id, input), { removed: true });
});

test("missing confirmations and stale data cannot remove an ad or its messages", async () => {
  const ad = await item("Changed fixture");
  await db.message.create({ data: { adId: ad.id, buyerId: buyer.id, senderId: seller.id, body: "Keep this message" } });
  const input = { confirmed: true as const, confirmedAgain: true as const, expectedVersion: ad.contentVersion, expectedUpdatedAt: ad.updatedAt.toISOString() };
  await assert.rejects(removeAdminAd(ad.id, { ...input, confirmedAgain: false as unknown as true }));
  await db.ad.update({ where: { id: ad.id }, data: { contentVersion: { increment: 1 }, title: "Changed after review" } });
  await assert.rejects(removeAdminAd(ad.id, input), /This ad changed/);
  assert.equal(await db.message.count({ where: { adId: ad.id } }), 1);
  assert(await db.ad.findUnique({ where: { id: ad.id } }));
});
