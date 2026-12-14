import { expect, test, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { pngPhoto } from "../e2e/images";
import { choosePickupTime } from "../e2e/sim";

async function offer(request: APIRequestContext) {
  const email = `pickup-seller-${randomUUID()}@example.invalid`;
  expect((await request.post("/api/auth/signup", { data: { email, password: "test-publisher-password", repeatPassword: "test-publisher-password" } })).status()).toBe(201);
  const upload = await request.post("/api/uploads", { multipart: { file: { name: "photo.png", mimeType: "image/png", buffer: await pngPhoto() } } });
  expect(upload.status()).toBe(201);
  const date = new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Vancouver" });
  const slot = `${date}@14-15`;
  const created = await request.post("/api/ads", { data: {
    title: "Email pickup signup test", description: "Test pickup", category: "GIVE_AWAY", subCategory: "Furniture", size: "M",
    photos: [(await upload.json()).url], address: "800 Robson Street, V6Z 3B7 Vancouver", latitude: 49.2827, longitude: -123.1207,
    timeSlots: [slot, `${date}@16-17`], price: 0,
  } });
  expect(created.status()).toBe(201);
  return { adId: (await created.json()).id as string, slot, publisherEmail: email };
}

test("new pickup email works without mail configuration, confirms the chosen time, then optionally sets a password", async ({ page, request }) => {
  const { adId } = await offer(request);
  const email = `new-pickup-${randomUUID()}@example.invalid`;
  expect((await (await page.request.post("/api/auth/check-email", { data: { email } })).json()).emailCodeAvailable).toBe(false);
  await page.goto(`/ads/${adId}`);
  await choosePickupTime(page, "14:00–15:00");
  await page.getByRole("button", { name: "PICK UP", exact: true }).click();
  await page.getByRole("link", { name: "Log in or sign up", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  const signup = page.waitForResponse(response => response.url().endsWith("/api/auth/signup-pickup"));
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  expect((await signup).status()).toBe(201);
  await expect(page).toHaveURL(new RegExp(`/ads/${adId}\\?slot=`));
  await expect(page.getByRole("radio", { name: "14:00–15:00", exact: true })).toBeChecked();
  await expect(page.getByText("Review your selected pickup time, then tap Pick up to confirm.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Verification code", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Set a password for next time?", exact: true })).toHaveCount(0);
  expect((await (await page.request.get(`/api/ads/${adId}`)).json()).status).toBe("ACTIVE");
  await page.getByRole("button", { name: "PICK UP", exact: true }).click();
  await expect(page.getByText(/You have booked .*14:00–15:00 to pick up this item\./)).toBeVisible();
  const prompt = page.getByRole("region", { name: "Set a password for next time?", exact: true });
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "Set a password", exact: true }).click();
  await prompt.getByLabel("New password", { exact: true }).fill("my-new-pickup-password");
  await prompt.getByLabel("Repeat new password", { exact: true }).fill("my-new-pickup-password");
  await prompt.getByRole("button", { name: "Set password", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Your password is saved. Your pickup stays confirmed." })).toBeVisible();
  expect((await (await page.request.get(`/api/ads/${adId}`)).json()).status).toBe("CLAIMED");
  await page.request.post("/api/auth/logout");
  expect((await page.request.post("/api/auth/login", { data: { email, password: "my-new-pickup-password" } })).status()).toBe(200);
  await page.reload();
  await expect(page.getByText(/You have booked .*14:00–15:00 to pick up this item\./)).toBeVisible();
});

test("email-only pickup signup cannot sign into an existing account or grant administrator access", async ({ page, request, baseURL }) => {
  const { adId, slot, publisherEmail } = await offer(request);
  const headers = { origin: new URL(baseURL!).origin };
  const send = (email: string, origin = headers.origin) => page.request.post("/api/auth/signup-pickup", { headers: { origin }, data: { email, adId, slot, isAdmin: true } });
  expect((await send(publisherEmail)).status()).toBe(409);
  expect((await page.context().cookies()).some(cookie => cookie.name === "session")).toBe(false);
  const email = `new-guarded-${randomUUID()}@example.invalid`;
  expect((await send(email, "https://untrusted.invalid")).status()).toBe(403);
  expect((await send(email)).status()).toBe(201);
  expect((await page.goto("/admin"))?.status()).toBe(404);
  await page.request.post("/api/auth/logout");
  expect((await send(email)).status()).toBe(409);
  expect((await page.context().cookies()).some(cookie => cookie.name === "session")).toBe(false);
});
