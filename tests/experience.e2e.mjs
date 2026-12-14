// Run after npm run build. Uses a disposable database and local OTLP collector.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const temporary = mkdtempSync(join(tmpdir(), "swapcommunity-experience-"));
const payloads = [];
const collector = createServer(async (request, response) => {
  assert.equal(request.headers["x-honeycomb-team"], "local-test-key");
  let body = "";
  for await (const chunk of request) body += chunk;
  payloads.push(JSON.parse(body));
  response.writeHead(200, { "content-type": "application/json" }); response.end("{}");
});
await new Promise(resolve => collector.listen(0, "127.0.0.1", resolve));
// Ask the OS for a free port rather than colliding with the developer's server.
const reservation = createServer();
await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
const port = reservation.address().port;
await new Promise(resolve => reservation.close(resolve));
const base = `http://localhost:${port}`;
const env = {
  ...process.env, NODE_ENV: "production", DATABASE_URL: `file:${temporary}/app.db`, SIMULATE: "",
  HONEYCOMB_API_KEY: "local-test-key", HONEYCOMB_API_KEY_FILE: "", OTEL_SDK_DISABLED: "false",
  OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: `http://127.0.0.1:${collector.address().port}/v1/traces`,
  PORT: String(port), HOSTNAME: "127.0.0.1", APP_URL: base,
  SESSION_SECRET: "local-test-session-secret-at-least-32-characters", RESEND_API_KEY: "", VAPID_PRIVATE_KEY: "", OPENAI_API_KEY: "",
};
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env, stdio: "pipe" });
cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
cpSync("public", ".next/standalone/public", { recursive: true });
const child = spawn(process.execPath, [".next/standalone/server.js"], { env, stdio: ["ignore", "pipe", "pipe"] });
let logs = "";
child.stdout.on("data", chunk => logs += chunk); child.stderr.on("data", chunk => logs += chunk);
let browser;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const spans = () => payloads.flatMap(payload => payload.resourceSpans.flatMap(resource => resource.scopeSpans.flatMap(scope => scope.spans)));
const attributes = span => Object.fromEntries(span.attributes.map(attribute => [attribute.key, Object.values(attribute.value)[0]]));
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(logs);
    try { if ((await fetch(`${base}/api/health`)).ok) { ready = true; break; } } catch {}
    await sleep(100);
  }
  assert(ready, logs);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext();
  context.setDefaultTimeout(10000);
  const seed = await context.request.post(`${base}/api/auth/signup`, { data: { email: "existing-journey@example.invalid", password: "existing-password", repeatPassword: "existing-password" } });
  assert.equal(seed.status(), 201);
  await context.request.post(`${base}/api/auth/logout`);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${base}/login`);
  assert.equal(await page.locator("html").getAttribute("data-observability"), "1");
  await page.getByLabel("Email", { exact: true }).fill("existing-journey@example.invalid");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "We can't send sign-in emails right now" }).waitFor();
  assert.equal(await page.getByLabel("Password", { exact: true }).count(), 0);
  const rejected = page.waitForResponse(response => response.url().endsWith("/api/auth/login"));
  // The legacy API remains authenticated; fixture calls must not depend on the removed password UI.
  await page.evaluate(() => fetch("/api/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "existing-journey@example.invalid", password: "private-password" }),
  }).then(response => response.status));
  assert.equal((await rejected).status(), 401, logs);
  const privateLinkToken = "x".repeat(43);
  await page.goto(`${base}/email-sign-in#token=${privateLinkToken}`);
  await page.getByRole("heading", { name: "Sign-in link unavailable", exact: true }).waitFor();
  await page.getByRole("link", { name: "Request a new link", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).waitFor();
  const created = page.waitForResponse(response => response.url().endsWith("/api/auth/signup"));
  // Create the isolated trace-test identity through the existing API; no real emails are sent.
  await page.evaluate(() => fetch("/api/auth/signup", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "private-journey@example.invalid", password: "private-password", repeatPassword: "private-password" }),
  }).then(response => response.status));
  const signup = await created;
  assert.equal(signup.status(), 201);
  await page.goto(`${base}/`);
  const accountIdentity = await signup.headerValue("x-swap-observation");
  const userId = JSON.parse(Buffer.from(accountIdentity.split(".")[0], "base64url").toString()).userId;
  await page.goto(`${base}/post`);
  const signedIdentity = await page.locator("html").getAttribute("data-observation-identity");
  const image = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#447788" } }).png().toBuffer();
  await page.locator('#photo-input').setInputFiles({ name: "private-photo.png", mimeType: "image/png", buffer: image });
  await page.getByRole("img", { name: "Photo 1", exact: true }).waitFor();
  await page.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await page.getByRole("combobox").waitFor();
  await page.evaluate(() => {
    window.dispatchEvent(new ErrorEvent("error", { error: new TypeError("private-error-message"), message: "private-error-message" }));
    window.dispatchEvent(new Event("offline"));
  });
  // A background request has its own trace, without a stale UI parent.
  const pollTrace = await page.evaluate(async () => {
    await new Promise(resolve => setTimeout(resolve, 50));
    return (await fetch("/api/ads?search=private-search")).headers.get("x-swap-trace-id");
  });
  await page.route("**/api/geocode?*", route => route.abort("failed"));
  await page.evaluate(() => fetch("/api/geocode?q=private-address").catch(() => {}));
  // Let the regular 3-second flush deliver these requests before leaving the page: a beacon sent while
  // a page unloads is best-effort, and on a busy CI runner it can be lost.
  for (let i = 0; i < 150 && !spans().some(span => span.name === "browser.request" && span.traceId === pollTrace); i++) await sleep(100);
  const untrusted = await context.request.post(`${base}/api/telemetry`, { headers: { origin: "https://untrusted.invalid" }, data: {} });
  assert.equal(untrusted.status(), 403);
  const malformed = await context.request.post(`${base}/api/telemetry`, { headers: { origin: base }, data: { sessionId: "bad", events: [] } });
  assert.equal(malformed.status(), 400);
  await page.goto(`${base}/account`);
  const logout = page.waitForResponse(response => response.url().endsWith("/api/auth/logout"));
  await page.getByRole("button", { name: /log out|sign out/i }).click();
  assert.equal((await logout).status(), 200);
  await page.getByRole("link", { name: "Log in or sign up", exact: true }).waitFor();
  const delayed = await context.request.post(`${base}/api/telemetry`, { headers: { origin: base }, data: {
    sessionId: "d".repeat(32), identity: signedIdentity, userId: "forged-user", events: [{
      kind: "ui.click", traceId: "a".repeat(32), spanId: "b".repeat(16), pageId: "c".repeat(32), page: "/account", time: Date.now(), duration: 0,
    }],
  } });
  assert.equal(delayed.status(), 202);
  for (let i = 0; i < 150; i++) {
    if (spans().some(span => span.name === "browser.error") && spans().some(span => span.name === "auth.logout") && spans().some(span => span.traceId === "a".repeat(32))) break;
    await sleep(100);
  }
  const all = spans();
  const login = all.find(span => span.name === "auth.login");
  assert(login && attributes(login)["app.outcome"] === "rejected");
  const signupSpan = all.find(span => span.name === "auth.signup" && attributes(span)["user.id"] === userId);
  assert.equal(attributes(signupSpan)["user.id"], userId);
  const logoutSpan = all.find(span => span.name === "auth.logout" && attributes(span)["user.id"] === userId);
  assert.equal(attributes(logoutSpan)["user.id"], userId);
  assert.equal(attributes(all.find(span => span.traceId === "a".repeat(32)))["user.id"], userId, "Delayed pre-logout events must retain the signed account identity");
  const checkEmail = all.find(span => span.name === "auth.check_email");
  assert(checkEmail);
  assert(all.some(span => span.name === "auth.email_link.request" && attributes(span)["http.response.status_code"] === 503));
  assert(all.some(span => span.name === "auth.email_link.verify" && attributes(span)["http.response.status_code"] === 400));
  const request = all.find(span => span.name === "browser.request" && attributes(span)["http.route"] === "/api/auth/check-email");
  const interaction = all.find(span => span.spanId === request?.parentSpanId && span.traceId === request?.traceId);
  assert(interaction && interaction.name === "ui.submit", "Email check must be a child of its UI submission");
  assert.equal(checkEmail.traceId, request.traceId, "Browser and server must share a trace");
  const poll = all.find(span => span.name === "browser.request" && span.traceId === pollTrace);
  assert(poll, "The background request's span must reach the collector");
  assert(!poll.parentSpanId, "A background request must not inherit a stale interaction");
  assert(all.some(span => span.name.startsWith("prisma.") && span.traceId === checkEmail.traceId));
  assert(all.some(span => span.name === "wizard.step" && attributes(span)["wizard.step"] === "address" && attributes(span)["user.id"] === userId));
  assert(all.some(span => span.name === "browser.error" && attributes(span)["error.type"] === "TypeError"));
  assert(all.some(span => span.name === "browser.request" && attributes(span)["app.outcome"] === "error"));
  assert(all.some(span => span.name === "web.vital"));
  const serialized = JSON.stringify(payloads);
  for (const secret of ["existing-journey@example.invalid", "existing-password", "private-photo.png", "private-journey@example.invalid", "private-password", "private-search", "private-address", "private-error-message", "local-test-key", "forged-user", privateLinkToken, signedIdentity]) assert(!serialized.includes(secret), `${secret} leaked to telemetry`);
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log(`Experience test passed: ${all.length} spans; UI → browser request → API → database; account identity, rejected login, wizard progress, errors, vitals, logout, ingestion validation, and redaction.`);
} catch (error) {
  console.error("Experience check failed:", error);
  console.error(logs);
  throw error;
} finally {
  await Promise.race([browser?.close(), sleep(3000)]);
  child.kill("SIGTERM");
  const timeout = setTimeout(() => child.kill("SIGKILL"), 3000);
  await new Promise(resolve => child.exitCode !== null ? resolve() : child.once("exit", resolve));
  clearTimeout(timeout);
  collector.closeAllConnections();
  await new Promise(resolve => collector.close(resolve));
  rmSync(temporary, { recursive: true, force: true });
}
