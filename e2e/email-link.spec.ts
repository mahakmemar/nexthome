import { expect, test } from "@playwright/test";
import { choosePickupTime, continueWithEmail, latestSignInLink, loadScenario, newPage, setClock } from "./sim";

test.beforeEach(async ({ request }) => { await loadScenario(request, "booked-ads"); });

test("returning pickup users click an email link and keep their selected ad and time @desktop", async ({ page, request }) => {
  const { ads, users } = await loadScenario(request, "booked-ads");
  await page.goto(`/ads/${ads.open}`);
  await choosePickupTime(page, "14:00–15:00");
  await page.getByRole("button", { name: "PICK UP", exact: true }).click();
  await page.getByRole("link", { name: "Log in or sign up", exact: true }).click();
  await continueWithEmail(page, "buyer@sim.test");
  await expect(page.getByRole("heading", { name: "Check your email", exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("We sent a verification link to your email.");
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Verification code", { exact: true })).toHaveCount(0);
  const verified = page.waitForResponse(response => response.url().endsWith("/api/auth/email-link/verify"));
  await page.goto(await latestSignInLink(page.request, "buyer@sim.test"));
  expect((await (await verified).json()).id).toBe(users.buyer);
  await expect(page).toHaveURL(new RegExp(`/ads/${ads.open}\\?slot=`));
  await expect(page.getByRole("radio", { name: "14:00–15:00", exact: true })).toBeChecked();
  expect((await (await page.request.get(`/api/ads/${ads.open}`)).json()).status).toBe("ACTIVE");
  await page.getByRole("button", { name: "PICK UP", exact: true }).click();
  await expect(page.getByText("You have booked Today 14:00–15:00 to pick up this item.", { exact: true })).toBeVisible();
});

test("a pickup account created without a password can return by email link @desktop", async ({ page, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const next = `/ads/${ads.open}?slot=2026-12-05%4014-15`;
  const created = await page.request.post("/api/auth/signup-pickup", { headers: { Origin: "http://localhost:3000" }, data: { email: "returning.pickup@sim.test", adId: ads.open, slot: "2026-12-05@14-15" } });
  expect(created.status()).toBe(201);
  const original = await created.json();
  await page.request.post("/api/auth/logout");
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await continueWithEmail(page, "returning.pickup@sim.test");
  await expect(page.getByRole("heading", { name: "Check your email", exact: true })).toBeVisible();
  const verified = page.waitForResponse(response => response.url().endsWith("/api/auth/email-link/verify"));
  await page.goto(await latestSignInLink(page.request, "returning.pickup@sim.test"));
  expect((await (await verified).json()).id).toBe(original.id);
  await expect(page).toHaveURL(new RegExp(`/ads/${ads.open}\\?slot=`));
  await expect(page.getByRole("radio", { name: "14:00–15:00", exact: true })).toBeChecked();
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
});

test("email previews cannot sign in, verification is single-use, and the stored destination wins", async ({ request }) => {
  expect((await request.post("/api/auth/email-link", { data: { email: "preview@sim.test", next: "/account" } })).status()).toBe(200);
  const link = await latestSignInLink(request, "preview@sim.test");
  const token = new URLSearchParams(new URL(link).hash.slice(1)).get("token");
  expect((await request.get(link.split("#")[0])).status()).toBe(200);
  expect((await request.get("/api/auth/email-link/verify")).status()).toBe(405);
  const response = await request.post("/api/auth/email-link/verify", { data: { token, next: "https://evil.example" } });
  expect(response.status()).toBe(200);
  expect((await response.json()).next).toBe("/account");
  expect((await request.post("/api/auth/email-link/verify", { data: { token, confirmed: true } })).status()).toBe(400);
});

test("opening a link on another device asks for confirmation before signing in @desktop", async ({ browser, page }) => {
  expect((await page.request.post("/api/auth/email-link", { data: { email: "buyer@sim.test", next: "/account" } })).status()).toBe(200);
  const visitor = await newPage(browser);
  await visitor.goto(await latestSignInLink(page.request, "buyer@sim.test"));
  await expect(visitor.getByRole("heading", { name: "Confirm your sign-in", exact: true })).toBeVisible();
  await expect(visitor.getByText("buyer@sim.test", { exact: true })).toBeVisible();
  expect(new URL(visitor.url()).hash).toBe("");
  expect((await visitor.context().cookies()).some(cookie => cookie.name === "session")).toBe(false);
  await visitor.getByRole("button", { name: "Continue to SwapCommunity", exact: true }).click();
  await expect(visitor).toHaveURL("http://localhost:3000/account");
  await expect(visitor.getByRole("heading", { name: "Bea Buyer", exact: true })).toBeVisible();
});

test("links expire, resends replace them, and cross-site requests are refused", async ({ request }) => {
  const data = { email: "expiry@sim.test", next: "//evil.example" };
  expect((await request.post("/api/auth/email-link", { data, headers: { Origin: "https://evil.example" } })).status()).toBe(403);
  expect((await request.post("/api/auth/email-link", { data })).status()).toBe(200);
  const first = new URLSearchParams(new URL(await latestSignInLink(request, data.email)).hash.slice(1)).get("token");
  expect((await request.post("/api/auth/email-link", { data })).status()).toBe(429);
  await setClock(request, "2026-12-05T09:02");
  expect((await request.post("/api/auth/email-link", { data })).status()).toBe(200);
  expect((await request.post("/api/auth/email-link/verify", { data: { token: first } })).status()).toBe(400);
  const token = new URLSearchParams(new URL(await latestSignInLink(request, data.email)).hash.slice(1)).get("token");
  expect((await request.post("/api/auth/email-link/verify", { data: { token }, headers: { Origin: "https://evil.example" } })).status()).toBe(403);
  await setClock(request, "2026-12-05T09:17");
  expect((await request.post("/api/auth/email-link/verify", { data: { token } })).status()).toBe(400);
});
