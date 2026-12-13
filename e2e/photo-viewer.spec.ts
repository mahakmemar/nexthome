import { expect, test, type CDPSession, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { loadScenario, pageAs } from "./sim";

async function publishPhotos(poster: Page, count = 2) {
  const photos: string[] = [];
  for (const [width, height] of [[600, 1200], [1200, 500], [800, 800]].slice(0, count)) {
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

const touchSessions = new WeakMap<Page, CDPSession>();

async function swipe(page: Page, target: Locator, dx: number, dy = 0, cancel = false) {
  await target.scrollIntoViewIfNeeded();
  const bounds = (await target.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  // Keep the input session alive so Chrome can finish processing each gesture.
  let session = touchSessions.get(page);
  if (!session) {
    session = await page.context().newCDPSession(page);
    touchSessions.set(page, session);
  }
  if (!cancel) {
    await session.send("Input.synthesizeScrollGesture", { x, y, xDistance: dx, yDistance: dy, gestureSourceType: "touch", preventFling: true, speed: 600 });
    return;
  }
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 0 }] });
  for (let step = 1; step <= 6; step++) {
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx * step / 6, y: y + dy * step / 6, id: 0 }] });
  }
  await session.send("Input.dispatchTouchEvent", { type: cancel ? "touchCancel" : "touchEnd", touchPoints: [] });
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

test("the viewer opens the selected thumbnail and navigates fitted photos @desktop", async ({ browser, request }, testInfo) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster", testInfo.project.use.viewport);
  const { id, photos } = await publishPhotos(poster);
  await poster.goto(`/ads/${id}`);
  await poster.getByRole("button", { name: "Show photo 2", exact: true }).click();
  await poster.getByRole("button", { name: "View full photo 2 of 2", exact: true }).click();
  const dialog = poster.getByRole("dialog", { name: "Photo viewer" });
  await expect(dialog.getByRole("img")).toHaveAttribute("src", photos[1]);
  await expectWholePhoto(poster);
  await dialog.getByRole("button", { name: "Next photo", exact: true }).click();
  await expect(dialog.getByRole("status")).toHaveText("Photo 1 of 2");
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
  const { id } = await publishPhotos(poster, 1);
  await guest.goto(`/ads/${id}`);
  const trigger = guest.getByRole("button", { name: "View full photo 1 of 1", exact: true });
  if (testInfo.project.name.startsWith("phone")) await trigger.tap();
  else await trigger.dblclick();
  await expectWholePhoto(guest);
  const dialog = guest.getByRole("dialog", { name: "Photo viewer" });
  await expect(dialog.getByRole("button", { name: "Next photo", exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Previous photo", exact: true })).toHaveCount(0);
  await swipe(guest, guest.getByTestId("photo-viewport"), -120);
  await expect(dialog.getByRole("status")).toHaveText("Photo 1 of 1");
  await guest.goto("/ads");
  await expect(guest.locator("body")).not.toHaveCSS("overflow", "hidden");
});

test("swiping listing photos moves both ways and wraps without opening the viewer", async ({ page, browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  const { id } = await publishPhotos(poster, 3);
  await page.goto(`/ads/${id}`);
  const photo = page.getByRole("button", { name: /View full photo/ });
  for (const [dx, expected] of [[-120, 2], [-120, 3], [-120, 1], [120, 3]]) {
    await swipe(page, photo, dx);
    await expect(photo).toHaveAccessibleName(`View full photo ${expected} of 3`);
    await expect(page.getByRole("button", { name: `Show photo ${expected}`, exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("dialog", { name: "Photo viewer" })).not.toBeVisible();
  }
  // A regular tap after swiping still opens the selected photo.
  await photo.tap();
  await expect(page.getByRole("dialog", { name: "Photo viewer" }).getByRole("status")).toHaveText("Photo 3 of 3");
});

test("full-screen swipes navigate while short, vertical and cancelled gestures keep the photo", async ({ page, browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  const { id, photos } = await publishPhotos(poster, 3);
  await page.goto(`/ads/${id}`);
  await page.getByRole("button", { name: "View full photo 1 of 3", exact: true }).tap();
  const dialog = page.getByRole("dialog", { name: "Photo viewer" });
  const viewport = page.getByTestId("photo-viewport");
  for (const [dx, expected] of [[-120, 2], [120, 1], [120, 3], [-120, 1]]) {
    await swipe(page, viewport, dx);
    await expect(dialog.getByRole("status")).toHaveText(`Photo ${expected} of 3`);
    await expect(dialog.getByRole("img")).toHaveAttribute("src", photos[expected - 1]);
  }
  await swipe(page, viewport, -20);
  await expect(dialog.getByRole("status")).toHaveText("Photo 1 of 3");
  await swipe(page, viewport, -60, 120);
  await expect(dialog.getByRole("status")).toHaveText("Photo 1 of 3");
  await swipe(page, viewport, -120, 0, true);
  await expect(dialog.getByRole("status")).toHaveText("Photo 1 of 3");
  await swipe(page, viewport, -120);
  await expect(dialog.getByRole("status")).toHaveText("Photo 2 of 3");
  await dialog.getByRole("button", { name: "Close photo viewer", exact: true }).tap();
  await expect(page.getByRole("button", { name: "Show photo 2", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("photos follow the finger, reveal preloaded neighbors and slide back after a short drag", async ({ page, browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  const { id } = await publishPhotos(poster, 3);
  await page.goto(`/ads/${id}`);
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url()));

  for (const fullScreen of [false, true]) {
    const surface = fullScreen ? page.getByTestId("photo-viewport") : page.getByRole("button", { name: /View full photo/ });
    if (fullScreen) await page.getByRole("button", { name: /View full photo/ }).tap();
    await surface.scrollIntoViewIfNeeded();
    const track = page.getByTestId(fullScreen ? "full-photo-track" : "preview-photo-track");
    // Full-size neighbors must be downloaded before the person starts swiping.
    await expect.poll(() => track.locator("img").evaluateAll(images => images.every(image => {
      const img = image as HTMLImageElement;
      return img.complete && img.naturalWidth > 0;
    }))).toBe(true);
    const neighborUrl = await track.locator("img").last().evaluate((image: HTMLImageElement) => image.currentSrc);
    const image = surface.getByRole("img", { name: "Tall stroller photo", exact: true });
    const initial = (await image.boundingBox())!;
    const bounds = (await surface.boundingBox())!;
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    const session = touchSessions.get(page) ?? await page.context().newCDPSession(page);
    touchSessions.set(page, session);
    const beginDrag = async (distance: number) => {
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 0 }] });
      for (let step = 1; step <= 4; step++) {
        await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - distance * step / 4, y, id: 0 }] });
      }
    };

    await beginDrag(20);
    await expect.poll(async () => (await image.boundingBox())!.x).toBeCloseTo(initial.x - 20, 0);
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(async () => (await image.boundingBox())!.x).toBeCloseTo(initial.x, 0);

    const beforeSwipe = requests.length;
    await beginDrag(100);
    await expect.poll(async () => (await image.boundingBox())!.x).toBeCloseTo(initial.x - 100, 0);
    const neighbor = (await track.locator("img").last().boundingBox())!;
    expect(neighbor.x).toBeLessThan(bounds.x + bounds.width);
    // The selected photo changes only when the release animation finishes.
    await expect(page.getByRole("button", { name: "Show photo 1", exact: true })).toHaveAttribute("aria-pressed", "true");
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.getByRole("button", { name: "Show photo 2", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await image.boundingBox())!.x).toBeCloseTo(initial.x, 0);
    expect(await image.evaluate((img: HTMLImageElement) => img.currentSrc)).toBe(neighborUrl);
    expect(requests.slice(beforeSwipe)).not.toContain(neighborUrl);

    if (fullScreen) await page.getByRole("button", { name: "Close photo viewer", exact: true }).click();
    await page.getByRole("button", { name: "Show photo 1", exact: true }).click();
  }
});

test("reduced motion still switches photos without a slide animation", async ({ page, browser, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  const { id } = await publishPhotos(poster, 3);
  await page.goto(`/ads/${id}`);
  await page.getByRole("button", { name: /View full photo/ }).tap();
  await page.getByRole("button", { name: "Next photo", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Photo 2 of 3");
  await expect(page.getByTestId("full-photo-track")).toHaveCSS("transition-duration", "0s");
});
