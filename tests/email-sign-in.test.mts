import assert from "node:assert/strict";
import { after, test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "swap-email-sign-in-"));
Object.assign(process.env, { DATABASE_URL: `file:${directory}/auth.db`, SESSION_SECRET: "email-sign-in-unit-test-secret-at-least-32-characters", SIMULATE: "" });
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env: process.env, stdio: "pipe" });
const { db } = await import("../src/lib/db");
const { createEmailSignIn, verifyEmailSignIn, EMAIL_CODE_LIFETIME_MS, EMAIL_CODE_COOLDOWN_MS, EMAIL_CODE_MAX_ATTEMPTS } = await import("../src/lib/email-sign-in");
after(async () => { await db.$disconnect(); rmSync(directory, { recursive: true, force: true }); });

test("only a verified, browser-bound code creates a passwordless account", async () => {
  const email = "new@example.test", browser = "browser-secret-one";
  const issued = await createEmailSignIn(email, browser);
  assert(issued.id && issued.code);
  assert.match(issued.code, /^\d{6}$/);
  assert.equal(await db.user.count({ where: { email } }), 0);
  const stored = await db.emailSignIn.findUniqueOrThrow({ where: { email } });
  assert.equal(stored.codeHash.length, 64);
  assert.notEqual(stored.codeHash, issued.code);
  assert.notEqual(stored.browserHash, browser);
  assert.equal(await verifyEmailSignIn(issued.id, issued.code, "another-browser"), null);
  assert.equal(await db.user.count({ where: { email } }), 0);
  const wrong = String((Number(issued.code) + 1) % 1_000_000).padStart(6, "0");
  assert.equal(await verifyEmailSignIn(issued.id, wrong, browser), null);
  const result = await verifyEmailSignIn(issued.id, issued.code, browser);
  assert(result);
  const user = await db.user.findUniqueOrThrow({ where: { id: result.id } });
  assert.equal(user.email, email);
  assert.equal(user.passwordHash, null);
  assert.equal(user.isAdmin, false);
  assert.equal(await verifyEmailSignIn(issued.id, issued.code, browser), null);
});

test("codes expire, stop after five guesses, and resends invalidate the previous challenge", async () => {
  const now = new Date(), browser = "browser-secret-two";
  const expired = await createEmailSignIn("expired@example.test", browser, now);
  assert(expired.id && expired.code);
  assert.equal(await verifyEmailSignIn(expired.id, expired.code, browser, new Date(now.getTime() + EMAIL_CODE_LIFETIME_MS)), null);
  const locked = await createEmailSignIn("locked@example.test", browser, now);
  assert(locked.id && locked.code);
  const wrong = String((Number(locked.code) + 1) % 1_000_000).padStart(6, "0");
  for (let i = 0; i < EMAIL_CODE_MAX_ATTEMPTS; i++) assert.equal(await verifyEmailSignIn(locked.id, wrong, browser, now), null);
  assert.equal(await verifyEmailSignIn(locked.id, locked.code, browser, now), null);
  const replacement = await createEmailSignIn("locked@example.test", browser, new Date(now.getTime() + EMAIL_CODE_COOLDOWN_MS));
  assert(replacement.id && replacement.code);
  assert.notEqual(replacement.id, locked.id);
  assert.equal(await verifyEmailSignIn(locked.id, locked.code, browser, new Date(now.getTime() + EMAIL_CODE_COOLDOWN_MS)), null);
  assert(await verifyEmailSignIn(replacement.id, replacement.code, browser, new Date(now.getTime() + EMAIL_CODE_COOLDOWN_MS)));
});

test("request cooldown preserves the current code and returning users keep their account and password", async () => {
  const email = "existing@example.test", browser = "browser-secret-three", now = new Date();
  const user = await db.user.create({ data: { email, name: "Existing", passwordHash: "unchanged-password-hash", loginCount: 7 } });
  const issued = await createEmailSignIn(email, browser, now);
  assert(issued.id && issued.code);
  assert.equal((await createEmailSignIn(email, "other-browser", now)).retryAfter, 60);
  const result = await verifyEmailSignIn(issued.id, issued.code, browser, now);
  assert.equal(result?.id, user.id);
  const preserved = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(preserved.passwordHash, "unchanged-password-hash");
  assert.equal(preserved.loginCount, 7);
  assert.equal(await db.user.count({ where: { email } }), 1);
});

test("concurrent verification consumes a code only once", async () => {
  const email = "concurrent@example.test", browser = "browser-secret-four";
  const issued = await createEmailSignIn(email, browser);
  assert(issued.id && issued.code);
  const results = await Promise.all([
    verifyEmailSignIn(issued.id, issued.code, browser),
    verifyEmailSignIn(issued.id, issued.code, browser),
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await db.user.count({ where: { email } }), 1);
});

test("email availability requires a sender and delivery failures return false", async t => {
  const { emailDeliveryAvailable, sendMail } = await import("../src/lib/mailer");
  const original = { key: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM };
  try {
    process.env.RESEND_API_KEY = "";
    process.env.EMAIL_FROM = "";
    assert.equal(emailDeliveryAvailable(), false);
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.EMAIL_FROM = "SwapCommunity <hello@example.test>";
    assert.equal(emailDeliveryAvailable(), true);
    t.mock.method(globalThis, "fetch", async () => new Response("Provider unavailable", { status: 503 }));
    assert.equal(await sendMail({ to: "not-sent@example.test", subject: "Test", text: "Never sent outside this test." }), false);
  } finally {
    if (original.key === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = original.key;
    if (original.from === undefined) delete process.env.EMAIL_FROM; else process.env.EMAIL_FROM = original.from;
  }
});
