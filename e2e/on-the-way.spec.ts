import { expect, test, type Page } from "@playwright/test";
import { loadScenario, pageAs, postAd, setClock } from "./sim";

// The seller only sees "on the way" once the buyer says so:
//   1. The seller posts an ad for 12:00-13:00, and the buyer books it.
//   2. From 11:00 (1 hour before) the buyer is asked "If you're on the way, notify the seller".
//   3. When the buyer taps "I'm on the way", the seller sees that the buyer is on the way.
//   4. If the buyer never says so, the booking is released when the slot ends (13:00), as a no-show.
//   5. If the buyer said so but the seller never rates it, it is released 1 hour after the slot ends.
// Every scenario starts on Sat 5 Dec 2026 at 09:00.

const SLOT = "2026-12-05@12-13";

async function bookedAd(browser: import("@playwright/test").Browser, request: import("@playwright/test").APIRequestContext) {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  const id = await postAd(seller, { title: "Oak dresser", timeSlots: [SLOT], price: 40 });
  await buyer.goto(`/ads/${id}`);
  await buyer.getByRole("button", { name: "PICK UP" }).click();
  await expect(buyer.getByText("You have booked Today 12:00–13:00 to pick up this item.")).toBeVisible();
  return { id, seller, buyer };
}
const status = (page: Page) => page.getByTestId("booking-status");
const myAdsBadge = async (page: Page) => {
  await page.goto("/my-ads");
  return page.getByRole("link", { name: /Oak dresser/ }).getByTestId("booking-badge");
};

test("the buyer is reminded 1 hour before, and the seller sees 'on the way' only once the buyer says so @desktop", async ({ browser, request }) => {
  const { id, seller, buyer } = await bookedAd(browser, request);

  // 09:00: booked, nobody is on the way yet.
  await seller.goto(`/ads/${id}`);
  await expect(status(seller)).toHaveText("Bea Buyer has booked this for Today 12:00–13:00.");
  await expect(await myAdsBadge(seller)).toHaveText("BOOKED");
  await buyer.goto("/");
  await expect(buyer.getByTestId("home-reminder")).toHaveCount(0);
  await buyer.goto(`/ads/${id}`);
  await expect(buyer.getByText("From 11:00 that day you can let the seller know you're on the way.")).toBeVisible();
  await expect(buyer.getByRole("button", { name: "I'm on the way" })).toHaveCount(0);

  // 10:59: still no reminder.
  await setClock(request, "2026-12-05T10:59");
  await buyer.goto("/");
  await expect(buyer.getByTestId("home-reminder")).toHaveCount(0);

  // 11:00: the reminder appears on Home and on the booking.
  await setClock(request, "2026-12-05T11:00");
  await buyer.goto("/");
  const reminder = buyer.getByTestId("home-reminder");
  await expect(reminder).toContainText("Your pick-up of “Oak dresser” is Today 12:00–13:00.");
  await expect(reminder).toContainText("If you're on the way, notify the seller.");
  await reminder.getByRole("link", { name: "Open the booking" }).click();
  await expect(buyer.getByTestId("on-the-way-reminder")).toContainText("If you're on the way, notify the seller.");

  // The seller still doesn't see "on the way" until the buyer says it.
  await seller.goto(`/ads/${id}`);
  await expect(status(seller)).toHaveText("Bea Buyer has booked this for Today 12:00–13:00.");

  // 11:40: the buyer says they're on the way.
  await setClock(request, "2026-12-05T11:40");
  await buyer.reload();
  await buyer.getByRole("button", { name: "I'm on the way" }).click();
  await expect(buyer.getByTestId("on-the-way-sent")).toHaveText("You told Pat Poster you're on the way.");
  await buyer.goto("/");
  await expect(buyer.getByTestId("home-reminder")).toHaveCount(0);

  await seller.goto(`/ads/${id}`);
  await expect(status(seller)).toHaveText("Bea Buyer is on the way to pick this up.");
  await expect(seller.getByText("Time: Today 12:00–13:00")).toBeVisible();
  await expect(await myAdsBadge(seller)).toHaveText("HELP'S ON THE WAY");

  // The buyer said they were coming, so the booking stays until 1 hour after the slot ends.
  expect((await setClock(request, "2026-12-05T13:00")).jobs.releasedMissedPickups).toEqual([]);
  expect((await setClock(request, "2026-12-05T13:59")).jobs.releasedMissedPickups).toEqual([]);
  expect((await setClock(request, "2026-12-05T14:00")).jobs.releasedMissedPickups).toEqual([id]);
  await seller.goto(`/ads/${id}`);
  await expect(seller.getByText("Did they actually come?")).toBeVisible();
});

test("if the buyer never says they're on the way, the booking is released when the slot ends", async ({ browser, request }) => {
  const { id, seller, buyer } = await bookedAd(browser, request);

  await setClock(request, "2026-12-05T12:59");
  await seller.goto(`/ads/${id}`);
  await expect(status(seller)).toHaveText("Bea Buyer has booked this for Today 12:00–13:00, but hasn't said they're on the way yet.");

  expect((await setClock(request, "2026-12-05T13:00")).jobs.releasedMissedPickups).toEqual([id]);
  await seller.reload();
  await expect(seller.getByText("Did they actually come?")).toBeVisible();
  await buyer.goto("/account");
  await expect(buyer.getByText("1 pick-up · 0% on time · 1 no-show")).toBeVisible();
});

test("days before the booking, nobody is 'on the way' and the buyer can't say so yet", async ({ browser, request }) => {
  const { id, seller, buyer } = await bookedAd(browser, request);

  // Move the clock back to Thursday 3 December, two days before the booking.
  await setClock(request, "2026-12-03T12:00");
  await seller.goto(`/ads/${id}`);
  await expect(status(seller)).toHaveText("Bea Buyer has booked this for Sat 5 Dec 12:00–13:00.");
  await expect(seller.getByText(/on the way to pick this up/)).toHaveCount(0);
  await expect(await myAdsBadge(seller)).toHaveText("BOOKED");

  await buyer.goto("/");
  await expect(buyer.getByTestId("home-reminder")).toHaveCount(0);
  await buyer.goto(`/ads/${id}`);
  await expect(buyer.getByRole("button", { name: "I'm on the way" })).toHaveCount(0);
  expect((await buyer.request.post(`/api/ads/${id}/on-the-way`)).status()).toBe(409);
});

test("only the buyer who booked can say they're on the way", async ({ browser, request }) => {
  const { id, seller } = await bookedAd(browser, request);
  await setClock(request, "2026-12-05T11:30");
  expect((await request.post(`/api/ads/${id}/on-the-way`)).status()).toBe(401);
  expect((await seller.request.post(`/api/ads/${id}/on-the-way`)).status()).toBe(403);
  const other = await pageAs(browser, "buyer2");
  expect((await other.request.post(`/api/ads/${id}/on-the-way`)).status()).toBe(403);
});
