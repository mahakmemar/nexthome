import { expect, test } from "@playwright/test";
import { loadScenario, pageAs, setClock, setRules } from "./sim";

// Scenario "booked-ads" starts frozen at Sat 5 Dec 2026 09:00:
//   dated    - Bea booked today 10:00-11:00      -> released at 11:00 if she never says she's on the way
//   tomorrow - Ben booked tomorrow 10:00-11:00   -> released when that slot ends (Sun 6 Dec, 11:00)
//   monday   - Ben booked Monday 10:00-11:00     -> released when that slot ends (Mon 7 Dec, 11:00)

test("a dated booking is released when the slot ends if the buyer never said they were on the way", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const poster = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");

  await poster.goto(`/ads/${ads.dated}`);
  await expect(poster.getByText("You can rate the pick-up once the booked time has started.")).toBeVisible();

  // One minute before the slot ends: still booked.
  await setClock(request, "2026-12-05T10:59");
  await poster.reload();
  await expect(poster.getByTestId("booking-status")).toHaveText(
    "Bea Buyer has booked this for Today 10:00–11:00, but hasn't said they're on the way yet.",
  );

  // The slot ends: released.
  const { jobs } = await setClock(request, "2026-12-05T11:00");
  expect(jobs.releasedMissedPickups).toEqual([ads.dated]);

  await poster.reload();
  await expect(poster.getByText("Did they actually come?")).toBeVisible();
  await expect(poster.getByText("is on the way")).toHaveCount(0);

  await buyer.goto("/account");
  await expect(buyer.getByRole("status")).toContainText("was released because the time passed");
  await expect(buyer.getByText("1 pick-up · 0% on time · 1 no-show")).toBeVisible();

  // Once read, the notice can be dismissed. It stays gone after a reload, but the no-show stays
  // on the record.
  await buyer.getByRole("button", { name: "Dismiss" }).click();
  await expect(buyer.getByTestId("missed-notice")).toHaveCount(0);
  await buyer.reload();
  await expect(buyer.getByTestId("missed-notice")).toHaveCount(0);
  await expect(buyer.getByText("1 pick-up · 0% on time · 1 no-show")).toBeVisible();
});

test("a booking the poster already rated is never released", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const poster = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");

  await setClock(request, "2026-12-05T10:30");
  await poster.goto(`/ads/${ads.dated}`);
  await poster.getByRole("radio", { name: "Came on time" }).click();
  await poster.getByRole("radio", { name: "5 stars" }).click();
  await poster.getByRole("button", { name: "Submit rating" }).click();
  await expect(poster.getByText("You rated Bea Buyer: Came on time · ★★★★★")).toBeVisible();

  const { jobs } = await setClock(request, "2026-12-07T12:00");
  expect(jobs.releasedMissedPickups).not.toContain(ads.dated);

  await buyer.goto("/account");
  await expect(buyer.getByText("5.0 stars · 1 pick-up · 100% on time")).toBeVisible();
  await expect(buyer.getByRole("status")).toHaveCount(0);
});

test("the poster can correct an automatic no-show to 'they came'", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const poster = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  await setClock(request, "2026-12-05T12:00");

  await poster.goto(`/ads/${ads.dated}`);
  // Correcting offers on time / late only.
  await expect(poster.getByRole("radio", { name: "Didn't show up" })).toHaveCount(0);
  await poster.getByRole("radio", { name: "Came late" }).click();
  await poster.getByRole("radio", { name: "3 stars" }).click();
  await poster.getByRole("button", { name: "Yes, they came" }).click();

  await expect(poster.getByText("This task has been completed.")).toBeVisible();
  await expect(poster.getByText("Did they actually come?")).toHaveCount(0);

  await buyer.goto("/account");
  await expect(buyer.getByText("3.0 stars · 1 pick-up · 0% on time")).toBeVisible();
  await expect(buyer.getByText(/\d no-shows?/)).toHaveCount(0); // none in the record line
  await expect(buyer.getByRole("status")).toHaveCount(0);
});

test("the correction window closes after 48 hours", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const poster = await pageAs(browser, "poster");
  await setClock(request, "2026-12-05T12:00");

  await setClock(request, "2026-12-07T11:59");
  await poster.goto(`/ads/${ads.dated}`);
  await expect(poster.getByText("Did they actually come?")).toBeVisible();

  await setClock(request, "2026-12-07T12:01");
  await poster.reload();
  await expect(poster.getByText("Did they actually come?")).toHaveCount(0);
});

test("every booking is released when its own slot ends", async ({ request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  expect((await setClock(request, "2026-12-05T10:59")).jobs.releasedMissedPickups).toEqual([]);
  expect((await setClock(request, "2026-12-05T11:00")).jobs.releasedMissedPickups).toEqual([ads.dated]);
  expect((await setClock(request, "2026-12-06T10:59")).jobs.releasedMissedPickups).toEqual([]);
  expect((await setClock(request, "2026-12-06T11:00")).jobs.releasedMissedPickups).toEqual([ads.tomorrow]);
  expect((await setClock(request, "2026-12-07T10:59")).jobs.releasedMissedPickups).toEqual([]);
  expect((await setClock(request, "2026-12-07T11:00")).jobs.releasedMissedPickups).toEqual([ads.monday]);
});

test("a released ad can be booked by someone else, and a late correction leaves that booking alone", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const poster = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  await setClock(request, "2026-12-06T11:00"); // Ben's tomorrow 10:00 slot has ended, so his booking is released

  // Only Monday 10:00 is still ahead, so that is what Bea can book.
  await buyer.goto(`/ads/${ads.tomorrow}`);
  await buyer.getByRole("radio", { name: "10:00–11:00" }).click();
  await buyer.getByRole("button", { name: "PICK UP" }).click();
  await expect(buyer.getByText(/You have booked .*10:00–11:00 to pick up this item\./)).toBeVisible();

  // Monday 10:00 arrives. The poster now sees two separate forms: rate Bea's new booking, and
  // correct Ben's old no-show.
  await setClock(request, "2026-12-07T10:30");
  await poster.goto(`/ads/${ads.tomorrow}`);
  await expect(poster.getByRole("region", { name: "Rate Bea Buyer's pick-up" })).toBeVisible();
  const correction = poster.getByRole("region", { name: "Correct Ben Second's missed pick-up" });
  await correction.getByRole("radio", { name: "Came on time" }).click();
  await correction.getByRole("radio", { name: "4 stars" }).click();
  await correction.getByRole("button", { name: "Yes, they came" }).click();

  // Ben's record is fixed, and the ad stays with Bea.
  await expect(correction).toHaveCount(0);
  await expect(poster.getByTestId("booking-status")).toContainText("Bea Buyer has booked this for");
  const ben = await pageAs(browser, "buyer2");
  await ben.goto("/account");
  await expect(ben.getByText("4.0 stars · 1 pick-up · 100% on time")).toBeVisible();
});

test("rating and auto-release at the same moment: exactly one wins", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const poster = await pageAs(browser, "poster");
  await setClock(request, "2026-12-05T12:00", false); // due, but the job has not run yet

  const [rate] = await Promise.all([
    poster.request.post(`/api/ads/${ads.dated}/rate`, { data: { outcome: "ON_TIME", stars: 5 } }),
    request.post("/api/sim/jobs"),
  ]);

  const buyer = await pageAs(browser, "buyer");
  await buyer.goto("/account");
  // Whoever won, Bea has exactly one rating for this booking, and it matches the winner.
  if (rate.ok()) {
    await expect(buyer.getByText("5.0 stars · 1 pick-up · 100% on time")).toBeVisible();
  } else {
    expect(rate.status()).toBe(409);
    await expect(buyer.getByText("1 pick-up · 0% on time · 1 no-show")).toBeVisible();
  }
  await expect(buyer.getByText(/\b[2-9] pick-ups\b/)).toHaveCount(0);
});

test("release timing follows the rules simulate mode sets", async ({ request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  await setRules(request, { releaseAfterSlotEndsMs: 10 * 60 * 1000 }); // 10 minutes instead of 1 hour
  expect((await setClock(request, "2026-12-05T11:09")).jobs.releasedMissedPickups).toEqual([]);
  expect((await setClock(request, "2026-12-05T11:10")).jobs.releasedMissedPickups).toEqual([ads.dated]);
});
