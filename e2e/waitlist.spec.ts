import { expect, test, type Page } from "@playwright/test";
import { loadScenario, pageAs, setClock, SIM_PASSWORD, continueWithEmail } from "./sim";

const origin = { origin: "http://localhost:3000" };
async function join(page: Page, id: string) {
  const result = await page.request.post(`/api/ads/${id}/waitlist`, { headers: origin });
  expect(result.status()).toBe(200);
}
async function alerts(page: Page) { return (await page.request.get("/api/availability-alerts")).json(); }

test("a guest is prompted to sign in before joining the waitlist @desktop", async ({ page, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  await page.goto(`/ads/${ads.dated}`);
  await page.getByRole("button", { name: "Notify me if available", exact: true }).click();
  const prompt = page.getByRole("alert").filter({ hasText: "Log in or sign up to receive availability alerts" });
  await expect(prompt).toBeVisible();
  await prompt.getByRole("link", { name: "Log in or sign up", exact: true }).click();
  await continueWithEmail(page, "buyer2@sim.test");
  await page.getByLabel("Password", { exact: true }).fill(SIM_PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/ads/${ads.dated}$`));
  await page.getByRole("button", { name: "Notify me if available", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop availability alerts", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Stop availability alerts", exact: true })).toBeVisible();
});

test("cancellation alerts waiters and the alert opens a bookable ad @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const waiter = await pageAs(browser, "buyer2");
  const buyer = await pageAs(browser, "buyer");
  await waiter.goto(`/ads/${ads.dated}`);
  await waiter.getByRole("button", { name: "Notify me if available", exact: true }).click();
  await expect(waiter.getByRole("button", { name: "Stop availability alerts", exact: true })).toBeVisible();
  expect((await buyer.request.post(`/api/ads/${ads.dated}/cancel`)).status()).toBe(200);
  await waiter.goto("/my-ads");
  const notices = waiter.getByRole("region", { name: "Availability alerts", exact: true });
  await expect(notices).toContainText("Available again: Free bookshelf (dated slot)");
  expect(await alerts(buyer)).toEqual([]);
  await notices.getByRole("link", { name: "View ad and book", exact: true }).click();
  await waiter.getByRole("radio", { name: "14:00–15:00", exact: true }).click();
  await waiter.getByRole("button", { name: "PICK UP", exact: true }).click();
  await expect(waiter.getByText("You have booked Today 14:00–15:00 to pick up this item.")).toBeVisible();
  expect(await alerts(waiter)).toEqual([]);
});

test("automatic booking expiry generates one alert and repeated jobs do not duplicate it @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const waiter = await pageAs(browser, "buyer2");
  await join(waiter, ads.dated);
  await setClock(request, "2026-12-05T11:01");
  expect(await alerts(waiter)).toEqual([{ adId: ads.dated, title: "Free bookshelf (dated slot)" }]);
  await setClock(request, "2026-12-05T11:02");
  expect(await alerts(waiter)).toHaveLength(1);
  await waiter.goto("/");
  const notices = waiter.getByRole("region", { name: "Availability alerts", exact: true });
  await expect(notices).toBeVisible();
  await notices.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(notices).toHaveCount(0);
  await waiter.reload();
  expect(await alerts(waiter)).toEqual([]);
});

test("leaving, permissions and idempotent joins keep waitlists private", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const waiter = await pageAs(browser, "buyer2");
  const seller = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  expect((await request.post(`/api/ads/${ads.dated}/waitlist`, { headers: origin })).status()).toBe(401);
  expect((await request.get("/api/availability-alerts")).status()).toBe(401);
  expect((await seller.request.post(`/api/ads/${ads.dated}/waitlist`, { headers: origin })).status()).toBe(403);
  expect((await buyer.request.post(`/api/ads/${ads.dated}/waitlist`, { headers: origin })).status()).toBe(409);
  expect((await waiter.request.post(`/api/ads/${ads.open}/waitlist`, { headers: origin })).status()).toBe(409);
  expect((await waiter.request.post(`/api/ads/${ads.dated}/waitlist`, { headers: { origin: "https://untrusted.invalid" } })).status()).toBe(403);
  await join(waiter, ads.dated); await join(waiter, ads.dated);
  await waiter.goto(`/ads/${ads.dated}`);
  await waiter.getByRole("button", { name: "Stop availability alerts", exact: true }).click();
  await expect(waiter.getByRole("button", { name: "Notify me if available", exact: true })).toBeVisible();
  expect((await buyer.request.post(`/api/ads/${ads.dated}/cancel`)).status()).toBe(200);
  expect(await alerts(waiter)).toEqual([]);
});

test("unbookable releases wait until the seller adds times before sending availability alerts", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const waiter = await pageAs(browser, "buyer2");
  const seller = await pageAs(browser, "poster");
  await join(waiter, ads.dated);
  await setClock(request, "2026-12-09T09:00");
  expect(await alerts(waiter)).toEqual([]);
  const ad = await (await seller.request.get(`/api/ads/${ads.dated}`)).json();
  expect((await seller.request.patch(`/api/ads/${ads.dated}`, { data: { timeSlots: ["2026-12-09@14-15"], expectedVersion: ad.contentVersion } })).status()).toBe(200);
  expect(await alerts(waiter)).toHaveLength(1);
  await seller.request.patch(`/api/ads/${ads.dated}`, { data: { action: "pause", expectedVersion: ad.contentVersion + 1 } });
  expect(await alerts(waiter)).toEqual([]);
});

test("a competing booking hides an old alert and the user can ask to be notified again", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const waiter = await pageAs(browser, "buyer2");
  const buyer = await pageAs(browser, "buyer");
  const competitor = await pageAs(browser, "flaky");
  await join(waiter, ads.dated);
  await buyer.request.post(`/api/ads/${ads.dated}/cancel`);
  expect(await alerts(waiter)).toHaveLength(1);
  expect((await competitor.request.post(`/api/ads/${ads.dated}/pick-up`, { data: { slot: "2026-12-05@14-15", expectedVersion: 0 } })).status()).toBe(200);
  expect(await alerts(waiter)).toEqual([]);
  await join(waiter, ads.dated);
  await competitor.request.post(`/api/ads/${ads.dated}/cancel`);
  expect(await alerts(waiter)).toHaveLength(1);
});

test("joining while a booking is cancelled either subscribes before release or reports availability", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const waiter = await pageAs(browser, "buyer2");
  const buyer = await pageAs(browser, "buyer");
  const [joined, cancelled] = await Promise.all([
    waiter.request.post(`/api/ads/${ads.dated}/waitlist`, { headers: origin }), buyer.request.post(`/api/ads/${ads.dated}/cancel`),
  ]);
  expect(cancelled.status()).toBe(200);
  expect([200, 409]).toContain(joined.status());
  expect(await alerts(waiter)).toHaveLength(joined.status() === 200 ? 1 : 0);
});

test("completed pickups do not send availability alerts", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const waiter = await pageAs(browser, "buyer2");
  const seller = await pageAs(browser, "poster");
  await join(waiter, ads.dated);
  expect((await seller.request.post(`/api/ads/${ads.dated}/complete`)).status()).toBe(200);
  await setClock(request, "2026-12-05T11:01");
  expect(await alerts(waiter)).toEqual([]);
});
