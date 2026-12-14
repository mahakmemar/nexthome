import { expect, test, type Page } from "@playwright/test";
import { loadScenario, newPage, pageAs, postAd, setClock } from "./sim";

function calendar(page: Page) { return page.getByRole("region", { name: "Seller pickup calendar", exact: true }); }
async function openCalendarDays(page: Page) {
  await calendar(page).waitFor();
  for (const day of await calendar(page).locator("details[data-pickup-day]").all()) {
    if (await day.getAttribute("open") === null) await day.locator("summary").click();
  }
}

test("seller calendar groups bookings and offered times and opens the editor with existing times @desktop", async ({ browser, request }, info) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  expect((await seller.request.patch(`/api/ads/${ads.open}`, { data: { timeSlots: ["2026-12-06@14-15", "2026-12-05@12-13", "2026-12-05@14-15"] } })).status()).toBe(200);
  await seller.goto("/account");
  const schedule = calendar(seller);
  await expect(schedule).toContainText("Vancouver time");
  await expect(schedule.getByRole("heading", { level: 3 })).toHaveText(["Today", "Tomorrow", "Mon 7 Dec"]);
  await expect(schedule.locator("details[data-pickup-day][open]")).toHaveCount(0);
  const today = schedule.locator("details[data-pickup-day]").first();
  await expect(today.locator("ul")).toBeHidden();
  await today.locator("summary").press("Enter");
  await expect(today.locator("ul")).toBeVisible();
  await today.locator("summary").press("Enter");
  await expect(today.locator("ul")).toBeHidden();
  await openCalendarDays(seller);
  const booked = schedule.getByRole("listitem", { includeHidden: true }).filter({ hasText: "Free bookshelf (dated slot)" });
  await expect(booked).toHaveCount(1);
  await expect(booked).toContainText("10:00–11:00");
  await expect(booked).toContainText("Booked by Bea Buyer");
  await expect(booked.getByRole("link", { name: /^Edit ad/ })).toHaveCount(0);
  const open = schedule.getByRole("listitem", { includeHidden: true }).filter({ hasText: "Free desk (open to book)" });
  await expect(open).toHaveCount(3);
  await expect(open.nth(0)).toContainText("12:00–13:00");
  await expect(open.nth(1)).toContainText("14:00–15:00");
  await open.first().getByRole("link", { name: /^Edit ad/ }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${ads.open}/edit\\?from=calendar$`));
  const selected = seller.getByRole("group", { name: "Selected pick-up times", exact: true });
  await expect(selected.getByRole("button")).toHaveCount(3);
  await selected.getByRole("button", { name: "Remove Today 12:00–13:00", exact: true }).click();
  await seller.getByRole("button", { name: "15:00–16:00", exact: true }).click();
  await seller.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(seller).toHaveURL(/\/account#pickup-calendar$/);
  await openCalendarDays(seller);
  await expect(open).toHaveCount(3);
  await expect(open.filter({ hasText: "12:00–13:00" })).toHaveCount(0);
  await expect(open.filter({ hasText: "15:00–16:00" })).toHaveCount(1);
  await open.first().getByRole("link", { name: /^Edit ad/ }).click();
  await seller.getByLabel("Title", { exact: true }).fill("Unsaved calendar change");
  await seller.getByRole("link", { name: "Cancel", exact: true }).click();
  await expect(seller).toHaveURL(/\/account#pickup-calendar$/);
  await openCalendarDays(seller);
  await expect(calendar(seller)).not.toContainText("Unsaved calendar change");
  await booked.getByRole("link", { name: /^View booking/ }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${ads.dated}$`));
});

test("the account calendar is private to the seller and does not include their buyer bookings @desktop", async ({ browser, request }, info) => {
  const { users } = await loadScenario(request, "booked-ads");
  const buyer = await pageAs(browser, "buyer", info.project.use.viewport);
  await buyer.goto("/account");
  await expect(calendar(buyer)).toContainText("You have no upcoming bookings or available pickup times.");
  await expect(calendar(buyer)).not.toContainText("Free bookshelf");
  await postAd(buyer, { title: "Buyer's own calendar lamp", timeSlots: ["2026-12-06@10-11"] });
  await buyer.goto(`/account?userId=${users.poster}`);
  await expect(calendar(buyer)).toContainText("Buyer's own calendar lamp");
  await expect(calendar(buyer)).not.toContainText("Free desk (open to book)");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  await seller.goto("/account");
  await expect(calendar(seller)).not.toContainText("Buyer's own calendar lamp");
  const guest = await newPage(browser, info.project.use.viewport);
  await guest.goto("/account");
  await expect(calendar(guest)).toHaveCount(0);
  expect(await guest.content()).not.toContain("Free bookshelf (dated slot)");
});

test("booking, cancellation and completion update the seller calendar", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  const book = () => buyer.request.post(`/api/ads/${ads.open}/pick-up`, { data: { slot: "2026-12-05@14-15", expectedVersion: 0 } });
  expect((await book()).status()).toBe(200);
  await seller.goto("/account");
  await openCalendarDays(seller);
  const item = calendar(seller).getByRole("listitem", { includeHidden: true }).filter({ hasText: "Free desk (open to book)" });
  await expect(item).toHaveCount(1);
  await expect(item).toContainText("Booked by Bea Buyer");
  await expect(item.getByRole("link", { name: /^Edit ad/ })).toHaveCount(0);
  expect((await buyer.request.post(`/api/ads/${ads.open}/cancel`)).status()).toBe(200);
  await seller.reload();
  await openCalendarDays(seller);
  await expect(item).toHaveCount(3);
  await expect(item.first().getByRole("link", { name: /^Edit ad/ })).toBeVisible();
  expect((await book()).status()).toBe(200);
  expect((await seller.request.post(`/api/ads/${ads.open}/complete`)).status()).toBe(200);
  await seller.reload();
  await expect(item).toHaveCount(0);
});

test("expired times and paused ads do not appear as upcoming, and missing times can be edited", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster");
  await postAd(seller, { title: "Partially expired calendar item", timeSlots: ["2026-12-05@10-11", "2026-12-06@14-15"] });
  const expired = await postAd(seller, { title: "Needs new calendar times", timeSlots: ["2026-12-05@10-11"] });
  const paused = await postAd(seller, { title: "Paused calendar item", timeSlots: ["2026-12-06@10-11"] });
  expect((await seller.request.patch(`/api/ads/${paused}`, { data: { action: "pause", expectedVersion: 0 } })).status()).toBe(200);
  await setClock(request, "2026-12-05T11:00");
  await seller.goto("/account");
  const schedule = calendar(seller);
  await openCalendarDays(seller);
  const future = schedule.getByRole("listitem", { includeHidden: true }).filter({ hasText: "Partially expired calendar item" });
  await expect(future).toHaveCount(1);
  await expect(future).toContainText("14:00–15:00");
  await expect(schedule).not.toContainText("Paused calendar item");
  await expect(schedule.getByRole("heading", { name: "Add pickup times", exact: true })).toBeVisible();
  await schedule.getByRole("link", { name: "Edit ad: Needs new calendar times", exact: true }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${expired}/edit\\?from=calendar$`));
});

test("bookings in the on-the-way grace period remain accessible for review until expiry", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  expect((await buyer.request.post(`/api/ads/${ads.dated}/on-the-way`)).status()).toBe(200);
  await setClock(request, "2026-12-05T11:30");
  await seller.goto("/account");
  const schedule = calendar(seller);
  await expect(schedule.getByRole("heading", { name: "Bookings to review", exact: true })).toBeVisible();
  await expect(schedule.getByRole("link", { name: "View booking: Free bookshelf (dated slot)", exact: true })).toBeVisible();
  await setClock(request, "2026-12-05T12:00");
  await seller.reload();
  await expect(schedule.getByRole("link", { name: "View booking: Free bookshelf (dated slot)", exact: true })).toHaveCount(0);
});
