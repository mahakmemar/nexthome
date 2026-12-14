import { expect, test } from "@playwright/test";

test("unconfigured email delivery cannot claim a link was sent or fall back to a password", async ({ page, request }) => {
  const checked = await request.post("/api/auth/check-email", { data: { email: "not-created@example.invalid" } });
  expect((await checked.json()).emailCodeAvailable).toBe(false);
  expect((await request.post("/api/auth/email-code", { data: { email: "not-created@example.invalid" } })).status()).toBe(503);
  expect((await request.post("/api/auth/email-code/verify", { data: { code: "123456" } })).status()).toBe(400);
  expect((await request.post("/api/auth/email-link", { data: { email: "not-created@example.invalid" } })).status()).toBe(503);
  const after = await request.post("/api/auth/check-email", { data: { email: "not-created@example.invalid" } });
  expect((await after.json()).exists).toBe(false);
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("not-created@example.invalid");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "We can't send sign-in emails right now" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check your email", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Verification code", { exact: true })).toHaveCount(0);
});
