import { expect, test } from "@playwright/test";
import { loadScenario, pageAs } from "./sim";

test("only a seller's available posted ads have Marketplace sharing links @desktop", async ({ browser, request }) => {
  await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.goto("/my-ads");
  const sharing = seller.getByTestId("marketplace-share");
  await expect(sharing).toHaveCount(1);
  const link = sharing.getByRole("link", { name: /Share to Facebook Marketplace/ });
  await expect(link).toHaveAttribute("href", "https://www.facebook.com/marketplace/create/item");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  const card = seller.locator("div", { has: sharing }).filter({ has: seller.getByRole("link", { name: /Free desk \(open to book\)/ }) }).last();
  await expect(card).toBeVisible();
  const buyer = await pageAs(browser, "buyer");
  await buyer.goto("/my-ads");
  await expect(buyer.getByTestId("marketplace-share")).toHaveCount(0);
});

test("copied Marketplace details include the ad and booking link", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await seller.goto("/my-ads");
  const sharing = seller.getByTestId("marketplace-share");
  await sharing.getByRole("button", { name: "Copy ad details", exact: true }).click();
  await expect(sharing.getByRole("status")).toHaveText("Ad details copied. Paste them into your Marketplace listing.");
  const text = await seller.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("Free desk (open to book)");
  expect(text).toContain("Free");
  expect(text).toContain(`http://localhost:3000/ads/${ads.open}`);
  expect(text).not.toContain("poster@sim.test");
  expect(text).not.toContain("800 Robson");
});

test("a blocked clipboard leaves listing details available to copy manually", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { throw new Error("Clipboard unavailable"); } } }));
  await seller.goto("/my-ads");
  const sharing = seller.getByTestId("marketplace-share");
  await sharing.getByRole("button", { name: "Copy ad details", exact: true }).click();
  const details = sharing.getByLabel("Ad details to copy", { exact: true });
  await expect(details).toBeVisible();
  await expect(details).toHaveAttribute("readonly", "");
  await expect(details).toContainText(`http://localhost:3000/ads/${ads.open}`);
});
