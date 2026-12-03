import { expect, test } from "@playwright/test";
import { loadScenario, pageAs, setRules } from "./sim";

test("a buyer at the booking limit can't book another ad until the limit allows it", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "buyer-at-limit");
  const buyer = await pageAs(browser, "buyer");

  await buyer.goto(`/ads/${ads.open}`);
  await expect(buyer.getByText("You've reached the limit of 5 booked ads.")).toBeVisible();
  await expect(buyer.getByRole("button", { name: "PICK UP" })).toBeDisabled();

  await setRules(request, { maxActiveBookings: 6 });
  await buyer.reload();
  await buyer.getByRole("radio", { name: "14:00–15:00" }).click();
  await buyer.getByRole("button", { name: "PICK UP" }).click();
  await expect(buyer.getByText(/You have booked .*14:00–15:00 to pick up this item\./)).toBeVisible();
});

test("the poster sees a flaky buyer's record on their booking", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "flaky-buyer");
  const poster = await pageAs(browser, "poster");
  await poster.goto(`/ads/${ads.booked}`);
  await expect(poster.getByTestId("booking-status")).toHaveText("Fay Flaky has booked this for Today 10:00–11:00.");
  await expect(poster.getByText("4.3 stars · 6 pick-ups · 33% on time · 3 no-shows")).toBeVisible();
});

test("only the poster can rate a pick-up", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const body = { data: { outcome: "ON_TIME", stars: 5 } };
  for (const persona of ["buyer", "buyer2"] as const) {
    const page = await pageAs(browser, persona);
    expect((await page.request.post(`/api/ads/${ads.monday}/rate`, body)).status()).toBe(403);
  }
  expect((await request.post(`/api/ads/${ads.monday}/rate`, body)).status()).toBe(401);
});

test("the poster sees the buyer's badge on a booking, and the buyer sees it on their account", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "flaky-buyer");
  const poster = await pageAs(browser, "poster");
  await poster.goto(`/ads/${ads.booked}`);
  await expect(poster.getByTestId("buyer-badge")).toBeVisible();

  const fay = await pageAs(browser, "flaky");
  await fay.goto("/account");
  await expect(fay.getByTestId("buyer-badge")).toBeVisible();
  // Three no-shows have used up the badge at least once, so Fay is told about it.
  await expect(fay.getByTestId("badge-notice")).toBeVisible();
});
