import { expect, test } from "@playwright/test";
import { loadScenario, pageAs, setClock } from "./sim";

test("visitors see the first available day expanded while the seller keeps folded days @desktop", async ({ page, browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  await page.goto(`/ads/${ads.open}`);
  const days = page.locator("details[data-pickup-day]");
  await expect(days.first().locator("summary")).toHaveText("Today");
  await expect(days.first()).toHaveAttribute("open", "");
  await expect(days.nth(1)).not.toHaveAttribute("open");
  await expect(page.getByRole("radio", { name: "14:00–15:00", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "PICK UP", exact: true })).toBeDisabled();

  const seller = await pageAs(browser, "poster");
  await seller.goto(`/ads/${ads.open}`);
  await expect(seller.locator("details[data-pickup-day][open]")).toHaveCount(0);

  await setClock(request, "2026-12-05T15:01", false);
  await page.reload();
  await expect(days.first().locator("summary")).toHaveText("Tomorrow");
  await expect(days.first()).toHaveAttribute("open", "");
  await expect(page.getByRole("radio", { name: "10:00–11:00", exact: true })).toBeVisible();
});
