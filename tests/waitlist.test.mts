import assert from "node:assert/strict";
import { after, test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "swap-waitlist-"));
Object.assign(process.env, { DATABASE_URL: `file:${directory}/waitlist.db`, VAPID_PUBLIC_KEY: "test-public", VAPID_PRIVATE_KEY: "test-private", SIMULATE: "" });
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: process.env, stdio: "pipe" });
const { db } = await import("../src/lib/db");
const { recordWaitlistAvailability, deliverWaitlistPush } = await import("../src/lib/waitlist");
const { pushTransport } = await import("../src/lib/push");
const { addDays, localDateString } = await import("../src/lib/slots");
after(async () => { await db.$disconnect(); rmSync(directory, { recursive: true, force: true }); });

test("availability and browser push are recorded once, and delivery is scoped to subscribed waiters", async t => {
  const poster = await db.user.create({ data: { name: "Poster" } });
  const waiter = await db.user.create({ data: { name: "Waiter" } });
  const other = await db.user.create({ data: { name: "Other" } });
  const future = `${addDays(localDateString(new Date()), 1)}@10-11`;
  const ad = await db.ad.create({ data: { title: "An item", description: "Details", category: "GIVE_AWAY", size: "M", photos: "[]", address: "Vancouver", timeSlots: JSON.stringify([future]), price: 0, serviceFee: 0, total: 0, posterId: poster.id } });
  await db.adWaitlist.create({ data: { adId: ad.id, userId: waiter.id } });
  const endpoint = `https://fcm.googleapis.com/waitlist/${waiter.id}`;
  for (const userId of [waiter.id, other.id]) await db.pushSubscription.create({ data: { userId, endpoint: userId === waiter.id ? endpoint : `https://fcm.googleapis.com/waitlist/${userId}`, p256dh: "key", auth: "auth", sessionHash: "session", expiresAt: new Date(Date.now() + 3600000) } });
  const sent: { endpoint: string; payload: string }[] = [];
  t.mock.method(pushTransport, "send", async (subscription: Parameters<typeof pushTransport.send>[0], payload: Parameters<typeof pushTransport.send>[1]) => { sent.push({ endpoint: subscription.endpoint, payload: String(payload) }); return { statusCode: 201, body: "", headers: {} }; });
  await db.$transaction(tx => recordWaitlistAvailability(tx, ad.id));
  await deliverWaitlistPush([ad.id]);
  await db.$transaction(tx => recordWaitlistAvailability(tx, ad.id));
  await deliverWaitlistPush([ad.id]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].endpoint, endpoint);
  assert.equal(JSON.parse(sent[0].payload).url, `/ads/${ad.id}`);
  const entry = await db.adWaitlist.findUniqueOrThrow({ where: { adId_userId: { adId: ad.id, userId: waiter.id } } });
  assert(entry.availableAt); assert(entry.pushSentAt);
  assert.equal(await db.adWaitlist.count({ where: { userId: other.id } }), 0);
  await db.ad.delete({ where: { id: ad.id } });
  assert.equal(await db.adWaitlist.count(), 0);
});

test("paused or expired offers stay pending until they can be booked", async () => {
  const poster = await db.user.create({ data: { name: "Seller" } });
  const waiter = await db.user.create({ data: { name: "Buyer" } });
  const ad = await db.ad.create({ data: { title: "Pending", description: "Details", category: "GIVE_AWAY", size: "M", photos: "[]", address: "Vancouver", timeSlots: '["2020-01-01@10-11"]', price: 0, serviceFee: 0, total: 0, posterId: poster.id } });
  const entry = await db.adWaitlist.create({ data: { adId: ad.id, userId: waiter.id } });
  const pending = async () => assert.equal((await db.adWaitlist.findUniqueOrThrow({ where: { id: entry.id } })).availableAt, null);
  await db.$transaction(tx => recordWaitlistAvailability(tx, ad.id)); await pending();
  await db.ad.update({ where: { id: ad.id }, data: { timeSlots: JSON.stringify([`${addDays(localDateString(new Date()), 1)}@10-11`]), isPaused: true } });
  await db.$transaction(tx => recordWaitlistAvailability(tx, ad.id)); await pending();
  await db.ad.update({ where: { id: ad.id }, data: { isPaused: false } });
  await db.$transaction(tx => recordWaitlistAvailability(tx, ad.id));
  assert((await db.adWaitlist.findUniqueOrThrow({ where: { id: entry.id } })).availableAt);
});
