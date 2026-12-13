import { expect, test, type Page } from "@playwright/test";
import { loadScenario, pageAs } from "./sim";
import { pngPhoto } from "./images";

async function priceDraft(page: Page, title: string) {
  const upload = await page.request.post("/api/uploads", { multipart: { file: { name: "price.png", mimeType: "image/png", buffer: await pngPhoto() } } });
  expect(upload.status()).toBe(201);
  const { url } = await upload.json();
  const data = {
    title, description: "An item to collect.", category: "GIVE_AWAY", subCategory: "Furniture", size: "M",
    photos: [url], address: "800 Robson Street, Vancouver", timeSlots: ["2026-12-05@14-15"], price: 0,
  };
  await page.goto("/");
  await page.evaluate(data => sessionStorage.setItem("swapcommunity-post-draft", JSON.stringify({ stepIndex: 7, data })), data);
  await page.goto("/post");
  return data;
}

test("the seller can choose to pay for pick-up, keep the draft and publish the correct amount @desktop", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster");
  await priceDraft(seller, "Paid collection");
  await expect(seller.getByRole("radio", { name: "My price", exact: true })).toBeChecked();
  const amount = seller.getByLabel("Amount (CAD)", { exact: true });
  await expect(amount).toHaveValue("0");
  await expect(seller.getByRole("button", { name: "CONTINUE", exact: true })).toBeEnabled();
  await seller.getByRole("radio", { name: "I pay for pick-up", exact: true }).check();
  await expect(seller.getByRole("button", { name: "CONTINUE", exact: true })).toBeDisabled();
  await amount.fill("25.50");
  await seller.reload();
  await expect(seller.getByRole("radio", { name: "I pay for pick-up", exact: true })).toBeChecked();
  await expect(amount).toHaveValue("25.5");
  expect(await seller.evaluate(() => JSON.parse(sessionStorage.getItem("swapcommunity-post-draft")!).step)).toBe("price");
  await seller.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await expect(seller.getByText("I pay for pick-up", { exact: true })).toBeVisible();
  await expect(seller.getByText("CAD 25.50", { exact: true })).toBeVisible();
  await seller.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();
  await seller.getByRole("button", { name: "PUBLISH AD", exact: true }).click();
  await seller.waitForURL(/\/ads\//);
  await expect(seller.getByText("Seller pays CAD 25.50", { exact: true })).toBeVisible();
  await expect(seller.getByText("The seller pays this amount to the person who picks up the item.", { exact: true })).toBeVisible();
  const ad = await (await seller.request.get(`/api${new URL(seller.url()).pathname}`)).json();
  expect(ad.price).toBe(-25.5);
  expect(ad.total).toBe(-25.5);
  await seller.goto("/ads");
  const card = seller.getByRole("link", { name: /Paid collection/ });
  await expect(card.getByText("Seller pays CAD 25.50", { exact: true })).toBeVisible();
  await expect(card.getByText("Free", { exact: true })).toHaveCount(0);
});

test("My price keeps cents and can be switched back from paying for pick-up", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster");
  await priceDraft(seller, "Priced collection");
  await seller.getByLabel("Amount (CAD)", { exact: true }).fill("12.75");
  await seller.getByRole("radio", { name: "I pay for pick-up", exact: true }).check();
  await seller.getByRole("radio", { name: "My price", exact: true }).check();
  await expect(seller.getByLabel("Amount (CAD)", { exact: true })).toHaveValue("12.75");
  await seller.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await expect(seller.getByText("My price", { exact: true })).toBeVisible();
  await seller.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();
  await seller.getByRole("button", { name: "PUBLISH AD", exact: true }).click();
  await seller.waitForURL(/\/ads\//);
  await expect(seller.getByText("CAD 12.75", { exact: true })).toBeVisible();
  const ad = await (await seller.request.get(`/api${new URL(seller.url()).pathname}`)).json();
  expect(ad.price).toBe(12.75);
  await seller.goto("/ads");
  await expect(seller.getByRole("link", { name: /Priced collection/ }).getByText("CAD 12.75", { exact: true })).toBeVisible();
});

test("the API rejects invalid prices and payment directions before publishing", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster");
  const data = await priceDraft(seller, "Validation check");
  for (const invalid of [{ price: -10 }, { price: null }, { price: 1.001 }, { price: Number.MAX_SAFE_INTEGER }, { price: 0, priceMode: "pay" }, { price: 10, priceMode: "unknown" }]) {
    expect((await seller.request.post("/api/ads", { data: { ...data, ...invalid } })).status()).toBe(400);
  }
  expect(await (await seller.request.get("/api/ads")).json()).toEqual([]);
});
