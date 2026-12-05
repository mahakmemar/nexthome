import { expect, test } from "@playwright/test";
import { EMAILS, SIM_PASSWORD, continueWithEmail, loadScenario, logIn, signUp } from "./sim";

import { createRequire } from "node:module";

const Database = createRequire(__filename)("better-sqlite3");

test.beforeEach(async ({ request }) => {
  await loadScenario(request, "booked-ads");
});

// Log in and sign up are one screen. It asks for the email, then either the password (there is
// an account for it) or a new password twice (there isn't).

test("a new email signs up and is logged in @desktop", async ({ page }) => {
  const db = new Database("simulate.db");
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

test("an email that already has an account asks for the password instead @desktop", async ({ page }) => {
  await page.goto("/login");
  await continueWithEmail(page, EMAILS.buyer);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByTestId("auth-email")).toHaveText(EMAILS.buyer);
  await expect(page.getByLabel("Repeat password")).toHaveCount(0); // no sign up fields
  await expect(page.getByRole("link", { name: "Forgot password?" })).toBeVisible();

  // "Change" goes back to the email, and a new email starts from scratch.
  await page.getByRole("button", { name: "Change" }).click();
  await continueWithEmail(page, "someone.new@sim.test");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByLabel("Repeat password")).toBeVisible();
});

test("the email and the new password are checked", async ({ page }) => {
  await page.goto("/login");
  await continueWithEmail(page, "not-an-email");
  await expect(page.getByText("Enter a valid email address")).toBeVisible();

  await continueWithEmail(page, "someone@sim.test");
  const password = page.getByPlaceholder("At least 8 characters");
  const repeat = page.getByLabel("Repeat password");
  const submit = page.getByRole("button", { name: "Sign up", exact: true });

  await password.fill("short");
  await repeat.fill("short");
  await submit.click();
  await expect(page.getByText("Password must be at least 8 characters")).toBeVisible();

  await password.fill("longenough1");
  await repeat.fill("different1");
  await submit.click();
  await expect(page.getByText("Passwords do not match")).toBeVisible();
});

test("log in, a wrong password, and log out", async ({ page }) => {
  await page.goto("/login");
  await logIn(page, EMAILS.buyer, "wrong-password");
  await expect(page.getByRole("alert").filter({ hasText: "Incorrect email or password" })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("Password").fill(SIM_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL("/");
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Bea Buyer" })).toBeVisible();

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "You're not logged in" })).toBeVisible();
});

test("picking up while logged out comes back to the same ad and time after logging in", async ({ page, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  await page.goto(`/ads/${ads.open}`);
  await page.getByRole("radio", { name: "14:00–15:00" }).click();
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
    await expect(page.getByText("That sign-in option isn't set up yet. Use your email and password for now.")).toBeVisible();
  }
});
