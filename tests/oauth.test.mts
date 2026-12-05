import assert from "node:assert/strict";
import { after, test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, createHmac } from "node:crypto";

const directory = mkdtempSync(join(tmpdir(), "swapcommunity-oauth-"));
Object.assign(process.env, {
  NODE_ENV: "test", DATABASE_URL: `file:${directory}/auth.db`,
  SESSION_SECRET: "test-only-session-secret-at-least-32-characters",
  APP_URL: "https://theswapcommunity.com",
  GOOGLE_CLIENT_ID: "test-client", GOOGLE_CLIENT_SECRET: "test-secret",
  FACEBOOK_APP_ID: "test-facebook-app", FACEBOOK_APP_SECRET: "test-facebook-secret",
});
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
  env: process.env, stdio: "pipe",
});
const { db } = await import("../src/lib/db");
const { signInWithProvider } = await import("../src/lib/oauth-users");
const { authorizeUrl, providerConfig, newState, newVerifier, exchangeCode, fetchProfile } = await import("../src/lib/oauth");
const { signPayload, readPayload } = await import("../src/lib/session");
after(async () => { await db.$disconnect(); rmSync(directory, { recursive: true, force: true }); });

test("Google authorization uses the exact callback, state, minimal scopes and S256 PKCE", () => {
  const verifier = newVerifier();
  const state = newState();
  const url = authorizeUrl("google", providerConfig("google")!, state, verifier);
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("redirect_uri"), "https://theswapcommunity.com/api/auth/google/callback");
  assert.equal(url.searchParams.get("scope"), "openid email profile");
  assert.equal(url.searchParams.get("state"), state);
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("code_challenge"), createHash("sha256").update(verifier).digest("base64url"));
});

test("OAuth handshake rejects tampered and expired values", () => {
  const signed = signPayload({ state: "browser-state" }, 1000, 1000);
  assert.equal(readPayload<{ state: string }>(signed, 1500)?.state, "browser-state");
  assert.equal(readPayload(signed, 2001), null);
  assert.equal(readPayload("x" + signed, 1500), null);
});

test("Google exchanges the code server-side with the PKCE verifier and checks provider profile", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    if (String(input).includes("oauth2.googleapis.com/token")) {
      const body = init!.body as URLSearchParams;
      assert.equal(init!.method, "POST");
      assert.equal(body.get("code"), "one-use-code");
      assert.equal(body.get("code_verifier"), "test-verifier");
      assert.equal(body.get("client_secret"), "test-secret");
      return Response.json({ access_token: "test-token" });
    }
    assert.equal((init!.headers as Record<string, string>).Authorization, "Bearer test-token");
    return Response.json({ sub: "google-123", name: "Test User", email: "test@example.invalid", email_verified: true });
  });
  const token = await exchangeCode("google", "one-use-code", "test-verifier");
  assert.equal(token, "test-token");
  const profile = await fetchProfile("google", token!);
  assert.equal(profile?.id, "google-123");
  assert.equal(profile?.emailVerified, true);
});

test("Google signup persists a provider identity and repeat login reuses the same account", async () => {
  const profile = { id: "returning-google-id", name: "Test", email: "new@example.invalid", emailVerified: true };
  const first = await signInWithProvider("google", profile);
  assert.ok("user" in first);
  const second = await signInWithProvider("google", { ...profile, email: "changed@example.invalid" });
  assert.deepEqual(second, first);
  assert.equal(await db.oAuthAccount.count(), 1);
});

test("unverified Google emails and existing password accounts are never silently linked", async () => {
  const profile = { id: "different-google-id", name: "Test", email: "password@example.invalid", emailVerified: false };
  assert.deepEqual(await signInWithProvider("google", profile), { error: "email_unverified" });
  await db.user.create({ data: { name: "Password user", email: profile.email, passwordHash: "test-only-hash" } });
  assert.deepEqual(await signInWithProvider("google", { ...profile, emailVerified: true }), { error: "email_taken" });
  assert.equal(await db.oAuthAccount.count(), 1);
});

test("production cannot redirect provider token requests to a test endpoint", () => {
  Object.assign(process.env, { NODE_ENV: "production", GOOGLE_TOKEN_URL: "http://untrusted.invalid/token" });
  try { assert.equal(providerConfig("google")?.tokenUrl, "https://oauth2.googleapis.com/token"); }
  finally { Object.assign(process.env, { NODE_ENV: "test" }); delete process.env.GOOGLE_TOKEN_URL; }
});

test("public listing responses exclude account emails and password hashes", async () => {
  const passwordUser = await db.user.findUniqueOrThrow({ where: { email: "password@example.invalid" } });
  const googleUser = await db.oAuthAccount.findFirstOrThrow();
  await db.ad.create({ data: {
    title: "Privacy test", description: "Test fixture", category: "GIVE_AWAY", size: "S",
    photos: "[]", address: "Test location", timeSlots: "[]", price: 0, serviceFee: 0, total: 0,
    posterId: passwordUser.id, claimedById: googleUser.userId,
  } });
  const { GET } = await import("../src/app/api/ads/route");
  const response = await GET();
  const ads = await response.json();
  assert.equal(ads.length, 1);
  assert.deepEqual(Object.keys(ads[0].poster).sort(), ["id", "name"]);
  assert.deepEqual(Object.keys(ads[0].claimedBy).sort(), ["id", "name"]);
});

test("Facebook requests only public profile and never exposes the app secret in authorization", () => {
  const url = authorizeUrl("facebook", providerConfig("facebook")!, "facebook-browser-state");
  assert.equal(url.origin, "https://www.facebook.com");
  assert.equal(url.pathname, "/v27.0/dialog/oauth");
  assert.equal(url.searchParams.get("scope"), "public_profile");
  assert.equal(url.searchParams.get("redirect_uri"), "https://theswapcommunity.com/api/auth/facebook/callback");
  assert.equal(url.searchParams.get("state"), "facebook-browser-state");
  assert.equal(url.searchParams.has("client_secret"), false);
});

test("Facebook uses server authentication and app-secret proof, without a token in the URL", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(url.searchParams.has("access_token"), false);
    assert.equal(url.searchParams.get("fields"), "id,name");
    assert.equal((init!.headers as Record<string, string>).Authorization, "Bearer facebook-test-token");
    assert.equal(url.searchParams.get("appsecret_proof"), createHmac("sha256", "test-facebook-secret").update("facebook-test-token").digest("hex"));
    return Response.json({ id: "facebook-person", name: "Facebook Person" });
  });
  assert.deepEqual(await fetchProfile("facebook", "facebook-test-token"), {
    id: "facebook-person", name: "Facebook Person", email: null, emailVerified: false,
  });
});

test("Facebook signup works without email and returning login reuses the provider identity", async () => {
  const profile = { id: "facebook-person", name: "Facebook Person", email: null, emailVerified: false };
  const first = await signInWithProvider("facebook", profile);
  assert.ok("user" in first);
  assert.deepEqual(await signInWithProvider("facebook", profile), first);
  const account = await db.oAuthAccount.findUniqueOrThrow({ where: { provider_providerAccountId: { provider: "facebook", providerAccountId: profile.id } } });
  const user = await db.user.findUniqueOrThrow({ where: { id: account.userId } });
  assert.equal(user.email, null);
  assert.equal(user.passwordHash, null);
});
