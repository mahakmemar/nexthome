import { openAdminTables } from "./admin-helpers";
import { expect, test, type Page } from "@playwright/test";
import { choosePickupTime, loadScenario, newPage, pageAs, setClock, signUp } from "./sim";

function metric(page: Page, label: string) {
  return page.locator("#pickup-funnel dl > div").filter({ has: page.getByText(label, { exact: true }) }).locator("dd");
}
async function openPickup(page: Page, id: string) {
  const viewed = page.waitForResponse(r => r.url().endsWith(`/api/ads/${id}/view`));
  await page.goto(`/ads/${id}`);
  expect((await viewed).headers()["x-swap-pickup-journey"]).toBeTruthy();
  await choosePickupTime(page, "14:00–15:00");
  await page.getByRole("button", { name: "PICK UP", exact: true }).click();
  await page.getByRole("link", { name: "Log in or sign up", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect.poll(() => page.getByRole("link", { name: "Continue with Google" }).getAttribute("href")).toContain("pickupJourney=");
}

test("pickup journeys show exits, social selection and email signup bookings without collecting typed email @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "admin-dashboard");
  const guest = await newPage(browser);
  await openPickup(guest, ads.open);
  await guest.getByLabel("Email", { exact: true }).fill("never-submitted@example.test");
  const left = guest.waitForResponse(r => r.url().endsWith("/api/pickup-funnel"));
  await guest.getByRole("link", { name: "Home", exact: true }).click();
  expect((await left).status()).toBe(204);
  const admin = await pageAs(browser, "poster");
  await admin.goto("/admin");
  await openAdminTables(admin);
  await expect(metric(admin, "Ad visits")).toHaveText("1");
  await expect(metric(admin, "Clicked Pick up")).toHaveText("1");
  await expect(metric(admin, "Opened sign-in")).toHaveText("1");
  await expect(metric(admin, "Submitted email")).toHaveText("0");
  await expect(metric(admin, "Left before email")).toHaveText("1");
  expect(await admin.content()).not.toContain("never-submitted@example.test");

  const social = await newPage(browser);
  await openPickup(social, ads.open);
  const href = await social.getByRole("link", { name: "Continue with Google" }).getAttribute("href");
  // Exercise our start route without following a redirect to an external provider.
  expect((await social.request.get(href!, { maxRedirects: 0 })).status()).toBe(307);
  await admin.reload();
  await openAdminTables(admin);
  await expect(metric(admin, "Started Google/Facebook")).toHaveText("1");
  await expect(metric(admin, "Submitted email")).toHaveText("0");
  await expect(metric(admin, "Left before email")).toHaveText("1");

  const buyer = await newPage(browser);
  await openPickup(buyer, ads.open);
  await signUp(buyer, "funnel-verified@example.test");
  await expect(buyer).toHaveURL(new RegExp(`/ads/${ads.open}\\?slot=`));
  await expect(buyer.getByRole("radio", { name: "14:00–15:00" })).toBeChecked();
  await buyer.getByRole("button", { name: "PICK UP", exact: true }).click();
  await expect(buyer.getByText("You have booked", { exact: false })).toBeVisible();
  await admin.reload();
  await openAdminTables(admin);
  await expect(metric(admin, "Ad visits")).toHaveText("3");
  await expect(metric(admin, "Submitted email")).toHaveText("1");
  await expect(metric(admin, "Signed in from pickup")).toHaveText("1");
  await expect(metric(admin, "Booked a pickup")).toHaveText("1");
  const journeys = admin.getByRole("table", { name: "Individual pickup journeys" });
  const row = journeys.getByRole("row").filter({ hasText: "funnel-verified@example.test" });
  await expect(row.getByText("Booked a pickup", { exact: true })).toBeVisible();
  await expect(row.getByText("Via email signup", { exact: true })).toBeVisible();
  await expect(journeys.locator("tbody tr")).toHaveCount(3);
  expect((await buyer.goto("/admin"))?.status()).toBe(404);
  expect(await buyer.content()).not.toContain("funnel-verified@example.test");
});

test("public events cannot spoof identities or successful bookings and seller visits are excluded @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "admin-dashboard");
  const guest = await newPage(browser);
  const response = guest.waitForResponse(r => r.url().endsWith(`/api/ads/${ads.open}/view`));
  await guest.goto(`/ads/${ads.open}`);
  const token = (await response).headers()["x-swap-pickup-journey"];
  const send = (stage: string, origin = "http://localhost:3000") => guest.request.post("/api/pickup-funnel", { headers: { origin }, data: { token, stage, userId: "forged" } });
  expect((await send("signed_in")).status()).toBe(400);
  expect((await send("booked")).status()).toBe(400);
  expect((await send("pickup_clicked", "https://untrusted.invalid")).status()).toBe(403);
  const other = await newPage(browser);
  expect((await other.request.post("/api/pickup-funnel", { headers: { origin: "http://localhost:3000" }, data: { token, stage: "pickup_clicked" } })).status()).toBe(400);
  expect((await send("pickup_clicked")).status()).toBe(204);
  const admin = await pageAs(browser, "poster");
  const ownerView = admin.waitForResponse(r => r.url().endsWith(`/api/ads/${ads.open}/view`));
  await admin.goto(`/ads/${ads.open}`);
  await openAdminTables(admin);
  expect((await ownerView).headers()["x-swap-pickup-journey"]).toBeUndefined();
  await admin.goto("/admin");
  await openAdminTables(admin);
  await expect(metric(admin, "Ad visits")).toHaveText("1");
  await expect(metric(admin, "Clicked Pick up")).toHaveText("1");
  await expect(metric(admin, "Signed in from pickup")).toHaveText("0");
  await expect(metric(admin, "Booked a pickup")).toHaveText("0");
  await expect(admin.getByRole("table", { name: "Individual pickup journeys" }).getByText("Anonymous", { exact: true })).toBeVisible();
  await admin.getByRole("navigation", { name: "Pickup funnel date range" }).getByRole("link", { name: "7 days", exact: true }).click();
  await openAdminTables(admin);
  await expect(admin).toHaveURL(/funnelDays=7/);
  await openAdminTables(admin);
  await admin.getByRole("navigation", { name: "Google Analytics date range" }).getByRole("link", { name: "90 days", exact: true }).click();
  await openAdminTables(admin);
  await expect(admin).toHaveURL(/funnelDays=7/);
  await openAdminTables(admin);
  await expect(metric(admin, "Ad visits")).toHaveText("1");
});

test("inactive sign-in journeys count as leaving before email after thirty minutes @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "admin-dashboard");
  const guest = await newPage(browser);
  await openPickup(guest, ads.open);
  const admin = await pageAs(browser, "poster");
  await admin.goto("/admin");
  await openAdminTables(admin);
  await expect(metric(admin, "Opened sign-in")).toHaveText("1");
  await expect(metric(admin, "Left before email")).toHaveText("0");
  await setClock(request, "2026-12-05T09:31", false);
  await admin.reload();
  await openAdminTables(admin);
  await expect(metric(admin, "Left before email")).toHaveText("1");
  await expect(metric(admin, "Submitted email")).toHaveText("0");
});
