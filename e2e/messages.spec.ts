import { expect, test } from "@playwright/test";
import { loadScenario, newPage, pageAs, setClock } from "./sim";

test.beforeEach(async ({ request }) => {
  await loadScenario(request, "booked-ads");
});

test("the seller and the buyer of a booked ad can message each other", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const poster = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");

  await buyer.goto(`/ads/${ads.dated}`);
  const buyerBox = buyer.getByTestId("messages");
  await expect(buyerBox.getByRole("heading", { name: "Messages with Pat Poster" })).toBeVisible();
  await buyerBox.getByLabel("Your message to Pat Poster").fill("Hi! I'll be there at 10, is the side gate open?");
  await buyerBox.getByRole("button", { name: "Send message" }).click();
  await expect(buyerBox.getByText("Hi! I'll be there at 10, is the side gate open?")).toBeVisible();

  await poster.goto(`/ads/${ads.dated}`);
  const posterBox = poster.getByTestId("messages");
  await expect(posterBox.getByText("Hi! I'll be there at 10, is the side gate open?")).toBeVisible();
  await posterBox.getByLabel(/Your message to/).fill("Yes, it's open. It's by the blue bin.");
  await posterBox.getByRole("button", { name: "Send message" }).click();

  await buyer.reload();
  await expect(buyer.getByTestId("messages").getByText("Yes, it's open. It's by the blue bin.")).toBeVisible();
});

test("nobody else can see or send messages, and an ad that isn't booked has none", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const stranger = await pageAs(browser, "buyer2"); // booked other ads, not this one
  await stranger.goto(`/ads/${ads.dated}`);
  await expect(stranger.getByTestId("messages")).toHaveCount(0);
  expect((await stranger.request.get(`/api/ads/${ads.dated}/messages`)).status()).toBe(403);
  expect((await stranger.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "hello?" } })).status()).toBe(403);

  // An ad nobody has booked: not even its poster can start a conversation.
  const poster = await pageAs(browser, "poster");
  await poster.goto(`/ads/${ads.open}`);
  await expect(poster.getByTestId("messages")).toHaveCount(0);
  expect((await poster.request.post(`/api/ads/${ads.open}/messages`, { data: { body: "anyone?" } })).status()).toBe(403);
  const buyer = await pageAs(browser, "buyer");
  expect((await buyer.request.post(`/api/ads/${ads.open}/messages`, { data: { body: "can I come?" } })).status()).toBe(403);

  // Logged out.
  const visitor = await newPage(browser);
  expect((await visitor.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "hi" } })).status()).toBe(401);
});

test("a message can't be empty or too long", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const buyer = await pageAs(browser, "buyer");
  await buyer.goto(`/ads/${ads.dated}`);
  await buyer.getByRole("button", { name: "Send message" }).click();
  await expect(buyer.getByText("Write a message first")).toBeVisible();
  expect((await buyer.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "x".repeat(1001) } })).status()).toBe(400);
});

test("when the buyer cancels, the next buyer starts fresh on the ad page", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const buyer = await pageAs(browser, "buyer");
  await buyer.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "Secret for the first buyer" } });
  await buyer.request.post(`/api/ads/${ads.dated}/cancel`);

  const poster = await pageAs(browser, "poster");
  await poster.goto(`/ads/${ads.dated}`);
  await expect(poster.getByTestId("messages")).toHaveCount(0);
  expect((await buyer.request.get(`/api/ads/${ads.dated}/messages`)).status()).toBe(403);

  // Someone else books it: they don't see the earlier conversation.
  const buyer2 = await pageAs(browser, "buyer2");
  const slot = (await (await request.get(`/api/ads/${ads.dated}`)).json()).timeSlots;
  const first = JSON.parse(slot)[0];
  expect((await buyer2.request.post(`/api/ads/${ads.dated}/pick-up`, { data: { slot: first } })).status()).toBeLessThan(300);
  await buyer2.goto(`/ads/${ads.dated}`);
  await expect(buyer2.getByTestId("messages").getByText("No messages yet.")).toBeVisible();
  await expect(buyer2.getByText("Secret for the first buyer")).toHaveCount(0);
});

test("after the pick-up is completed both participants can keep messaging", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const buyer = await pageAs(browser, "buyer");
  await buyer.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "On my way!" } });

  await setClock(request, "2026-12-05T11:30", false); // the 10:00 pick-up is over
  const poster = await pageAs(browser, "poster");
  expect((await poster.request.post(`/api/ads/${ads.dated}/rate`, { data: { outcome: "ON_TIME", stars: 5 } })).ok()).toBeTruthy();

  await poster.goto(`/ads/${ads.dated}`);
  await expect(poster.getByTestId("messages").getByText("On my way!")).toBeVisible();
  await poster.getByLabel("Your message to Bea Buyer").fill("Thanks for collecting!");
  await poster.getByRole("button", { name: "Send message" }).click();
  await expect(poster.getByTestId("messages")).toContainText("Thanks for collecting!");
  expect((await buyer.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "Thank you too!" } })).status()).toBe(201);
  await poster.reload();
  await expect(poster.getByTestId("messages")).toContainText("Thank you too!");
});
