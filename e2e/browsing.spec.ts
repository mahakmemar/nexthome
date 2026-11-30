import { expect, test } from "@playwright/test";
import { loadScenario, pageAs } from "./sim";

test("Home shows active ads, and a buyer's own bookings @desktop", async ({ page, browser, request }, testInfo) => {
  await loadScenario(request, "booked-ads");
  await page.goto("/");
  await expect(page.getByText("Active ads in your area")).toBeVisible();
  await expect(page.getByText("Free desk (open to book)")).toBeVisible();
  // Nobody is logged in, so the way in is shown right under the name.
  const links = page.getByTestId("home-auth-links");
  await expect(links.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  await expect(links.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/signup");
  // Booked ads are not offered to others.
  await expect(page.getByText("Free bookshelf (dated slot)")).toHaveCount(0);

  const buyer = await pageAs(browser, "buyer", testInfo.project.use.viewport ?? null);
  await buyer.goto("/");
  await expect(buyer.getByText("Hello Bea Buyer")).toBeVisible();
  await expect(buyer.getByTestId("home-auth-links")).toHaveCount(0); // logged in: no login links
  await expect(buyer.getByText("Ads you have booked to pick up")).toBeVisible();
  await expect(buyer.getByRole("link", { name: /Free bookshelf \(dated slot\)/ })).toBeVisible();
  // It is 09:00 and her bookshelf pick-up is 10:00-11:00, so she is also reminded.
  await expect(buyer.getByTestId("home-reminder")).toContainText("Your pick-up of “Free bookshelf (dated slot)” is Today 10:00–11:00.");
});

test("searching a place shows only ads near it", async ({ page, request }) => {
  await loadScenario(request, "booked-ads");
  const search = page.getByPlaceholder("Search your area or address");

  await page.goto("/");
  await search.fill("Victoria");
  await page.getByRole("button", { name: /Victoria/ }).first().click();
  await expect(page.getByText("No active ads within 15 km of Victoria.")).toBeVisible();

  await search.fill("Kitsilano");
  await page.getByRole("button", { name: /Kitsilano/ }).first().click();
  await expect(page.getByText("Active ads near Kitsilano")).toBeVisible();
  await expect(page.getByText("Free desk (open to book)")).toBeVisible();
});

test("the Ads page lists only active ads, and an ad page shows its details", async ({ page, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  await page.goto("/ads");
  await expect(page.getByRole("heading", { name: "All active ads" })).toBeVisible();
  await expect(page.getByText("Free desk (open to book)")).toBeVisible();
  await expect(page.getByText("Free lamp (Ben, tomorrow 10:00)")).toHaveCount(0);

  await page.goto(`/ads/${ads.open}`);
  await expect(page.getByRole("heading", { name: "Free desk (open to book)" })).toBeVisible();
  await expect(page.getByText("Free", { exact: true })).toBeVisible();
  await expect(page.getByText("800 Robson St, Vancouver, BC")).toBeVisible();
  await expect(page.getByText("GIVE AWAY · FURNITURE", { exact: false }).or(page.getByText(/Give away · Furniture/i))).toBeVisible();
  await expect(page.getByRole("img").first()).toBeVisible();
});
