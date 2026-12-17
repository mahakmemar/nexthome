import { expect, test } from "@playwright/test";
import { choosePickupTime, loadScenario, newPage, pageAs, setClock } from "./sim";

test("sellers edit times on their ad and cannot book their own item @desktop", async ({ browser, request }, testInfo) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster", testInfo.project.use.viewport ?? null);
  await seller.goto(`/ads/${ads.open}`);
  await expect(seller.getByRole("heading", { name: "Pick-up times", exact: true })).toBeVisible();
  await expect(seller.getByRole("button", { name: "PICK UP", exact: true })).toHaveCount(0);
  await expect(seller.getByRole("radio")).toHaveCount(0);

  const day = seller.locator("details[data-pickup-day]").first();
  await expect(day.locator("summary")).toHaveText("Today");
  await expect(day).not.toHaveAttribute("open", "");
  await expect(day.getByText("14:00–15:00", { exact: true })).toBeHidden();
  await day.locator("summary").click();
  await expect(day.getByText("14:00–15:00", { exact: true })).toBeVisible();
  await day.locator("summary").press("Enter");
  await expect(day.getByText("14:00–15:00", { exact: true })).toBeHidden();

  const selfBooking = await seller.request.post(`/api/ads/${ads.open}/pick-up`, { data: { slot: "2026-12-05@14-15" } });
  expect(selfBooking.status()).toBe(403);
  expect((await selfBooking.json()).code).toBe("OWN_AD");

  await seller.getByRole("button", { name: "Edit times", exact: true }).click();
  expect(await seller.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await seller.getByRole("button", { name: "Remove Today 14:00–15:00", exact: true }).click();
  await seller.getByRole("button", { name: "15:00–16:00", exact: true }).click();
  await seller.getByRole("button", { name: "Save times", exact: true }).click();
  await expect(seller.getByRole("status").filter({ hasText: "Pick-up times saved." })).toBeVisible();
  await expect(seller).toHaveURL(`/ads/${ads.open}`);

  const buyer = await pageAs(browser, "buyer");
  await buyer.goto(`/ads/${ads.open}`);
  await expect(buyer.getByRole("button", { name: "Edit times", exact: true })).toHaveCount(0);
  await expect(buyer.getByRole("radio", { name: "14:00–15:00", exact: true })).toHaveCount(0);
  await choosePickupTime(buyer, "15:00–16:00");
  await buyer.getByRole("button", { name: "PICK UP", exact: true }).click();
  await expect(buyer.getByText("You have booked Today 15:00–16:00 to pick up this item.")).toBeVisible();
  await seller.reload();
  await expect(seller.getByTestId("booking-status")).toContainText("Today 15:00–16:00");
  await expect(seller.getByTestId("seller-booked-time")).toContainText("Today 15:00–16:00");
  await expect(seller.getByTestId("seller-booked-slot")).toContainText("15:00–16:00");
  await expect(seller.getByRole("button", { name: "Save times", exact: true })).toHaveCount(0);
  await expect(seller.getByRole("button", { name: "Edit times", exact: true })).toHaveCount(0);
});

test("cancelling time edits leaves the offered times unchanged; expired times can be replaced", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  const original = (await (await seller.request.get(`/api/ads/${ads.open}`)).json()).timeSlots;
  await seller.goto(`/ads/${ads.open}`);
  await seller.getByRole("button", { name: "Edit times", exact: true }).click();
  await seller.getByRole("button", { name: "15:00–16:00", exact: true }).click();
  await seller.getByRole("button", { name: "Cancel", exact: true }).click();
  expect((await (await seller.request.get(`/api/ads/${ads.open}`)).json()).timeSlots).toBe(original);

  await setClock(request, "2026-12-09T09:00");
  await seller.reload();
  await expect(seller.getByText("Your pick-up times have passed. Add new times so someone can book this item.")).toBeVisible();
  await seller.getByRole("button", { name: "Edit times", exact: true }).click();
  await expect(seller.getByRole("button", { name: "Save times", exact: true })).toBeDisabled();
  await seller.getByRole("button", { name: "14:00–15:00", exact: true }).click();
  await seller.getByRole("button", { name: "Save times", exact: true }).click();
  await expect(seller.getByRole("status").filter({ hasText: "Pick-up times saved." })).toBeVisible();
  expect(JSON.parse((await (await seller.request.get(`/api/ads/${ads.open}`)).json()).timeSlots)).toEqual(["2026-12-09@14-15"]);
});

test("time edits require the seller, valid slots and an unbooked item", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const visitor = await newPage(browser);
  const buyer = await pageAs(browser, "buyer");
  const seller = await pageAs(browser, "poster");
  const path = `/api/ads/${ads.open}`;
  const data = { timeSlots: ["2026-12-06@11-12"] };
  expect((await visitor.request.patch(path, { data })).status()).toBe(401);
  expect((await buyer.request.patch(path, { data })).status()).toBe(403);
  expect((await seller.request.patch("/api/ads/missing-item", { data })).status()).toBe(404);
  const tooManySlots = Array.from({ length: 31 }, (_, i) => {
    const hour = 7 + i % 15;
    return `2026-12-0${6 + Math.floor(i / 15)}@${String(hour).padStart(2, "0")}-${String(hour + 1).padStart(2, "0")}`;
  });
  for (const timeSlots of [[], ["asap"], ["2026-12-04@14-15"], ["2026-12-20@14-15"], tooManySlots]) {
    expect((await seller.request.patch(path, { data: { timeSlots } })).status()).toBe(400);
  }
  const before = (await (await seller.request.get(path)).json()).timeSlots;
  expect((await buyer.request.post(`${path}/pick-up`, { data: { slot: "2026-12-05@14-15" } })).status()).toBe(200);
  expect((await seller.request.patch(path, { data })).status()).toBe(409);
  expect((await (await seller.request.get(path)).json()).timeSlots).toBe(before);
});

test("editing times while a buyer books cannot leave a booking for a removed time", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  const path = `/api/ads/${ads.open}`;
  const replacement = ["2026-12-06@11-12"];
  const [edit, booking] = await Promise.all([
    seller.request.patch(path, { data: { timeSlots: replacement } }),
    buyer.request.post(`${path}/pick-up`, { data: { slot: "2026-12-05@14-15" } }),
  ]);
  const ad = await (await seller.request.get(path)).json();
  if (edit.ok()) {
    expect([400, 409]).toContain(booking.status());
    expect(ad.status).toBe("ACTIVE");
    expect(JSON.parse(ad.timeSlots)).toEqual(replacement);
  } else {
    expect(edit.status()).toBe(409);
    expect(booking.status()).toBe(200);
    expect(ad.status).toBe("CLAIMED");
    expect(JSON.parse(ad.timeSlots)).toContain(ad.claimedSlot);
  }
});


test("booked sellers see the selected time and offered schedule read-only, including when the buyer is on the way @desktop", async ({ browser, request }, info) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  const buyer = await pageAs(browser, "buyer2");
  const path = `/api/ads/${ads.tomorrow}`;
  const original = await (await seller.request.get(path)).json();
  await seller.goto(`/ads/${ads.tomorrow}`);
  const times = seller.getByRole("region", { name: "Pick-up times", exact: true });
  await expect(times.getByTestId("seller-booked-time")).toContainText("Tomorrow 10:00–11:00");
  await expect(times.getByTestId("seller-booked-slot")).toContainText("Booked time");
  await expect(times.getByTestId("seller-booked-slot")).toBeVisible();
  await expect(times.getByRole("button", { name: "Edit times", exact: true })).toHaveCount(0);
  await expect(times.getByRole("button", { name: "Save times", exact: true })).toHaveCount(0);
  await expect(times.getByRole("radio")).toHaveCount(0);
  expect((await seller.request.patch(path, { data: { timeSlots: ["2026-12-07@14-15"], expectedVersion: original.contentVersion } })).status()).toBe(409);
  await setClock(request, "2026-12-06T09:45", false);
  expect((await buyer.request.post(`${path}/on-the-way`)).status()).toBe(200);
  await seller.reload();
  await expect(seller.getByTestId("booking-status")).toContainText("on the way");
  await expect(times.getByTestId("seller-booked-time")).toContainText("Today 10:00–11:00");
  const unchanged = await (await seller.request.get(path)).json();
  expect(unchanged.claimedSlot).toBe(original.claimedSlot);
  expect(unchanged.timeSlots).toBe(original.timeSlots);
  expect(await seller.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await buyer.request.post(`${path}/cancel`)).status()).toBe(200);
  await seller.reload();
  await expect(seller.getByTestId("seller-booked-time")).toHaveCount(0);
  await expect(times.getByRole("button", { name: "Edit times", exact: true })).toBeVisible();
});
