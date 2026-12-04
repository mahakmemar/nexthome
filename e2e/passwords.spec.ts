import { expect, test, type APIRequestContext } from "@playwright/test";
import { EMAILS, SIM_PASSWORD, loadScenario, newPage, pageAs } from "./sim";

test.beforeEach(async ({ request }) => {
  await loadScenario(request, "booked-ads");
});

/** The newest reset link emailed to this address (simulate mode keeps the mail in an outbox). */
async function latestResetLink(request: APIRequestContext, email: string) {
  const mails: { to: string; text: string }[] = await (await request.get("/api/sim/outbox")).json();
  const mail = [...mails].reverse().find((m) => m.to === email);
  return mail ? mail.text.match(/https?:\/\/\S+\/reset-password\?token=\S+/)?.[0] ?? null : null;
}

async function logIn(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

test("forgot password: the emailed link sets a new password, once", async ({ browser, request }) => {
  const page = await newPage(browser);
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.waitForLoadState("networkidle"); // let the page finish loading before using the form
  await page.getByLabel("Email").fill(EMAILS.buyer);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByTestId("reset-sent")).toBeVisible();

  const link = await latestResetLink(request, EMAILS.buyer);
  expect(link).not.toBeNull();
  await page.goto(link!);
  await page.getByLabel("New password", { exact: true }).fill("brand-new-pass1");
  await page.getByLabel("Repeat new password").fill("brand-new-pass1");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByTestId("password-reset-done")).toBeVisible();

  // The new password works, the old one doesn't.
  await logIn(page, EMAILS.buyer, SIM_PASSWORD);
  await expect(page.getByRole("alert").filter({ hasText: "Incorrect email or password" })).toBeVisible();
  await logIn(page, EMAILS.buyer, "brand-new-pass1");
  await expect(page).toHaveURL(/localhost:3000\/$/);

  // The same link can't be used again.
  await page.goto(link!);
  await page.getByLabel("New password", { exact: true }).fill("another-pass-22");
  await page.getByLabel("Repeat new password").fill("another-pass-22");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
});

test("forgot password: an unknown email gets the same answer and no email", async ({ browser, request }) => {
  const page = await newPage(browser);
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("nobody@sim.test");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByTestId("reset-sent")).toBeVisible();
  expect(await latestResetLink(request, "nobody@sim.test")).toBeNull();
});

test("a reset link needs a matching new password of 8+ characters, and a made-up link fails", async ({ browser, request }) => {
  const page = await newPage(browser);
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(EMAILS.buyer2);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByTestId("reset-sent")).toBeVisible();
  await page.goto((await latestResetLink(request, EMAILS.buyer2))!);

  await page.getByLabel("New password", { exact: true }).fill("short");
  await page.getByLabel("Repeat new password").fill("short");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Password must be at least 8 characters")).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill("longenough1");
  await page.getByLabel("Repeat new password").fill("different22");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Passwords do not match")).toBeVisible();

  await page.goto("/reset-password?token=made-up");
  await page.getByLabel("New password", { exact: true }).fill("longenough1");
  await page.getByLabel("Repeat new password").fill("longenough1");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
});

test("change password: needs the current password, then the new one works", async ({ browser }) => {
  const poster = await pageAs(browser, "poster");
  await poster.goto("/account");
  await poster.getByRole("link", { name: "Change password" }).click();

  await poster.getByLabel("Current password").fill("not-my-password");
  await poster.getByLabel("New password", { exact: true }).fill("fresh-pass-123");
  await poster.getByLabel("Repeat new password").fill("fresh-pass-123");
  await poster.getByRole("button", { name: "Change password" }).click();
  await expect(poster.getByText("Your current password is not correct")).toBeVisible();

  await poster.getByLabel("Current password").fill(SIM_PASSWORD);
  await poster.getByRole("button", { name: "Change password" }).click();
  await expect(poster.getByTestId("password-changed")).toBeVisible();

  const other = await newPage(browser);
  await logIn(other, EMAILS.poster, SIM_PASSWORD);
  await expect(other.getByRole("alert").filter({ hasText: "Incorrect email or password" })).toBeVisible();
  await logIn(other, EMAILS.poster, "fresh-pass-123");
  await expect(other).toHaveURL(/localhost:3000\/$/);
});

test("change password is for logged-in people only", async ({ browser }) => {
  const visitor = await newPage(browser);
  await visitor.goto("/account/password");
  await expect(visitor).toHaveURL(/\/login\?next=\/account\/password$/);
  const res = await visitor.request.post("/api/auth/change-password", { data: { password: "longenough1", repeatPassword: "longenough1" } });
  expect(res.status()).toBe(401);
});
