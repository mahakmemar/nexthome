import { expect, test } from "@playwright/test";
import { choosePickupTime, showPickupTime, loadScenario, newPage, pageAs, setClock } from "./sim";

// Scenario "booked-ads": the open desk offers Today 14:00-15:00 and Tomorrow 10:00-11:00.

test("a buyer picks a time and books; the poster sees who is coming @desktop", async ({ browser, request }, testInfo) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const viewport = testInfo.project.use.viewport ?? null;
  const buyer = await pageAs(browser, "buyer", viewport);
  await buyer.goto(`/ads/${ads.open}`);
  await expect(buyer.getByRole("button", { name: "PICK UP" })).toBeDisabled();
  await expect(buyer.getByText("Select a time slot to enable PICK UP.")).toBeVisible();
  const day = buyer.locator("details[data-pickup-day]").first();
  await expect(day.locator("summary")).toHaveText("Today");
  await expect(buyer.locator("details[data-pickup-day][open]")).toHaveCount(0);
  await expect(buyer.getByRole("radio", { name: "14:00–15:00", includeHidden: true })).toBeHidden();
  await choosePickupTime(buyer, "14:00–15:00");
  await expect(day).toHaveAttribute("open", "");
  await buyer.getByRole("button", { name: "PICK UP" }).click();
  await expect(buyer.getByText("You have booked Today 14:00–15:00 to pick up this item.")).toBeVisible();

  const poster = await pageAs(browser, "poster", viewport);
  await poster.goto(`/ads/${ads.open}`);
  await expect(poster.getByTestId("booking-status")).toHaveText("Bea Buyer has booked this for Today 14:00–15:00.");
});

test("picking up while logged out asks you to log in or sign up", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const visitor = await newPage(browser);
  await visitor.goto(`/ads/${ads.open}`);
  await choosePickupTime(visitor, "14:00–15:00");
  await visitor.getByRole("button", { name: "PICK UP" }).click();
  const prompt = visitor.getByRole("alert").filter({ hasText: "Log in or sign up to pick this up" });
  await expect(prompt.getByRole("link", { name: "Log in or sign up" })).toBeVisible();
});

test("times that have passed can't be booked", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const buyer = await pageAs(browser, "buyer");

  await setClock(request, "2026-12-05T15:00"); // today's 14:00-15:00 is over
  await buyer.goto(`/ads/${ads.open}`);
  await expect(buyer.getByRole("radio", { name: "14:00–15:00", includeHidden: true })).toHaveCount(0);
  await showPickupTime(buyer, "10:00–11:00");
  await expect(buyer.getByRole("radio", { name: "10:00–11:00" })).toBeVisible();

  await setClock(request, "2026-12-07T17:00"); // every offered time is over (the last is Mon 16:00-17:00)
  await buyer.reload();
  await expect(buyer.getByText("The time slots for this ad have passed.")).toBeVisible();
  await expect(buyer.getByRole("button", { name: "PICK UP" })).toBeDisabled();
});

test("two buyers booking the same ad at once: exactly one gets it", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const url = `/ads/${ads.open}?slot=${encodeURIComponent("2026-12-05@14-15")}`;
  const bea = await pageAs(browser, "buyer");
  const ben = await pageAs(browser, "buyer2");
  await Promise.all([bea.goto(url), ben.goto(url)]);

  const responses = [bea, ben].map(page => page.waitForResponse(response => response.url().endsWith(`/api/ads/${ads.open}/pick-up`) && response.request().method() === "POST"));
  await Promise.all([
    bea.getByRole("button", { name: "PICK UP" }).click(),
    ben.getByRole("button", { name: "PICK UP" }).click(),
  ]);
  expect((await Promise.all(responses)).map(response => response.status()).sort()).toEqual([200, 409]);
  await Promise.all([bea.reload(), ben.reload()]);

  const won = await Promise.all([bea, ben].map((p) => p.getByText("You have booked Today 14:00–15:00").count()));
  expect(won.reduce((a, b) => a + b, 0)).toBe(1);
  const loser = won[0] ? ben : bea;
  await expect(loser.getByTestId("booking-status")).toContainText("has booked this for Today 14:00–15:00");
});

test("cancelling a booking asks first, then puts the ad back up", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const buyer = await pageAs(browser, "buyer");
  await buyer.goto(`/ads/${ads.open}`);
  await choosePickupTime(buyer, "14:00–15:00");
  await buyer.getByRole("button", { name: "PICK UP" }).click();

  await buyer.getByRole("button", { name: "Cancel my spot" }).click();
  await buyer.getByRole("button", { name: "Keep my spot" }).click();
  await expect(buyer.getByText("You have booked Today 14:00–15:00")).toBeVisible();

  await buyer.getByRole("button", { name: "Cancel my spot" }).click();
  await buyer.getByRole("button", { name: "Yes, cancel" }).click();
  await showPickupTime(buyer, "14:00–15:00");
  await expect(buyer.getByRole("radio", { name: "14:00–15:00" })).toBeVisible();
  await expect(buyer.getByRole("button", { name: "PICK UP" })).toBeVisible();
});

test("a buyer holds one time per item: the other times are unavailable until they cancel", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const buyer = await pageAs(browser, "buyer");
  await buyer.goto(`/ads/${ads.open}`);
  await expect(buyer.getByRole("radio", { includeHidden: true })).toHaveCount(3);
  await choosePickupTime(buyer, "14:00–15:00");
  await buyer.getByRole("button", { name: "PICK UP" }).click();

  // The booked time is theirs, and the other two are shown as unavailable, not pickable.
  await expect(buyer.getByTestId("my-slot")).toContainText("14:00–15:00");
  await expect(buyer.getByTestId("unavailable-slot")).toHaveCount(2);
  await expect(buyer.getByRole("radio")).toHaveCount(0);
  await expect(buyer.getByText("You can book one time per item. Cancel your spot to pick a different time.")).toBeVisible();

  // Asking for another time on the same item is refused, with the reason.
  const again = await buyer.request.post(`/api/ads/${ads.open}/pick-up`, { data: { slot: "2026-12-06@10-11" } });
  expect(again.status()).toBe(409);
  expect((await again.json()).code).toBe("ALREADY_BOOKED_BY_YOU");

  // Cancelling gives the other times back.
  await buyer.getByRole("button", { name: "Cancel my spot" }).click();
  await buyer.getByRole("button", { name: "Yes, cancel" }).click();
  await expect(buyer.getByRole("radio", { includeHidden: true })).toHaveCount(3);
  await expect(buyer.getByTestId("unavailable-slot")).toHaveCount(0);
});
