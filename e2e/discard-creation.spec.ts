import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { loadScenario, pageAs } from "./sim";
import { pngPhoto } from "./images";

async function photos(page: Page, count = 1) {
  const photo = await pngPhoto();
  await page.locator('input[type="file"]').first().setInputFiles(Array.from({ length: count }, (_, index) => ({ name: `item-${index}.png`, mimeType: "image/png", buffer: photo })));
  await page.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await expect(page.getByRole("combobox")).toBeVisible();
}
async function toDetails(page: Page) {
  await photos(page);
  await page.getByRole("combobox").fill("A pickup address to discard");
  await page.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Name & description", exact: true })).toBeVisible();
}
async function blankSingle(page: Page) {
  await expect(page.getByRole("heading", { name: "Add photos", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Photo 1", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "CONTINUE", exact: true })).toBeDisabled();
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem("swapcommunity-post-draft") || "null")?.data.photos.length)).toBe(0);
}

test("small discard action clears a single ad and restarts blank even after reload @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "empty");
  const page = await pageAs(browser, "poster", info.project.use.viewport);
  await page.goto("/post");
  await toDetails(page);
  await expect(page.getByTestId("suggestion-status")).toContainText("Suggested from your photo");
  await page.getByPlaceholder(/E\.g\. cardboards/).fill("Discard me");
  await page.getByPlaceholder(/Add important information/).fill("Discarded description");
  await page.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await page.getByRole("button", { name: "13:00–15:00", exact: true }).click();
  await page.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await page.getByLabel("Amount (CAD)", { exact: true }).fill("25");
  const discard = page.getByRole("button", { name: "Discard this ad", exact: true });
  expect((await discard.boundingBox())!.y).toBeGreaterThan((await page.getByRole("button", { name: "CONTINUE", exact: true }).boundingBox())!.y);
  await discard.click();
  await blankSingle(page);
  const data = await page.evaluate(() => JSON.parse(sessionStorage.getItem("swapcommunity-post-draft")!).data);
  expect(data.title).toBe(""); expect(data.description).toBe(""); expect(data.timeSlots).toEqual([]); expect(data.price).toBe(0);
  await page.reload();
  await blankSingle(page);
});

test("a photo suggestion finishing after discard cannot refill the fresh ad @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "empty");
  const page = await pageAs(browser, "poster", info.project.use.viewport);
  let release!: () => void;
  const ready = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/ads/describe", async route => {
    await ready;
    await route.fulfill({ json: { title: "Old suggestion", description: "Old description", size: "M" } });
  });
  await page.goto("/post");
  await toDetails(page);
  await page.getByRole("button", { name: "Discard this ad", exact: true }).click();
  await blankSingle(page);
  release();
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("swapcommunity-post-draft")!).data.title)).toBe("");
});

test("discarding a batch clears every item and returns to empty batch creation @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "empty");
  const page = await pageAs(browser, "poster", info.project.use.viewport);
  await page.goto("/post/several");
  await photos(page, 2);
  await page.getByRole("combobox").fill("Shared pickup to discard");
  await page.getByRole("button", { name: "CONTINUE", exact: true }).click();
  await page.getByRole("button", { name: "13:00–15:00", exact: true }).click();
  await page.getByRole("button", { name: "Discard these ads", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Post several items", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Item 1", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "CONTINUE", exact: true })).toBeDisabled();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("swapcommunity-batch-post-draft")!).items.length)).toBe(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Post several items", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Item 1", exact: true })).toHaveCount(0);
});

test("discarding an account draft from an edit step deletes it and starts a fresh ad @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "empty");
  const page = await pageAs(browser, "poster", info.project.use.viewport);
  await page.goto("/post");
  await toDetails(page);
  await expect(page.getByTestId("suggestion-status")).toContainText("Suggested from your photo");
  const data = await page.evaluate(() => JSON.parse(sessionStorage.getItem("swapcommunity-post-draft")!).data);
  const id = randomUUID();
  expect((await page.request.post("/api/ad-drafts", { data: { items: [{ id, data: { ...data, title: "Saved test draft", timeSlots: ["2026-12-06@14-15"] } }] } })).status()).toBe(201);
  await page.goto(`/post/drafts/${id}`);
  await page.getByRole("button", { name: "Edit photos", exact: true }).click();
  await page.getByRole("button", { name: "Discard this ad", exact: true }).click();
  await expect(page).toHaveURL(/\/post$/);
  await blankSingle(page);
  expect((await page.request.delete(`/api/ad-drafts/${id}`)).status()).toBe(404);
});

test("a browser cleanup failure keeps the current ad and explains the discard failure", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const page = await pageAs(browser, "poster");
  await page.goto("/post");
  await photos(page);
  await page.evaluate(() => { Storage.prototype.removeItem = () => { throw new Error("Storage unavailable"); }; });
  await page.getByRole("button", { name: "Discard this ad", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "We couldn't discard this ad." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Address", exact: true })).toBeVisible();
});
