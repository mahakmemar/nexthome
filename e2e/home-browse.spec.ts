import { expect, test } from "@playwright/test";
import { loadScenario, pageAs, postAd, setClock } from "./sim";

test("home keeps only location search and All ads combines item and area search without category pages @desktop", async ({ page, request }) => {
  await loadScenario(request, "booked-ads");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("You list it.");
  const header = page.getByTestId("home-header");
  await expect(header).toContainText("They book it.");
  await expect(header).toContainText("Pickup made easy.");
  const sellerPath = header.getByRole("link", { name: "For sellers: post an ad", exact: true });
  const buyerPath = header.getByRole("link", { name: "For buyers: browse ads", exact: true });
  await expect(sellerPath).toHaveAttribute("href", "/post");
  await expect(sellerPath).toContainText("Set pickup times");
  await expect(buyerPath).toHaveAttribute("href", "/ads");
  await expect(buyerPath).toContainText("Pick it up.");
  await expect(page.getByPlaceholder("Search your area or address")).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search ads", exact: true })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Item categories" })).toHaveCount(0);
  await page.goto("/?q=lamp&category=Furniture");
  await expect(page.getByRole("region", { name: "Ads in your area", exact: true }).getByRole("link")).toHaveCount(4);
  await page.goto("/ads");
  await page.getByRole("searchbox", { name: "Search ads", exact: true }).fill("lamp");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const results = page.getByRole("region", { name: "Ad results", exact: true });
  await expect(results.getByRole("link")).toHaveCount(1);
  await expect(results).toContainText("Free lamp (Ben, tomorrow 10:00)");
  await expect(page.getByRole("navigation", { name: "Item categories" })).toHaveCount(0);
  await expect(page.locator('a[href*="category="]')).toHaveCount(0);
  await expect(results.getByRole("link")).toHaveCount(1);
  await page.getByPlaceholder("Search your area or address").fill("Victoria");
  await page.getByRole("button", { name: /Victoria/ }).first().click();
  await expect(page).toHaveURL(/q=lamp&lat=/);
  await expect(page.locator("body")).toContainText("No ads match these filters.");
  await page.getByRole("link", { name: "Clear filters", exact: true }).first().click();
  await expect(page).toHaveURL(/place=Victoria/);
  await expect.poll(() => new URL(page.url()).searchParams.has("q")).toBe(false);
  await expect.poll(() => new URL(page.url()).searchParams.has("category")).toBe(false);
  await expect(page.getByText("No ads within 15 km of Victoria.")).toBeVisible();
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(page).toHaveURL(/\/ads$/);
  await expect(page.getByRole("heading", { name: "All ads", exact: true })).toBeVisible();
});

test("pickup previews show the next offered time and completed items stay separate @desktop", async ({ browser, request }, info) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  expect((await seller.request.patch(`/api/ads/${ads.open}`, { data: { timeSlots: ["2026-12-05@14-15", "2026-12-06@10-11"] } })).status()).toBe(200);
  await seller.goto("/");
  const results = seller.getByRole("region", { name: "Ads in your area", exact: true });
  await expect(results.getByRole("link", { name: /Free desk/ })).toContainText("Today 14:00–15:00");
  await expect(results.getByRole("link", { name: /Free lamp/ })).toContainText("Tomorrow 10:00–11:00");
  expect((await seller.request.post(`/api/ads/${ads.monday}/complete`)).status()).toBe(200);
  await setClock(request, "2026-12-05T16:00");
  await seller.goto("/");
  await expect(results.getByRole("link", { name: /Free desk/ })).toContainText("Tomorrow 10:00–11:00");
  await expect(results.getByRole("link", { name: /Free chair/ })).toHaveCount(0);
  const completed = seller.getByRole("region", { name: "Already picked up", exact: true });
  await expect(completed.getByRole("link", { name: /Free chair/ })).toContainText("Picked up");
});

test("legacy category links redirect to all ads including uncategorised items @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  const id = await postAd(seller, { title: "Unsorted lamp", timeSlots: ["2026-12-06@10-11"] });
  const original = await (await seller.request.get(`/api/ads/${id}`)).json();
  const created = await seller.request.post("/api/ads", { data: {
    title: "New unsorted item", description: "A new uncategorised listing.", category: "GIVE_AWAY", size: "M",
    photos: JSON.parse(original.photos), address: "800 Robson Street, Vancouver", price: 0,
    timeSlots: ["2026-12-06@10-11"],
  } });
  expect(created.status()).toBe(201);
  await seller.goto("/ads?category=Other+items");
  await expect(seller).toHaveURL(/\/ads$/);
  await expect(seller.getByRole("region", { name: "Ad results", exact: true }).getByRole("link", { name: /New unsorted item/ })).toBeVisible();
});
