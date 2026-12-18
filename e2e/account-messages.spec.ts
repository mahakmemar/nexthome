import { expect, test } from "@playwright/test";
import { loadScenario, newPage, pageAs, setClock } from "./sim";

test("Account collects sent and received messages and opens a replyable conversation @desktop", async ({ browser, request }, info) => {
  const { ads, users } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  const buyer = await pageAs(browser, "buyer", info.project.use.viewport);
  const buyer2 = await pageAs(browser, "buyer2", info.project.use.viewport);
  expect((await buyer.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "Can I collect by the side gate?" } })).status()).toBe(201);
  await setClock(request, "2026-12-05T09:01", false);
  expect((await buyer2.request.post(`/api/ads/${ads.tomorrow}/messages`, { data: { body: "Thanks for the lamp" } })).status()).toBe(201);
  await seller.goto("/account");
  const section = seller.getByRole("region", { name: "Messages", exact: true });
  await expect(section.getByRole("link").nth(1)).toContainText("Thanks for the lamp");
  await expect(section).toContainText("Bea Buyer");
  await section.getByRole("link").filter({ hasText: "Can I collect by the side gate?" }).click();
  await expect(seller).toHaveURL(new RegExp(`/account/messages/${ads.dated}/${users.buyer}$`));
  await seller.getByLabel("Your message to Bea Buyer").fill("Yes, the gate is open");
  await seller.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(seller.getByTestId("messages")).toContainText("Yes, the gate is open");
  await buyer.goto("/account");
  await expect(buyer.getByRole("region", { name: "Messages", exact: true })).toContainText("Pat Poster");
  await buyer.getByRole("region", { name: "Messages", exact: true }).getByRole("link").filter({ hasText: "Yes, the gate is open" }).click();
  await expect(buyer.getByTestId("messages")).toContainText("Can I collect by the side gate?");
  await expect(buyer.getByTestId("messages")).toContainText("Yes, the gate is open");
  await seller.goto("/account/messages");
  await expect(seller.getByRole("region", { name: "Messages", exact: true })).toContainText("You: Yes, the gate is open");
  expect(await seller.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test("canceled conversations stay private and readable, with no sending to a new buyer @desktop", async ({ browser, request }, info) => {
  const { ads, users } = await loadScenario(request, "booked-ads");
  const buyer = await pageAs(browser, "buyer", info.project.use.viewport);
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  const other = await pageAs(browser, "buyer2", info.project.use.viewport);
  const path = `/account/messages/${ads.dated}/${users.buyer}`;
  const api = `/api/ads/${ads.dated}/messages?buyer=${users.buyer}`;
  await buyer.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "Private original conversation" } });
  await buyer.request.post(`/api/ads/${ads.dated}/cancel`);
  const ad = await (await request.get(`/api/ads/${ads.dated}`)).json();
  expect((await other.request.post(`/api/ads/${ads.dated}/pick-up`, { data: { slot: JSON.parse(ad.timeSlots)[0] } })).ok()).toBeTruthy();
  await other.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "Separate new conversation" } });
  for (const page of [buyer, seller]) {
    await page.goto("/account");
    await page.getByRole("region", { name: "Messages", exact: true }).getByRole("link").filter({ hasText: "Private original conversation" }).click();
    await expect(page.getByTestId("messages")).toContainText("Private original conversation");
    await expect(page.getByTestId("messages")).not.toContainText("Separate new conversation");
    await expect(page.getByRole("button", { name: "Send message" })).toHaveCount(0);
    await expect(page.getByText("This conversation is closed. You can still read your messages here.")).toBeVisible();
    expect((await page.request.post(api, { data: { body: "Stale reply" } })).status()).toBe(409);
  }
  expect((await other.request.get(api)).status()).toBe(403);
  expect((await other.request.post(api, { data: { body: "Intruder" } })).status()).toBe(403);
  expect((await other.goto(path))?.status()).toBe(404);
  await other.goto("/account/messages");
  await expect(other.getByRole("region", { name: "Messages", exact: true })).not.toContainText("Private original conversation");
  await expect(other.getByRole("region", { name: "Messages", exact: true })).toContainText("Separate new conversation");
  expect((await buyer.request.get(`/api/ads/${ads.dated}/messages?buyer=${users.buyer2}`)).status()).toBe(403);
  const visitor = await newPage(browser);
  expect((await visitor.request.get(api)).status()).toBe(401);
  await visitor.goto(path);
  await expect(visitor).toHaveURL(/\/login\?next=/);
});

test("Messages has an empty state and preserves completed pickup history @desktop", async ({ browser, request }, info) => {
  const { ads, users } = await loadScenario(request, "booked-ads");
  const buyer = await pageAs(browser, "buyer", info.project.use.viewport);
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  await buyer.goto("/account");
  await expect(buyer.getByRole("region", { name: "Messages", exact: true })).toContainText("No messages yet.");
  await buyer.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "Thanks for arranging the pickup" } });
  await setClock(request, "2026-12-05T11:30", false);
  expect((await seller.request.post(`/api/ads/${ads.dated}/rate`, { data: { outcome: "ON_TIME", stars: 5 } })).ok()).toBeTruthy();
  await buyer.goto(`/account/messages/${ads.dated}/${users.buyer}`);
  await expect(buyer.getByTestId("messages")).toContainText("Thanks for arranging the pickup");
  await expect(buyer.getByRole("button", { name: "Send message" })).toHaveCount(0);
  await buyer.getByRole("link", { name: "All messages" }).click();
  await expect(buyer.getByRole("region", { name: "Messages", exact: true })).toContainText("Conversation closed");
});
