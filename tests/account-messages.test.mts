import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const directory = mkdtempSync(join(tmpdir(), "swap-account-messages-"));
Object.assign(process.env, { DATABASE_URL: `file:${directory}/test.db`, SESSION_SECRET: "account-messages-tests-secret-at-least-32-characters" });
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: process.env, stdio: "pipe" });
const { db } = await import("../src/lib/db");
const { getAccountConversations, getAccountThreadAccess, getThread } = await import("../src/lib/messages");
after(async () => { await db.$disconnect(); rmSync(directory, { recursive: true, force: true }); });
const seller = await db.user.create({ data: { name: "Seller" } });
const buyer = await db.user.create({ data: { name: "First buyer" } });
const nextBuyer = await db.user.create({ data: { name: "Next buyer" } });
const stranger = await db.user.create({ data: { name: "Stranger", isAdmin: true } });
const ads: { id: string }[] = [];
for (let i = 0; i < 23; i++) {
  const ad = await db.ad.create({ data: { title: `Item ${i}`, description: "Fixture", category: "GIVE_AWAY", size: "M", photos: '[]', address: "Fixture address", timeSlots: '[]', price: 0, serviceFee: 0, total: 0, posterId: seller.id, status: "CLAIMED", claimedById: buyer.id } });
  ads.push(ad);
  await db.message.create({ data: { adId: ad.id, buyerId: buyer.id, senderId: buyer.id, body: `Message ${i}`, createdAt: new Date(Date.UTC(2026, 11, 10, 12, i)) } });
}

test("inbox is participant-only, newest first and paginates without losing conversations", async () => {
  const first = await getAccountConversations(seller.id, 20);
  assert.equal(first.conversations.length, 20); assert.equal(first.hasMore, true);
  assert.equal(first.conversations[0].title, "Item 22");
  assert.equal(first.conversations[0].otherName, "First buyer");
  const last = await getAccountConversations(seller.id, 20, 20);
  assert.equal(last.conversations.length, 3); assert.equal(last.hasMore, false);
  assert.equal(new Set([...first.conversations, ...last.conversations].map(t => t.adId)).size, 23);
  const fromBuyer = await getAccountConversations(buyer.id);
  assert.equal(fromBuyer.conversations.length, 5); assert.equal(fromBuyer.hasMore, true);
  assert.equal(fromBuyer.conversations[0].otherName, "Seller");
  assert.equal(fromBuyer.conversations[0].mine, true);
  assert.deepEqual((await getAccountConversations(stranger.id)).conversations, []);
  await db.message.create({ data: { adId: ads[0].id, buyerId: buyer.id, senderId: seller.id, body: "Latest reply", createdAt: new Date(Date.UTC(2026, 11, 11)) } });
  const updated = await getAccountConversations(seller.id);
  assert.equal(updated.conversations[0].adId, ads[0].id);
  assert.equal(updated.conversations[0].preview, "Latest reply");
  assert.equal(updated.conversations[0].mine, true);
});

test("archived history is limited to its original pair and only the current buyer can receive replies", async () => {
  const ad = ads[0];
  await db.ad.update({ where: { id: ad.id }, data: { claimedById: nextBuyer.id } });
  await db.message.create({ data: { adId: ad.id, buyerId: nextBuyer.id, senderId: nextBuyer.id, body: "New buyer private message" } });
  const former = await getAccountThreadAccess(ad.id, buyer.id, buyer.id);
  assert(former); assert.equal(former.canSend, false);
  assert((await getThread(former, buyer.id)).every(message => message.body !== "New buyer private message"));
  assert.equal((await getAccountThreadAccess(ad.id, buyer.id, seller.id))?.canSend, false);
  assert.equal((await getAccountThreadAccess(ad.id, nextBuyer.id, seller.id))?.canSend, true);
  for (const viewer of [stranger.id, nextBuyer.id]) assert.equal(await getAccountThreadAccess(ad.id, buyer.id, viewer), null);
  assert.equal(await getAccountThreadAccess(ad.id, nextBuyer.id, buyer.id), null);
  assert.equal(await getAccountThreadAccess(ad.id, stranger.id, seller.id), null);
  const inbox = await getAccountConversations(seller.id, 100);
  assert.equal(inbox.conversations.filter(t => t.adId === ad.id).length, 2);
  await db.ad.update({ where: { id: ad.id }, data: { status: "COMPLETED" } });
  assert.equal((await getAccountThreadAccess(ad.id, nextBuyer.id, nextBuyer.id))?.canSend, false);
  await db.ad.update({ where: { id: ad.id }, data: { status: "ACTIVE", claimedById: null } });
  assert.equal((await getAccountThreadAccess(ad.id, buyer.id, buyer.id))?.canSend, false);
});
