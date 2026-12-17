import { expect, test, type Page } from "@playwright/test";
import { loadScenario, pageAs, postAd, setClock } from "./sim";
import { pngPhoto } from "./images";

const LATEST = "2400 West 4th Avenue, Vancouver";
async function seedLocations(page: Page) {
  const id = await postAd(page, { title: "Older pickup", timeSlots: ["2026-12-06@14-15"] });
  const original = await (await page.request.get(`/api/ads/${id}`)).json();
  await setClock(page.request, "2026-12-05T09:01");
  const created = await page.request.post("/api/ads", { data: {
    title: "Latest pickup", description: "A previous listing.", category: "GIVE_AWAY", size: "M", price: 0,
    photos: JSON.parse(original.photos), address: LATEST, publicArea: "Kitsilano, Vancouver",
    latitude: 49.268, longitude: -123.159, timeSlots: ["2026-12-06@14-15"],
  } });
  expect(created.status()).toBe(201);
}
async function uploadAndContinue(page: Page, count = 1) {
  const photo = await pngPhoto();
  await page.locator('input[type="file"]').first().setInputFiles(Array.from({ length: count }, (_, i) => ({ name: `item-${i}.png`, mimeType: "image/png", buffer: photo })));
  await page.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await expect(page.getByRole("combobox")).toBeVisible();
}

test("single ads prefill the latest seller location with Continue already enabled @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  await seedLocations(seller);
  const other = await pageAs(browser, "buyer", info.project.use.viewport);
  await setClock(request, "2026-12-05T09:02");
  await postAd(other, { title: "Someone else's newer ad", timeSlots: ["2026-12-06@14-15"] });
  await seller.goto("/post");
  await uploadAndContinue(seller);
  await expect(seller.getByRole("combobox")).toHaveValue(LATEST);
  await expect(seller.getByLabel("Public area (neighborhood or city)")).toHaveValue("Kitsilano, Vancouver");
  await expect(seller.getByText("Exact location saved", { exact: true })).toBeVisible();
  await expect(seller.getByRole("button", { name: "CONTINUE", exact: true })).toBeEnabled();
  await seller.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Name & description", exact: true })).toBeVisible();
  await seller.getByRole("button", { name: "Back", exact: true }).click();
  await seller.getByRole("combobox").fill("My custom pickup address");
  await seller.getByLabel("Public area (neighborhood or city)").fill("My custom area");
  await seller.reload();
  await expect(seller.getByRole("combobox")).toHaveValue("My custom pickup address");
  await expect(seller.getByLabel("Public area (neighborhood or city)")).toHaveValue("My custom area");
  await expect(seller.getByText("Exact location saved", { exact: true })).toHaveCount(0);
});

test("several items prefill shared pickup location and preserve an edited batch on reload @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  await seedLocations(seller);
  await seller.goto("/post/several");
  await uploadAndContinue(seller, 2);
  await expect(seller.getByRole("combobox")).toHaveValue(LATEST);
  await expect(seller.getByText("Exact location saved", { exact: true })).toBeVisible();
  await expect(seller.getByRole("button", { name: "CONTINUE", exact: true })).toBeEnabled();
  await seller.getByRole("combobox").fill("Another pickup location");
  await seller.reload();
  await expect(seller.getByRole("combobox")).toHaveValue("Another pickup location");
  await seller.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Pickup times for your items", exact: true })).toBeVisible();
});

test("previous private pickup locations are not restored for a guest after logout @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "empty");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  await seedLocations(seller);
  await seller.goto("/post");
  await uploadAndContinue(seller);
  await expect(seller.getByRole("combobox")).toHaveValue(LATEST);
  await seller.request.post("/api/auth/logout");
  const response = await seller.goto("/post");
  expect(await response!.text()).not.toContain(LATEST);
  await uploadAndContinue(seller);
  await expect(seller.getByRole("combobox")).toHaveValue("");
  await expect(seller.getByRole("button", { name: "CONTINUE", exact: true })).toBeDisabled();
  const batch = await seller.goto("/post/several");
  expect(await batch!.text()).not.toContain(LATEST);
  await uploadAndContinue(seller, 2);
  await expect(seller.getByRole("combobox")).toHaveValue("");
  await expect(seller.getByRole("button", { name: "CONTINUE", exact: true })).toBeDisabled();
});
