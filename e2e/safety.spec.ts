import { expect, test } from "@playwright/test";
import { loadScenario, pageAs } from "./sim";

test("only the poster can mark an ad completed", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const path = `/api/ads/${ads.monday}/complete`;
  expect((await request.post(path)).status()).toBe(401);
  const buyer = await pageAs(browser, "buyer2");
  expect((await buyer.request.post(path)).status()).toBe(403);
  const poster = await pageAs(browser, "poster");
  expect((await poster.request.post(path)).status()).toBe(200);
});

test("the scheduled-release endpoint is switched off without its secret", async ({ request }) => {
  // The simulate server runs without CRON_SECRET. The normal-mode tests check it with one.
  expect((await request.post("/api/jobs/release-missed")).status()).toBe(404);
});

test("simulate controls only answer on localhost", async ({ request }) => {
  const res = await request.get("/api/sim/state", { headers: { host: "example.com" } });
  expect(res.status()).toBe(403);
});

test("a completed ad is labelled Completed and moves to the Completed section of My ads", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const poster = await pageAs(browser, "poster");
  const ben = await pageAs(browser, "buyer2");
  const title = "Free chair (Ben, Monday 10:00)";
  const section = (page: typeof poster, heading: string) =>
    page.locator("section", { has: page.getByRole("heading", { name: heading, exact: true }) });

  // Before: the ad is in the seller's "Posted by you" and in Ben's "Picked up by you".
  await poster.goto("/my-ads");
  await expect(section(poster, "Posted by you").getByText(title)).toBeVisible();
  await expect(section(poster, "Completed").getByText(title)).toHaveCount(0);

  expect((await poster.request.post(`/api/ads/${ads.monday}/complete`)).status()).toBe(200);

  // After: both people see it, labelled, only in the Completed section at the end.
  for (const page of [poster, ben]) {
    await page.goto("/my-ads");
    const done = section(page, "Completed");
    await expect(done.getByText(title)).toBeVisible();
    await expect(done.getByTestId("completed-badge")).toHaveText("Completed");
    await expect(section(page, "Posted by you").getByText(title)).toHaveCount(0);
    await expect(section(page, "Picked up by you").getByText(title)).toHaveCount(0);
    // It is the last section on the page.
    await expect(page.getByRole("heading", { level: 2 }).last()).toHaveText("Completed");
  }
});
