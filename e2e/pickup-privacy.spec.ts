import { expect, test, type Page } from "@playwright/test";
import { loadScenario, pageAs, setClock } from "./sim";
import { pngPhoto } from "./images";

const pickup = {
  address: "4827 Hidden Lane, Apt 17, Vancouver V6Z 9Q1", publicArea: "Kitsilano, Vancouver",
  latitude: 49.2827345, longitude: -123.1207432,
  floor: "PRIVATE-FLOOR-17", placement: "PRIVATE-GARAGE-ENTRANCE", doorCode: "SECRET-DOOR-4827",
};
const privateKeys = ["address", "latitude", "longitude", "floor", "placement", "doorCode"];
function expectPrivate(ad: Record<string, unknown>, allowed: boolean) {
  expect(ad.pickupDetailsVisible).toBe(allowed);
  for (const key of privateKeys) {
    if (allowed) expect(ad[key]).toBe(pickup[key as keyof typeof pickup]);
    else expect(ad).not.toHaveProperty(key);
  }
  expect(ad.publicArea).toBe(pickup.publicArea);
}
async function createPrivateAd(seller: Page) {
  const upload = await seller.request.post("/api/uploads", { multipart: { file: { name: "item.png", mimeType: "image/png", buffer: await pngPhoto() } } });
  const response = await seller.request.post("/api/ads", { data: {
    ...pickup, title: "Private pickup test", description: "Public item description.", category: "GIVE_AWAY", size: "M",
    photos: [(await upload.json()).url], timeSlots: ["2026-12-05@14-15", "2026-12-06@10-11"], price: 0,
  } });
  expect(response.status()).toBe(201);
  const ad = await response.json(); expectPrivate(ad, true); return ad.id as string;
}
async function expectHiddenHtml(page: Page, id: string) {
  await page.goto(`/ads/${id}`);
  const location = page.getByRole("region", { name: "Pick-up location", exact: true });
  await expect(location).toContainText(pickup.publicArea);
  await expect(location.getByRole("link", { name: /View approximate area/ })).toHaveAttribute("href", "https://www.openstreetmap.org/#map=13/49.28/-123.12");
  const html = await page.content();
  for (const key of privateKeys) expect(html).not.toContain(String(pickup[key as keyof typeof pickup]));
}

test("public pages, flight payloads and APIs expose only the public area and approximate point @desktop", async ({ page, browser, request }, info) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  const buyer = await pageAs(browser, "buyer", info.project.use.viewport);
  const id = await createPrivateAd(seller);
  for (const api of [request, buyer.request]) {
    const response = await api.get(`/api/ads/${id}`);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const ad = await response.json(); expectPrivate(ad, false);
    expect(ad.approximateLocation).toEqual({ latitude: 49.28, longitude: -123.12 });
    const listed = await (await api.get("/api/ads")).json();
    expectPrivate(listed.find((item: { id: string }) => item.id === id), false);
  }
  expectPrivate(await (await seller.request.get(`/api/ads/${id}`)).json(), true);
  await expectHiddenHtml(page, id);
  await expectHiddenHtml(buyer, id);
  await page.goto("/?lat=49.27&lon=-123.16&place=Kitsilano");
  const card = page.getByRole("link", { name: /Private pickup test/ });
  await expect(card).toContainText("About");
  const homeHtml = await page.content();
  for (const key of privateKeys) expect(homeHtml).not.toContain(String(pickup[key as keyof typeof pickup]));
});

test("booking reveals details only to that buyer and cancellation revokes access immediately @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  const buyer = await pageAs(browser, "buyer", info.project.use.viewport);
  const other = await pageAs(browser, "buyer2", info.project.use.viewport);
  const id = await createPrivateAd(seller);
  const booked = await buyer.request.post(`/api/ads/${id}/pick-up`, { data: { slot: "2026-12-05@14-15", expectedVersion: 0 } });
  expect(booked.status()).toBe(200); expectPrivate(await booked.json(), true);
  await buyer.goto(`/ads/${id}`);
  const location = buyer.getByRole("region", { name: "Pick-up location", exact: true });
  for (const key of ["address", "floor", "placement", "doorCode"] as const) await expect(location).toContainText(pickup[key]);
  await expect(location.getByRole("link", { name: /Open pick-up map/ })).toHaveAttribute("href", new RegExp(String(pickup.latitude)));
  expectPrivate(await (await buyer.request.get(`/api/ads/${id}`)).json(), true);
  expectPrivate((await (await buyer.request.get("/api/ads")).json()).find((ad: { id: string }) => ad.id === id), true);
  expectPrivate(await (await other.request.get(`/api/ads/${id}`)).json(), false);
  await expectHiddenHtml(other, id);
  const cancelled = await buyer.request.post(`/api/ads/${id}/cancel`);
  expect(cancelled.status()).toBe(200); expectPrivate(await cancelled.json(), false);
  expectPrivate(await (await buyer.request.get(`/api/ads/${id}`)).json(), false);
  await expectHiddenHtml(buyer, id);
  expect((await other.request.post(`/api/ads/${id}/pick-up`, { data: { slot: "2026-12-06@10-11", expectedVersion: 0 } })).status()).toBe(200);
  expectPrivate(await (await other.request.get(`/api/ads/${id}`)).json(), true);
  expectPrivate(await (await buyer.request.get(`/api/ads/${id}`)).json(), false);
});

test("expiry and completion remove buyer access while the seller retains private details", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  const other = await pageAs(browser, "buyer2");
  const id = await createPrivateAd(seller);
  await buyer.request.post(`/api/ads/${id}/pick-up`, { data: { slot: "2026-12-05@14-15", expectedVersion: 0 } });
  await setClock(request, "2026-12-05T15:01");
  expectPrivate(await (await buyer.request.get(`/api/ads/${id}`)).json(), false);
  expectPrivate(await (await seller.request.get(`/api/ads/${id}`)).json(), true);
  await other.request.post(`/api/ads/${id}/pick-up`, { data: { slot: "2026-12-06@10-11", expectedVersion: 0 } });
  expectPrivate(await (await other.request.get(`/api/ads/${id}`)).json(), true);
  const completed = await seller.request.post(`/api/ads/${id}/complete`);
  expect(completed.status()).toBe(200); expectPrivate(await completed.json(), true);
  expectPrivate(await (await other.request.get(`/api/ads/${id}`)).json(), false);
  await expectHiddenHtml(other, id);
});

test("the seller can change the public area without exposing or modifying the private address", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster");
  const id = await createPrivateAd(seller);
  await seller.goto(`/ads/${id}/edit`);
  await expect(seller.getByLabel("Public area (neighborhood or city)", { exact: true })).toHaveValue(pickup.publicArea);
  await seller.getByLabel("Public area (neighborhood or city)", { exact: true }).fill("Downtown, Vancouver");
  await seller.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${id}$`));
  const owner = await (await seller.request.get(`/api/ads/${id}`)).json();
  expect(owner.publicArea).toBe("Downtown, Vancouver"); expect(owner.address).toBe(pickup.address);
  const publicAd = await (await request.get(`/api/ads/${id}`)).json();
  expect(publicAd.publicArea).toBe("Downtown, Vancouver");
  for (const key of privateKeys) expect(publicAd).not.toHaveProperty(key);
});

test("address suggestions provide only neighborhood or city as the separate public label", async ({ request }) => {
  const response = await request.get("/api/geocode?q=800%20Robson");
  const { results } = await response.json();
  expect(results.length).toBeGreaterThan(0);
  for (const result of results) { expect(result.publicArea).toBe("Vancouver"); expect(result.publicArea).not.toContain("800"); expect(result.publicArea).not.toContain("V6Z"); }
  const reverse = await (await request.get("/api/geocode/reverse?lat=49.2827&lon=-123.1207")).json();
  expect(reverse.publicArea).toBe("Vancouver");
});
