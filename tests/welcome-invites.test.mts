import assert from "node:assert/strict";
import { after, test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
const directory = mkdtempSync(join(tmpdir(), "swap-welcome-"));
Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: `file:${directory}/test.db`, UPLOAD_DIR: `${directory}/uploads`, SESSION_SECRET: "welcome-tests-secret-at-least-32-characters", APP_URL: "https://theswapcommunity.com" });
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: process.env, stdio: "pipe" });
mkdirSync(`${directory}/uploads`);
const photo = "11111111-1111-4111-8111-111111111111.webp";
writeFileSync(`${directory}/uploads/${photo}`, "uploaded-fixture");
const { db } = await import("../src/lib/db");
const { createWelcomeInvite, readWelcomeInvite, publishWelcomeInvite } = await import("../src/lib/welcome-invites");
const { welcomeRequestAllowed } = await import("../src/lib/welcome-request");
const { connectProviderToUser, signInWithProvider } = await import("../src/lib/oauth-users");
const { localDateString, addDays, makeDatedSlot } = await import("../src/lib/slots");
const tomorrow = makeDatedSlot(addDays(localDateString(new Date()), 1), 12);
const nextDay = makeDatedSlot(addDays(localDateString(new Date()), 2), 14);
const secret = randomBytes(32).toString("hex");
const item = { title: "Oak chair", description: "A lovely chair", photos: [`/uploads/${photo}`], address: "123 Test Street", publicArea: "Vancouver", latitude: null, longitude: null, size: "M" as const, price: 12.50, priceMode: "charge" as const };
let counter = 0;
async function invite(count = 1, email = `seller-${++counter}@example.invalid`) {
  return createWelcomeInvite({ name: "Seller", email, items: Array.from({ length: count }, () => item) }, "test-admin");
}
after(async () => { await db.$disconnect(); rmSync(directory, { recursive: true, force: true }); });

test("private invitation stores hashed credentials, needs no pickup times, and reading never publishes or creates an account", async () => {
  const email = "preview-only@example.invalid";
  const created = await invite(2, email);
  const stored = await db.welcomeInvite.findUniqueOrThrow({ where: { id: created.id } });
  assert.notEqual(stored.tokenHash, created.token);
  assert(!JSON.stringify(stored).includes(created.token));
  const before = await db.ad.count();
  const view = await readWelcomeInvite(created.token, secret);
  assert.equal(view.items.length, 2);
  assert.equal(view.items[0].title, item.title);
  assert.equal(view.ads, undefined);
  assert.equal(await db.ad.count(), before);
  assert.equal(await db.user.findUnique({ where: { email } }), null);
});

test("authenticated account claims all guest drafts with independent times, without an extra account; retries preserve ad ids", async () => {
  const email = "publish@example.invalid";
  const created = await invite(2, email);
  const input = { token: created.token, browserSecret: secret, timeSlots: [[tomorrow], [nextDay]], confirmed: true as const };
  await assert.rejects(publishWelcomeInvite(input), /Choose Facebook/);
  assert.equal(await db.user.findUnique({ where: { email } }), null);
  const user = await db.user.create({ data: { name: "Chosen identity", email: "chosen-login@example.invalid" } });
  const result = await publishWelcomeInvite(input, user);
  assert.equal(result.ads.length, 2);
  assert.equal(await db.user.findUnique({ where: { email } }), null);
  assert.equal(user.id, result.userId);
  assert.equal(user.passwordHash, null);
  const ads = await db.ad.findMany({ where: { posterId: user.id }, orderBy: { id: "asc" } });
  assert.equal(ads.length, 2);
  assert.deepEqual(new Set(ads.map(ad => ad.timeSlots)), new Set([JSON.stringify([tomorrow]), JSON.stringify([nextDay])]));
  assert.equal(await db.adDraft.count({ where: { ownerId: user.id, publishedAdId: { not: null } } }), 2);
  const retry = await publishWelcomeInvite({ ...input, timeSlots: [] }, user);
  assert.deepEqual(new Set(retry.ads.map(ad => ad.id)), new Set(result.ads.map(ad => ad.id)));
  assert.equal(await db.ad.count({ where: { posterId: user.id } }), 2);
  await assert.rejects(publishWelcomeInvite(input), /Choose Facebook/);
  const other = await db.user.create({ data: { name: "Other" } });
  await assert.rejects(publishWelcomeInvite(input, other), /already been published/);
  await assert.rejects(readWelcomeInvite(created.token, secret), /already been published/);
  assert.equal((await readWelcomeInvite(created.token, secret, user.id)).ads?.length, 2);
});

test("invalid times or missing photos leave every ad and the account uncreated", async () => {
  const email = "invalid-slots@example.invalid";
  const created = await invite(2, email);
  const owner = await db.user.create({ data: { name: "Invalid times owner" } });
  await assert.rejects(publishWelcomeInvite({ token: created.token, browserSecret: secret, timeSlots: [[tomorrow], ["anytime"]], confirmed: true }, owner), /Unknown time slot/);
  assert.equal(await db.user.findUnique({ where: { email } }), null);
  assert.equal((await db.welcomeInvite.findUniqueOrThrow({ where: { id: created.id } })).redeemedAt, null);
  await assert.rejects(createWelcomeInvite({ name: "Seller", email, items: [{ ...item, photos: ["/uploads/22222222-2222-4222-8222-222222222222.webp"] }] }, "test-admin"), /photo/);
});

test("expired, revoked and invalid credentials fail without exposing drafts", async () => {
  const expired = await invite();
  await db.welcomeInvite.update({ where: { id: expired.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await assert.rejects(readWelcomeInvite(expired.token, secret), /expired/);
  const revoked = await invite();
  await db.welcomeInvite.update({ where: { id: revoked.id }, data: { revokedAt: new Date() } });
  const owner = await db.user.create({ data: { name: "Revoked owner" } });
  await assert.rejects(publishWelcomeInvite({ token: revoked.token, browserSecret: secret, timeSlots: [[tomorrow]], confirmed: true }, owner), /no longer available/);
  await assert.rejects(readWelcomeInvite(randomBytes(32).toString("hex"), secret), /no longer available/);
});

test("welcome links never sign into the invitation email account; the chosen authenticated account receives the ads", async () => {
  const user = await db.user.create({ data: { email: "existing@example.invalid", name: "Original", passwordHash: "existing-password" } });
  const created = await invite(1, user.email!);
  const input = { token: created.token, browserSecret: secret, timeSlots: [[tomorrow]], confirmed: true as const };
  await assert.rejects(publishWelcomeInvite(input), /Choose Facebook/);
  await assert.rejects(publishWelcomeInvite(input, { id: "nonexistent", email: "other@example.invalid" }), /Sign in again/);
  const result = await publishWelcomeInvite(input, user);
  assert.equal(result.userId, user.id);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: user.id } })).passwordHash, "existing-password");
});

test("state-changing welcome requests require same origin and JSON", () => {
  assert(welcomeRequestAllowed(new Request("https://theswapcommunity.com/api/welcome", { headers: { origin: "https://theswapcommunity.com", "content-type": "application/json" } })));
  for (const headers of ([{ origin: "https://attacker.invalid", "content-type": "application/json" }, { origin: "https://theswapcommunity.com", "content-type": "text/plain" }, { "content-type": "application/json" }] as Record<string, string>[])) {
    assert(!welcomeRequestAllowed(new Request("https://theswapcommunity.com/api/welcome", { headers })));
  }
});

test("connecting Google or Facebook keeps ad ownership and never transfers a provider identity", async () => {
  const first = await db.user.create({ data: { name: "Invited seller" } });
  const other = await db.user.create({ data: { name: "Other account" } });
  for (const provider of ["google", "facebook"] as const) {
    const profile = { id: `${provider}-fixture-id`, name: "Provider name", email: "provider@example.invalid", emailVerified: true };
    assert.deepEqual(await connectProviderToUser(first.id, provider, profile), { user: { id: first.id } });
    assert.deepEqual(await connectProviderToUser(first.id, provider, profile), { user: { id: first.id } });
    assert("error" in await connectProviderToUser(other.id, provider, profile));
    assert("error" in await connectProviderToUser(first.id, provider, { ...profile, id: "second-identity" }));
  }
  assert.equal(await db.oAuthAccount.count({ where: { userId: first.id } }), 2);
});

test("welcome migration preserves existing ads, bookings, drafts and administrator access", async () => {
  const { createRequire } = await import("node:module");
  const { readdirSync, readFileSync } = await import("node:fs");
  const Database = createRequire(import.meta.url)("better-sqlite3");
  const fixture = new Database(":memory:");
  try {
    const migration = "20261217000000_welcome_invites";
    for (const name of readdirSync("prisma/migrations").filter(name => name < migration).sort()) fixture.exec(readFileSync(join("prisma/migrations", name, "migration.sql"), "utf8"));
    fixture.exec(`INSERT INTO User (id,name,email,isAdmin) VALUES ('seller','Seller','seller@example.invalid',1), ('buyer','Buyer','buyer@example.invalid',0);
      INSERT INTO Ad (id,title,description,category,size,photos,address,timeSlots,price,serviceFee,total,posterId,updatedAt,status,claimedById,claimedSlot)
      VALUES ('booked','Existing item','Details','GIVE_AWAY','M','["/uploads/fixture.webp"]','Private address','["2026-12-18@14-15"]',15,0,15,'seller',CURRENT_TIMESTAMP,'CLAIMED','buyer','2026-12-18@14-15');
      INSERT INTO AdDraft (id,ownerId,data,updatedAt) VALUES ('draft','seller','{"title":"Private draft"}',CURRENT_TIMESTAMP);`);
    const before = ["User", "Ad", "AdDraft"].map(table => fixture.prepare(`SELECT * FROM ${table} ORDER BY id`).all());
    fixture.exec(readFileSync(join("prisma/migrations", migration, "migration.sql"), "utf8"));
    assert.deepEqual(["User", "Ad", "AdDraft"].map(table => fixture.prepare(`SELECT * FROM ${table} ORDER BY id`).all()), before);
    assert.deepEqual(fixture.pragma("foreign_key_check"), []);
  } finally { fixture.close(); }
});


test("Google and Facebook identities claim guest bundles into one provider account and repeat sign-in reuses it", async () => {
  for (const provider of ["google", "facebook"] as const) {
    const created = await invite(1, `contact-${provider}@example.invalid`);
    const profile = { id: `guest-${provider}-identity`, name: "Social guest", email: `social-${provider}@example.invalid`, emailVerified: provider === "google" };
    const before = await db.user.count();
    const identity = await signInWithProvider(provider, profile);
    assert("user" in identity);
    const user = await db.user.findUniqueOrThrow({ where: { id: identity.user.id } });
    const result = await publishWelcomeInvite({ token: created.token, browserSecret: secret, timeSlots: [[tomorrow]], confirmed: true }, user);
    assert.equal(result.userId, identity.user.id);
    assert.deepEqual(await signInWithProvider(provider, profile), identity);
    assert.equal(await db.user.count(), before + 1);
    assert.equal(await db.user.findUnique({ where: { email: `contact-${provider}@example.invalid` } }), null);
    assert.equal((await db.ad.findUniqueOrThrow({ where: { id: result.ads[0].id } })).posterId, user.id);
  }
});

test("guest openings preserve first access, advance last access, and exclude administrative reads", async () => {
  const created = await invite();
  await readWelcomeInvite(created.token, secret);
  let stored = await db.welcomeInvite.findUniqueOrThrow({ where: { id: created.id } });
  assert.equal(stored.firstOpenedAt, null);
  assert.equal(stored.lastOpenedAt, null);
  const before = Date.now();
  await Promise.all([readWelcomeInvite(created.token, secret, undefined, true), readWelcomeInvite(created.token, secret, undefined, true)]);
  stored = await db.welcomeInvite.findUniqueOrThrow({ where: { id: created.id } });
  assert(stored.firstOpenedAt && stored.lastOpenedAt);
  assert(stored.firstOpenedAt.getTime() >= before);
  assert(stored.lastOpenedAt >= stored.firstOpenedAt);
  const first = stored.firstOpenedAt;
  const old = new Date(first.getTime() - 10000);
  await db.welcomeInvite.update({ where: { id: created.id }, data: { firstOpenedAt: old, lastOpenedAt: old } });
  await readWelcomeInvite(created.token, secret, undefined, true);
  stored = await db.welcomeInvite.findUniqueOrThrow({ where: { id: created.id } });
  assert.deepEqual(stored.firstOpenedAt, old);
  assert(stored.lastOpenedAt! >= first);
  const last = stored.lastOpenedAt;
  await readWelcomeInvite(created.token, secret, undefined, false);
  assert.deepEqual((await db.welcomeInvite.findUniqueOrThrow({ where: { id: created.id } })).lastOpenedAt, last);
  assert.equal(stored.redeemedAt, null);
  const revoked = await invite();
  await db.welcomeInvite.update({ where: { id: revoked.id }, data: { revokedAt: new Date() } });
  await assert.rejects(readWelcomeInvite(revoked.token, secret, undefined, true), /no longer available/);
  assert.equal((await db.welcomeInvite.findUniqueOrThrow({ where: { id: revoked.id } })).firstOpenedAt, null);
});

test("link-open migration preserves existing guest links and does not fabricate old visits", async () => {
  const { createRequire } = await import("node:module");
  const { readdirSync, readFileSync } = await import("node:fs");
  const Database = createRequire(import.meta.url)("better-sqlite3");
  const fixture = new Database(":memory:");
  try {
    const migration = "20261217010000_welcome_link_opens";
    for (const name of readdirSync("prisma/migrations").filter(name => name < migration).sort()) fixture.exec(readFileSync(join("prisma/migrations", name, "migration.sql"), "utf8"));
    fixture.exec(`INSERT INTO WelcomeInvite (id,tokenHash,name,email,drafts,createdById,expiresAt) VALUES ('existing','hash','Guest','guest@example.invalid','[]','admin','2026-12-25')`);
    const before = fixture.prepare('SELECT * FROM WelcomeInvite').get();
    fixture.exec(readFileSync(join("prisma/migrations", migration, "migration.sql"), "utf8"));
    assert.deepEqual(fixture.prepare('SELECT * FROM WelcomeInvite').get(), { ...before, firstOpenedAt: null, lastOpenedAt: null });
    assert.deepEqual(fixture.pragma("foreign_key_check"), []);
  } finally { fixture.close(); }
});

test("Admin can recover new links and create repeatable sharing links for legacy drafts without breaking original links", async () => {
  const { welcomeShareToken } = await import("../src/lib/welcome-share-links");
  const { decryptWelcomeToken } = await import("../src/lib/welcome-link-crypto");
  const created = await invite();
  assert.equal(await welcomeShareToken(created.id), created.token);
  let stored = await db.welcomeInvite.findUniqueOrThrow({ where: { id: created.id } });
  assert(stored.shareTokenEncrypted && !stored.shareTokenEncrypted.includes(created.token));
  assert.equal(decryptWelcomeToken(stored.shareTokenEncrypted), created.token);
  await db.welcomeInvite.update({ where: { id: created.id }, data: { shareTokenHash: null, shareTokenEncrypted: null } });
  const [first, second] = await Promise.all([welcomeShareToken(created.id), welcomeShareToken(created.id)]);
  assert.equal(first, second);
  assert.notEqual(first, created.token);
  assert.equal((await readWelcomeInvite(first, secret)).items.length, 1);
  assert.equal((await readWelcomeInvite(created.token, secret)).items.length, 1);
  stored = await db.welcomeInvite.findUniqueOrThrow({ where: { id: created.id } });
  assert.equal(stored.firstOpenedAt, null);
  assert.equal(stored.redeemedAt, null);
  await db.welcomeInvite.update({ where: { id: created.id }, data: { revokedAt: new Date() } });
  await assert.rejects(welcomeShareToken(created.id), /revoked/);
  await assert.rejects(readWelcomeInvite(first, secret), /no longer available/);
  await assert.rejects(readWelcomeInvite(created.token, secret), /no longer available/);
});

test("stored welcome credentials reject tampering and expired invitations cannot be copied", async () => {
  const { encryptWelcomeToken, decryptWelcomeToken } = await import("../src/lib/welcome-link-crypto");
  const { welcomeShareToken } = await import("../src/lib/welcome-share-links");
  const encrypted = encryptWelcomeToken("a".repeat(64));
  assert.equal(decryptWelcomeToken(encrypted), "a".repeat(64));
  assert.throws(() => decryptWelcomeToken(encrypted.slice(0, 5) + "x" + encrypted.slice(6)));
  const created = await invite();
  await db.welcomeInvite.update({ where: { id: created.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await assert.rejects(welcomeShareToken(created.id), /expired/);
});

test("guest edits update only the selected draft, persist without an account and require a fresh review before publishing", async () => {
  const { editWelcomeDraft } = await import("../src/lib/welcome-invites");
  const created = await invite(2, "editing-guest@example.invalid");
  const view = await readWelcomeInvite(created.token, secret);
  const edited = { ...item, title: "Updated guest chair", price: 21, description: "Updated description", address: "456 Changed Street" };
  await editWelcomeDraft({ token: created.token, browserSecret: secret, draftId: view.itemIds[0], data: edited, expectedVersion: 0 });
  const latest = await readWelcomeInvite(created.token, secret);
  assert.equal(latest.draftVersion, 1);
  assert.deepEqual(latest.items[0], edited);
  assert.deepEqual(latest.items[1], view.items[1]);
  assert.equal(await db.user.findUnique({ where: { email: "editing-guest@example.invalid" } }), null);
  await assert.rejects(editWelcomeDraft({ token: created.token, browserSecret: secret, draftId: view.itemIds[1], data: edited, expectedVersion: 0 }), /another tab/);
  const owner = await db.user.create({ data: { name: "Editing owner" } });
  const publication = { token: created.token, browserSecret: secret, timeSlots: [[tomorrow], [nextDay]], confirmed: true as const };
  await assert.rejects(publishWelcomeInvite(publication, owner), /review the latest/);
  const result = await publishWelcomeInvite({ ...publication, expectedVersion: 1 }, owner);
  const ad = await db.ad.findUniqueOrThrow({ where: { id: result.ads[0].id } });
  assert.equal(ad.title, edited.title);
  assert.equal(ad.address, edited.address);
  assert.equal(ad.price, edited.price);
  await assert.rejects(editWelcomeDraft({ token: created.token, browserSecret: secret, draftId: view.itemIds[0], data: item, expectedVersion: 1 }), /already published/);
});

test("guest edits reject invalid, expired, revoked and cross-invitation access; shared links address the same draft", async () => {
  const { editWelcomeDraft } = await import("../src/lib/welcome-invites");
  const { welcomeShareToken } = await import("../src/lib/welcome-share-links");
  const first = await invite(); const second = await invite();
  const view = await readWelcomeInvite(first.token, secret);
  const other = await readWelcomeInvite(second.token, secret);
  const input = { token: first.token, browserSecret: secret, draftId: view.itemIds[0], data: item, expectedVersion: 0 };
  await assert.rejects(editWelcomeDraft({ ...input, draftId: other.itemIds[0] }), /not part/);
  await assert.rejects(editWelcomeDraft({ ...input, token: "0".repeat(64) }), /no longer available/);
  await assert.rejects(editWelcomeDraft({ ...input, data: { ...item, photos: ["https://untrusted.invalid/photo.jpg"] } }), /photo/);
  await db.welcomeInvite.update({ where: { id: first.id }, data: { shareTokenHash: null, shareTokenEncrypted: null } });
  const shared = await welcomeShareToken(first.id);
  await editWelcomeDraft({ ...input, token: shared, data: { ...item, title: "Shared link edit" } });
  assert.equal((await readWelcomeInvite(first.token, secret)).items[0].title, "Shared link edit");
  await db.welcomeInvite.update({ where: { id: first.id }, data: { revokedAt: new Date() } });
  await assert.rejects(editWelcomeDraft({ ...input, expectedVersion: 1 }), /no longer available/);
  await db.welcomeInvite.update({ where: { id: second.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  await assert.rejects(editWelcomeDraft({ ...input, token: second.token, draftId: other.itemIds[0] }), /expired/);
});

test("Admin-removed welcome ads lose their links and cannot be resurrected by publication retry", async () => {
  const { removeAdminAd } = await import("../src/lib/admin-ad-removal");
  const created = await invite();
  const owner = await db.user.create({ data: { name: "Removed ad owner" } });
  const input = { token: created.token, browserSecret: secret, timeSlots: [[tomorrow]], confirmed: true as const };
  const published = await publishWelcomeInvite(input, owner);
  const ad = await db.ad.findUniqueOrThrow({ where: { id: published.ads[0].id } });
  await removeAdminAd(ad.id, { confirmed: true, confirmedAgain: true, expectedVersion: ad.contentVersion, expectedUpdatedAt: ad.updatedAt.toISOString() });
  const view = await readWelcomeInvite(created.token, secret, owner.id);
  assert.deepEqual(view.ads, []);
  assert.equal(view.removedCount, 1);
  assert.deepEqual((await publishWelcomeInvite(input, owner)).ads, []);
  assert.equal(await db.ad.count({ where: { id: ad.id } }), 0);
});

test("Marketplace import accepts city-only drafts without email, reuses links, appends new IDs and preserves edits", async () => {
  const { importMarketplaceDrafts } = await import("../src/lib/marketplace-import");
  const { editWelcomeDraft } = await import("../src/lib/welcome-invites");
  const admin = await db.user.create({ data: { name: "Import admin", isAdmin: true } });
  const data = { ...item, address: "", publicArea: "Surrey, BC" };
  const input = { profileId: "61576827448389", sellerName: "Marketplace seller", createdById: admin.id,
    items: Array.from({ length: 12 }, (_, i) => ({ sourceId: String(1000 + i), data })) };
  const first = await importMarketplaceDrafts(input);
  assert.equal(first.added, 12);
  const view = await readWelcomeInvite(first.token, secret);
  assert.equal(view.items.length, 12);
  assert.equal((await db.welcomeInvite.findUniqueOrThrow({ where: { id: first.id } })).email, "");
  const user = await db.user.create({ data: { name: "Marketplace seller" } });
  await assert.rejects(publishWelcomeInvite({ token: first.token, browserSecret: secret, confirmed: true,
    timeSlots: view.items.map(() => [tomorrow]) }, user), /exact pickup address/);
  await editWelcomeDraft({ token: first.token, browserSecret: secret, draftId: view.itemIds[0], expectedVersion: 0,
    data: { ...data, title: "Manually edited", address: "123 Private Street" } });
  const repeated = await importMarketplaceDrafts({ ...input, items: [...input.items, { sourceId: "2000", data }] });
  assert.equal(repeated.token, first.token);
  assert.equal(repeated.added, 1);
  const updated = await readWelcomeInvite(first.token, secret);
  assert.equal(updated.items.length, 13);
  assert.equal(updated.items[0].title, "Manually edited");
  assert.equal(updated.items[0].address, "123 Private Street");
  assert.equal(updated.draftVersion, 2);
  assert.equal(await db.ad.count({ where: { posterId: user.id } }), 0);
  await db.welcomeInvite.update({ where: { id: first.id }, data: { revokedAt: new Date() } });
  await assert.rejects(importMarketplaceDrafts(input), /revoked/);
});

test("new Marketplace listings after publishing keep the link, account binding, old ads and edited content", async () => {
  const { importMarketplaceDrafts } = await import("../src/lib/marketplace-import");
  const admin = await db.user.create({ data: { name: "Batch admin", isAdmin: true } });
  const input = { profileId: "999001", sellerName: "Repeat seller", createdById: admin.id, items: [{ sourceId: "9001", data: item }] };
  const first = await importMarketplaceDrafts(input);
  const owner = await db.user.create({ data: { name: "Original seller" } });
  const other = await db.user.create({ data: { name: "Other account" } });
  const access = { token: first.token, browserSecret: secret, confirmed: true as const, timeSlots: [[tomorrow]] };
  const published = await publishWelcomeInvite(access, owner);
  const oldAdId = published.ads[0].id;
  const noChange = await importMarketplaceDrafts(input);
  assert.equal(noChange.token, first.token);
  assert.equal(noChange.added, 0);
  assert((await db.welcomeInvite.findUniqueOrThrow({ where: { id: first.id } })).redeemedAt);
  const appended = await importMarketplaceDrafts({ ...input, items: [...input.items, { sourceId: "9002", data: { ...item, title: "New listing" } }] });
  assert.equal(appended.token, first.token);
  const view = await readWelcomeInvite(first.token, secret);
  assert.deepEqual(view.items.map(item => item.title), ["New listing"]);
  await assert.rejects(publishWelcomeInvite({ ...access, expectedVersion: view.draftVersion }, other), /account that published/);
  await publishWelcomeInvite({ ...access, expectedVersion: view.draftVersion }, owner);
  assert.equal(await db.ad.count({ where: { posterId: owner.id } }), 2);
  assert.equal((await db.ad.findUniqueOrThrow({ where: { id: oldAdId } })).title, item.title);
  await assert.rejects(importMarketplaceDrafts({ ...input, profileId: "999002", createdById: other.id }), /administrator/);
});

test("guest drafts and upload validation accept 15 photos and reject a sixteenth", async () => {
  const { randomUUID } = await import("node:crypto");
  const { preparedAdSchema } = await import("../src/lib/welcome-schema");
  const { validatePhotoUrls } = await import("../src/lib/uploads");
  const photos = Array.from({ length: 16 }, () => `/uploads/${randomUUID()}.webp`);
  for (const photo of photos) writeFileSync(`${directory}${photo}`, "uploaded-fixture");
  const data = { ...item, photos: photos.slice(0, 15) };
  assert(preparedAdSchema.safeParse(data).success);
  assert(!preparedAdSchema.safeParse({ ...data, photos }).success);
  assert.equal((await validatePhotoUrls(data.photos)).ok, true);
  const rejected = await validatePhotoUrls(photos);
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.match(rejected.error, /up to 15 photos/);
  const created = await createWelcomeInvite({ name: "Fifteen photos", email: "", items: [data] }, "test-admin");
  assert.equal((await readWelcomeInvite(created.token, secret)).items[0].photos.length, 15);
});
