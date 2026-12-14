import assert from "node:assert/strict";
import { after, test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "swap-email-link-"));
Object.assign(process.env, { DATABASE_URL: `file:${directory}/auth.db`, SESSION_SECRET: "email-link-test-secret-at-least-32-characters", SIMULATE: "" });
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: process.env, stdio: "pipe" });
const { db } = await import("../src/lib/db");
const { createEmailLink, verifyEmailLink, EMAIL_LINK_LIFETIME_MS, EMAIL_LINK_COOLDOWN_MS } = await import("../src/lib/email-link");
after(async () => { await db.$disconnect(); rmSync(directory, { recursive: true, force: true }); });

test("email links store only hashes, create no account until verified, and work once", async () => {
  const issued = await createEmailLink("new-link@example.test", "browser-one", "/ads/item?slot=2026-12-16%4014-15");
  assert(issued.token);
  assert.match(issued.token, /^[a-zA-Z0-9_-]{43}$/);
  const stored = await db.emailSignInLink.findUniqueOrThrow({ where: { email: "new-link@example.test" } });
  assert.notEqual(stored.tokenHash, issued.token);
  assert.notEqual(stored.browserHash, "browser-one");
  assert.equal(await db.user.count({ where: { email: stored.email } }), 0);
  assert.equal(await verifyEmailLink("invalid", "browser-one"), null);
  const result = await verifyEmailLink(issued.token, "browser-one");
  assert(result && !result.needsConfirmation);
  assert.equal(result.next, stored.next);
  const user = await db.user.findUniqueOrThrow({ where: { id: result.user.id } });
  assert.equal(user.passwordHash, null);
  assert.equal(user.isAdmin, false);
  assert.equal(await verifyEmailLink(issued.token, "browser-one", true), null);
});

test("another browser must explicitly confirm the email without consuming a previewed link", async () => {
  const issued = await createEmailLink("confirm-link@example.test", "browser-two", "/my-ads");
  assert(issued.token);
  assert.deepEqual(await verifyEmailLink(issued.token, "other-browser"), { needsConfirmation: true, email: "confirm-link@example.test" });
  assert.equal(await db.user.count({ where: { email: "confirm-link@example.test" } }), 0);
  assert.equal((await db.emailSignInLink.findUniqueOrThrow({ where: { email: "confirm-link@example.test" } })).usedAt, null);
  const result = await verifyEmailLink(issued.token, "other-browser", true);
  assert(result && !result.needsConfirmation);
  assert.equal(result.next, "/my-ads");
});

test("returning users keep the same account, password and privileges; concurrent verification succeeds once", async () => {
  const user = await db.user.create({ data: { email: "existing-link@example.test", name: "Existing", passwordHash: "unchanged", isAdmin: true } });
  const issued = await createEmailLink(user.email!, "browser-three", "/admin");
  assert(issued.token);
  const results = await Promise.all([verifyEmailLink(issued.token, "browser-three"), verifyEmailLink(issued.token, "browser-three")]);
  const success = results.filter(result => result && !result.needsConfirmation);
  assert.equal(success.length, 1);
  const matched = success[0];
  assert(matched && !matched.needsConfirmation);
  assert.equal(matched.user.id, user.id);
  const preserved = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(preserved.passwordHash, "unchanged");
  assert.equal(preserved.isAdmin, true);
  assert.equal(await db.user.count({ where: { email: user.email } }), 1);
});

test("links expire, requests are cooled down, and replacements invalidate older links", async () => {
  const now = new Date();
  const first = await createEmailLink("expiry-link@example.test", "browser-four", "/", undefined, now);
  assert(first.token);
  assert.equal((await createEmailLink("expiry-link@example.test", "browser-four", "/", undefined, now)).retryAfter, 60);
  const later = new Date(now.getTime() + EMAIL_LINK_COOLDOWN_MS);
  const replacement = await createEmailLink("expiry-link@example.test", "browser-four", "/", undefined, later);
  assert(replacement.token);
  assert.equal(await verifyEmailLink(first.token, "browser-four", false, later), null);
  assert.equal(await verifyEmailLink(replacement.token, "browser-four", true, new Date(later.getTime() + EMAIL_LINK_LIFETIME_MS)), null);
});

test("a link cannot redirect outside this app, including browser-normalized control characters", async () => {
  for (const [index, next] of ["https://evil.example", "//evil.example", "/\\evil.example", "/\n/evil.example", "/\t/evil.example"].entries()) {
    const issued = await createEmailLink(`redirect-${index}@example.test`, "browser-five", next);
    assert(issued.token);
    const result = await verifyEmailLink(issued.token, "browser-five");
    assert(result && !result.needsConfirmation);
    assert.equal(result.next, "/");
  }
});
