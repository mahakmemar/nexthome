import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { loadScenario, pageAs } from "./sim";

async function publishPhotos(poster: Page, multiple = true) {
  const photos: string[] = [];
  for (const [width, height] of multiple ? [[600, 1200], [1200, 500]] : [[600, 1200]]) {
    const band = await sharp({ create: { width, height: 30, channels: 3, background: "#ee2222" } }).png().toBuffer();
    const bottom = await sharp({ create: { width, height: 30, channels: 3, background: "#22ee22" } }).png().toBuffer();
    const buffer = await sharp({ create: { width, height, channels: 3, background: "#224488" } })
      .composite([{ input: band, top: 0, left: 0 }, { input: bottom, top: height - 30, left: 0 }]).png().toBuffer();
    const upload = await poster.request.post("/api/uploads", { multipart: { file: { name: "photo.png", mimeType: "image/png", buffer } } });
    expect(upload.status()).toBe(201);
    photos.push((await upload.json()).url);
  }
  const response = await poster.request.post("/api/ads", { data: {
    title: "Tall stroller photo", description: "See the complete stroller.", category: "GIVE_AWAY", subCategory: "Other", size: "M",
    photos, address: "Vancouver", timeSlots: ["2026-12-05@14-15"], price: 0,
  } });
  expect(response.status()).toBe(201);
  return { id: (await response.json()).id as string, photos };
}

async function expectWholePhoto(page: Page) {
  const dialog = page.getByRole("dialog", { name: "Photo viewer", exact: true });
  await expect(dialog).toBeVisible();
  const image = dialog.getByRole("img", { name: "Tall stroller photo", exact: true });
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(image).toHaveCSS("object-fit", "contain");
  const { data, info } = await sharp(await image.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let red = 0, green = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i] > 170 && data[i + 1] < 100 && data[i + 2] < 100) red++;
    if (data[i + 1] > 170 && data[i] < 100 && data[i + 2] < 100) green++;
  }
  // Both edges of a portrait photo must be visible, even in a wide desktop window.
  expect(red, "the top of the original photo is visible").toBeGreaterThan(100);
  expect(green, "the bottom of the original photo is visible").toBeGreaterThan(100);
  const bounds = await dialog.boundingBox();
  const viewport = page.viewportSize()!;
  expect(bounds?.width).toBe(viewport.width);
  expect(bounds?.height).toBe(viewport.height);
}

for (const persona of ["poster", "buyer"] as const) {
  test(`${persona} can open an uncropped full-screen photo and close it with focus restored @desktop`, async ({ browser, request }, testInfo) => {
    await loadScenario(request, "empty");
    const poster = await pageAs(browser, "poster", testInfo.project.use.viewport);
    const { id } = await publishPhotos(poster);
    const viewer = persona === "poster" ? poster : await pageAs(browser, persona, testInfo.project.use.viewport);
    await viewer.goto(`/ads/${id}`);
    const open = viewer.getByRole("button", { name: "View full photo 1 of 2", exact: true });
    await open.click();
    await expectWholePhoto(viewer);
    await expect(viewer.locator("body")).toHaveCSS("overflow", "hidden");
    const dialog = viewer.getByRole("dialog", { name: "Photo viewer" });
    await dialog.getByRole("button", { name: "Close photo viewer", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await expect(open).toBeFocused();
    await expect(viewer.locator("body")).not.toHaveCSS("overflow", "hidden");
    await open.press("Enter");
    await expect(dialog).toBeVisible();
    await viewer.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(open).toBeFocused();
  });
}

test("the viewer opens the selected thumbnail, navigates photos and resets zoom @desktop", async ({ browser, request }, testInfo) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster", testInfo.project.use.viewport);
  const { id, photos } = await publishPhotos(poster);
  await poster.goto(`/ads/${id}`);
  await poster.getByRole("button", { name: "Show photo 2", exact: true }).click();
  await poster.getByRole("button", { name: "View full photo 2 of 2", exact: true }).click();
  const dialog = poster.getByRole("dialog", { name: "Photo viewer" });
  await expect(dialog.getByRole("img")).toHaveAttribute("src", photos[1]);
  await expectWholePhoto(poster);
  await dialog.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Fit image", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => poster.getByTestId("photo-viewport").evaluate(element => element.scrollHeight / element.clientHeight)).toBeCloseTo(2, 1);
  await dialog.getByRole("button", { name: "Fit image", exact: true }).click();
  await expectWholePhoto(poster);
  await dialog.getByRole("button", { name: "Zoom in", exact: true }).click();
  await dialog.getByRole("button", { name: "Next photo", exact: true }).click();
  await expect(dialog.getByRole("status")).toHaveText("Photo 1 of 2");
  await expect(dialog.getByRole("button", { name: "Zoom in", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(dialog.getByRole("img")).toHaveAttribute("src", photos[0]);
  await poster.keyboard.press("ArrowLeft");
  await expect(dialog.getByRole("status")).toHaveText("Photo 2 of 2");
  await poster.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("status")).toHaveText("Photo 1 of 2");
  await dialog.getByRole("button", { name: "Previous photo", exact: true }).click();
  await expect(dialog.getByRole("status")).toHaveText("Photo 2 of 2");
  await dialog.getByRole("button", { name: "Close photo viewer", exact: true }).click();
  await expect(poster.getByRole("button", { name: "Show photo 2", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("a guest can tap or double-click a single photo and leaving the ad restores scrolling @desktop", async ({ page: guest, browser, request }, testInfo) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  const { id } = await publishPhotos(poster, false);
  await guest.goto(`/ads/${id}`);
  const trigger = guest.getByRole("button", { name: "View full photo 1 of 1", exact: true });
  if (testInfo.project.name.startsWith("phone")) await trigger.tap();
  else await trigger.dblclick();
  await expectWholePhoto(guest);
  const dialog = guest.getByRole("dialog", { name: "Photo viewer" });
  await expect(dialog.getByRole("button", { name: "Next photo", exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Previous photo", exact: true })).toHaveCount(0);
  await guest.goto("/ads");
  await expect(guest.locator("body")).not.toHaveCSS("overflow", "hidden");
});
