import assert from "node:assert/strict";
import { after, test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "swap-pickup-signup-"));
Object.assign(process.env, { DATABASE_URL: `file:${directory}/signup.db`, SIMULATE: "" });
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: process.env, stdio: "pipe" });
const { db } = await import("../src/lib/db");
const { createPickupAccount } = await import("../src/lib/pickup-signup");
const { pickupSignupContext } = await import("../src/lib/pickup-signup-context");
const { pickupSignupSchema } = await import("../src/lib/validation");
after(async () => { await db.$disconnect(); rmSync(directory, { recursive: true, force: true }); });
const now = new Date("2026-12-05T17:00:00Z");
const owner = await db.user.create({ data: { name: "Owner" } });
const ad = await db.ad.create({ data: { title: "Desk", description: "Desk", category: "GIVE_AWAY", size: "M", photos: "[]", address: "Private", timeSlots: JSON.stringify(["2026-12-05@14-15"]), price: 0, serviceFee: 0, total: 0, posterId: owner.id } });
const input = { adId: ad.id, slot: "2026-12-05@14-15" };

test("a new pickup email creates a regular account without a password or automatic booking", async () => {
  const parsed = pickupSignupSchema.parse({ ...input, email: " New@Example.Test ", isAdmin: true, passwordHash: "injected" });
  const result = await createPickupAccount(parsed, now);
  assert(result.user);
  const user = await db.user.findUniqueOrThrow({ where: { id: result.user.id } });
  assert.equal(user.email, "new@example.test");
  assert.equal(user.passwordHash, null);
  assert.equal(user.isAdmin, false);
  const unchanged = await db.ad.findUniqueOrThrow({ where: { id: ad.id } });
  assert.equal(unchanged.status, "ACTIVE");
  assert.equal(unchanged.claimedById, null);
});

test("existing password, passwordless and administrator accounts are never returned or changed", async () => {
  for (const [suffix, passwordHash, isAdmin] of [["password", "original-hash", false], ["passwordless", null, false], ["admin", "admin-hash", true]] as const) {
    const email = `${suffix}@example.test`;
    const existing = await db.user.create({ data: { name: suffix, email, passwordHash, isAdmin } });
    const result = await createPickupAccount({ ...input, email }, now);
    assert.deepEqual(result, { error: "ACCOUNT_EXISTS" });
    assert.deepEqual(await db.user.findUniqueOrThrow({ where: { id: existing.id } }), existing);
  }
});

test("concurrent attempts can create only one account and the loser cannot acquire its identity", async () => {
  const email = "race@example.test";
  const results = await Promise.all([createPickupAccount({ ...input, email }, now), createPickupAccount({ ...input, email }, now)]);
  assert.equal(results.filter(result => "user" in result).length, 1);
  assert.equal(results.filter(result => "error" in result && result.error === "ACCOUNT_EXISTS").length, 1);
  assert.equal(await db.user.count({ where: { email } }), 1);
});

test("unavailable ads and changed or expired times never create an account", async () => {
  const email = "unavailable@example.test";
  for (const change of [{ adId: "missing" }, { slot: "2026-12-06@10-11" }]) {
    assert.deepEqual(await createPickupAccount({ ...input, email, ...change }, now), { error: "PICKUP_UNAVAILABLE" });
  }
  assert.deepEqual(await createPickupAccount({ ...input, email }, new Date("2026-12-06T17:00:00Z")), { error: "PICKUP_UNAVAILABLE" });
  await db.ad.update({ where: { id: ad.id }, data: { isPaused: true } });
  assert.deepEqual(await createPickupAccount({ ...input, email }, now), { error: "PICKUP_UNAVAILABLE" });
  await db.ad.update({ where: { id: ad.id }, data: { isPaused: false, status: "CLAIMED" } });
  assert.deepEqual(await createPickupAccount({ ...input, email }, now), { error: "PICKUP_UNAVAILABLE" });
  assert.equal(await db.user.count({ where: { email } }), 0);
});

test("pickup signup is limited to a selected time on a local ad path", () => {
  assert.deepEqual(pickupSignupContext(`/ads/${ad.id}?slot=2026-12-05%4014-15`), input);
  for (const next of [undefined, "/account", `/ads/${ad.id}`, "https://evil.test/ads/id?slot=x", "//evil.test/ads/id?slot=x", "/\\evil.test/ads/id?slot=x"]) assert.equal(pickupSignupContext(next), null);
});
