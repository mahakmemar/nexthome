import { expect, test } from "@playwright/test";
import { choosePickupTime, EMAILS, SIM_PASSWORD, continueWithEmail, loadScenario, logIn, signUp, latestSignInLink } from "./sim";

import { createRequire } from "node:module";

const Database = createRequire(__filename)("better-sqlite3");

test.beforeEach(async ({ request }) => {
  await loadScenario(request, "booked-ads");
});

// Email visitors verify a link without choosing or entering a password.

test("a new email signs up and is logged in @desktop", async ({ page }) => {
  const db = new Database(process.env.DATABASE_URL?.replace(/^file:/, "") ?? "simulate.db");
  try {
    db.prepare('INSERT INTO "User" (id, name, isSelf, createdAt) VALUES (?, ?, ?, ?)')
      .run("legacy-demo-user", "You", 1, Date.now());
    db.prepare('UPDATE "Ad" SET title = ?, posterId = ? WHERE status = ?')
      .run("Legacy stroller", "legacy-demo-user", "ACTIVE");
  } finally {
    db.close();
  }
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in or sign up" })).toBeVisible();
  await signUp(page, "new.person@sim.test");
  await page.waitForURL("/");
  await page.goto("/my-ads");
  await expect(page.getByText("You haven't posted any ads yet.")).toBeVisible();
  await expect(page.locator('a[href^="/ads/"]')).toHaveCount(0);
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "new.person" })).toBeVisible();
  await expect(page.getByText("new.person@sim.test")).toBeVisible();
});

test("an existing email receives a verification link without asking for a password @desktop", async ({ page }) => {
  await page.goto("/login");
  await continueWithEmail(page, EMAILS.buyer);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(page.getByTestId("auth-email")).toHaveText(EMAILS.buyer);
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Verification code", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await continueWithEmail(page, "someone.new@sim.test");
  await expect(page.getByTestId("auth-email")).toHaveText("someone.new@sim.test");
  await expect(page.getByRole("button", { name: "Send a new link", exact: true })).toBeVisible();
});

test("invalid email is rejected and a verification link signs in without a password", async ({ page }) => {
  await page.goto("/login");
  await continueWithEmail(page, "not-an-email");
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await continueWithEmail(page, "someone@sim.test");
  await expect(page.getByRole("heading", { name: "Check your email", exact: true })).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  await page.goto(await latestSignInLink(page.request, "someone@sim.test"));
  await expect(page).toHaveURL("http://localhost:3000/");
});

test("passwordless log in and log out preserve the existing account", async ({ page, request }) => {
  expect((await request.post("/api/auth/login", { data: { email: EMAILS.buyer, password: "wrong-password" } })).status()).toBe(401);
  await page.goto("/login");
  await logIn(page, EMAILS.buyer);
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Bea Buyer" })).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "You're not logged in" })).toBeVisible();
});

test("picking up while logged out comes back to the same ad and time after logging in", async ({ page, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  await page.goto(`/ads/${ads.open}`);
  await choosePickupTime(page, "14:00–15:00");
  await page.getByRole("button", { name: "PICK UP" }).click();
  await expect(page.getByText("Log in or sign up to pick this up")).toBeVisible();

  await page.getByRole("link", { name: "Log in or sign up" }).click();
  await page.waitForLoadState("networkidle");
  await logIn(page, EMAILS.buyer, SIM_PASSWORD);

  await page.waitForURL(new RegExp(`/ads/${ads.open}`));
  await expect(page.getByRole("radio", { name: "14:00–15:00" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "PICK UP" }).click();
  await expect(page.getByText("You have booked Today 14:00–15:00 to pick up this item.")).toBeVisible();
});

test("an old /signup link goes to the same screen", async ({ page }) => {
  await page.goto("/signup?next=/my-ads");
  await expect(page).toHaveURL(/\/login\?next=%2Fmy-ads$/);
  await expect(page.getByRole("heading", { name: "Log in or sign up" })).toBeVisible();
});

test("the email check can't be flooded", async ({ request }) => {
  const statuses: number[] = [];
  for (let i = 0; i < 35; i++) {
    statuses.push((await request.post("/api/auth/check-email", { data: { email: `x${i}@sim.test` } })).status());
  }
  expect(statuses.slice(0, 30).every((s) => s === 200)).toBeTruthy();
  expect(statuses).toContain(429);
});

test("a login link can't send you to another website", async ({ page }) => {
  await page.goto("/login?next=//evil.example.com/steal");
  await logIn(page, EMAILS.buyer, SIM_PASSWORD);
  await page.waitForURL("http://localhost:3000/");
  expect(new URL(page.url()).host).toBe("localhost:3000");
});

test("Google and Facebook sign-in say they aren't set up yet", async ({ page }) => {
  for (const provider of ["Google", "Facebook"]) {
    await page.goto("/login");
    await page.getByRole("link", { name: `Continue with ${provider}` }).click();
    await expect(page.getByText("That sign-in option isn't set up yet. Continue with your email instead.")).toBeVisible();
  }
});
