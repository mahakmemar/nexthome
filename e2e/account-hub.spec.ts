import { expect, test } from "@playwright/test";
import { loadScenario, pageAs, setClock } from "./sim";

test("account hub shows the next real handoff and follows it to the booking @desktop", async ({ browser, request }, info) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  await seller.goto("/account");
  const handoff = seller.getByRole("region", { name: "Your next handoff", exact: true });
  await expect(handoff).toContainText("Free bookshelf (dated slot)");
  await expect(handoff).toContainText("Bea Buyer is collecting");
  await expect(handoff).toContainText("Today 10:00–11:00");
  await expect(seller.getByRole("link", { name: /My ads.*4 posted.*0 saved drafts/ })).toBeVisible();
  await handoff.getByRole("link", { name: "View pickup" }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${ads.dated}$`));

  await setClock(request, "2026-12-05T12:00");
  await seller.goto("/account");
  await expect(handoff).toContainText("Free lamp (Ben, tomorrow 10:00)");
  await expect(handoff).not.toContainText("Free bookshelf");
  await expect(handoff).toContainText("Tomorrow 10:00–11:00");
});

test("buyers see their own next pickup and the notification tile opens real settings @desktop", async ({ browser, request }, info) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const buyer = await pageAs(browser, "buyer", info.project.use.viewport);
  await buyer.goto("/account");
  const pickup = buyer.getByRole("region", { name: "Your next pickup", exact: true });
  await expect(pickup).toContainText("Free bookshelf (dated slot)");
  await expect(pickup).toContainText("Collecting from Pat Poster");
  await expect(pickup).not.toContainText("Free lamp");
  await expect(pickup.getByRole("link", { name: "View pickup" })).toHaveAttribute("href", `/ads/${ads.dated}`);
  await buyer.getByRole("button", { name: /Notifications Reminders/ }).click();
  await expect(buyer.getByRole("heading", { name: "SwapCommunity on your device", exact: true })).toBeVisible();
});

test("an account without bookings gets an honest empty pickup card @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  await seller.goto("/account");
  await expect(seller.getByRole("heading", { name: "You’re all caught up", exact: true })).toBeVisible();
  await expect(seller.getByRole("link", { name: "View pickup", exact: true })).toHaveCount(0);
  await expect(seller.getByRole("link", { name: /My ads.*0 posted.*0 saved drafts/ })).toBeVisible();
});
