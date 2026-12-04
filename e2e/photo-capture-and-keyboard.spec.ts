import { expect, test } from "@playwright/test";
import { keyboardInset } from "../src/lib/keyboard-inset";
import { loadScenario, pageAs } from "./sim";
import { pngPhoto } from "./images";

test.beforeEach(async ({ request }) => {
  await loadScenario(request, "empty");
});

test("on a phone, Take a photo opens the camera and the picture is added", async ({ browser }) => {
  // A touch screen, so the phone's own camera is used instead of the webcam window.
  const context = await browser.newContext({ baseURL: "http://localhost:3000", viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
  await context.request.post("/api/sim/login-as", { data: { persona: "poster" } });
  const page = await context.newPage();
  await page.goto("/post");

  await expect(page.getByRole("button", { name: "Take a photo" })).toBeVisible();
  await expect(page.getByText("Choose photos from your files")).toBeVisible();
  const camera = page.getByTestId("camera-input");
  await expect(camera).toHaveAttribute("capture", "environment");
  await expect(camera).toHaveAttribute("accept", "image/*");

  // Whatever the camera app hands back is added like any other photo.
  await camera.setInputFiles({ name: "IMG_0001.png", mimeType: "image/png", buffer: await pngPhoto() });
  await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "CONTINUE" })).toBeEnabled();
});

test("on a laptop, Take a photo shows the webcam and Take photo adds the picture", async ({ browser }) => {
  // A mouse and keyboard computer, whatever device the test project pretends to be.
  const context = await browser.newContext({
    baseURL: "http://localhost:3000",
    viewport: { width: 1280, height: 800 },
    hasTouch: false,
    isMobile: false,
  });
  await context.request.post("/api/sim/login-as", { data: { persona: "poster" } });
  const poster = await context.newPage();
  await poster.goto("/post");

  await poster.getByRole("button", { name: "Take a photo" }).click();
  const dialog = poster.getByRole("dialog", { name: "Take a photo" });
  await expect(dialog).toBeVisible();
  const shoot = dialog.getByRole("button", { name: "Take photo" });
  await expect(shoot).toBeEnabled(); // enabled once the camera is showing a picture
  await shoot.click();

  await expect(dialog).toHaveCount(0);
  await expect(poster.getByRole("img", { name: "Photo 1" })).toBeVisible();
  // It can be cancelled too.
  await poster.getByRole("button", { name: "Take a photo" }).click();
  await poster.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(poster.getByRole("dialog")).toHaveCount(0);
});

test("keyboardInset ignores small changes and measures what the keyboard covers", () => {
  expect(keyboardInset(800, 800, 0)).toBe(0); // no keyboard
  expect(keyboardInset(800, 740, 0)).toBe(0); // the address bar moving, not a keyboard
  expect(keyboardInset(800, 480, 0)).toBe(320); // keyboard open
  expect(keyboardInset(800, 480, 40)).toBe(280); // the page scrolled inside the visible area
});

test("the Continue button rides above the keyboard and drops back when it closes", async ({ browser }) => {
  const poster = await pageAs(browser, "poster", { width: 412, height: 800 });
  // A pretend visual viewport: tests can shrink it the way a phone's keyboard does.
  await poster.addInitScript(() => {
    class FakeViewport extends EventTarget {
      height = window.innerHeight;
      offsetTop = 0;
    }
    const vv = new FakeViewport();
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    (window as unknown as { __vv: FakeViewport }).__vv = vv;
  });
  await poster.goto("/post");
  await poster.locator('input[type="file"]').first().setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await pngPhoto() });
  const bar = poster.getByTestId("fixed-bar");
  await expect(bar).toBeVisible();
  const bottomEdge = async () => (await bar.boundingBox().then((b) => (b ? b.y + b.height : 0)))!;
  const resting = await bottomEdge();
  expect(resting).toBeLessThanOrEqual(800 - 56 + 1); // above the bottom tabs

  const keyboard = 320;
  await poster.evaluate((h) => {
    const vv = (window as unknown as { __vv: EventTarget & { height: number } }).__vv;
    vv.height = window.innerHeight - h;
    vv.dispatchEvent(new Event("resize"));
  }, keyboard);
  await expect.poll(bottomEdge).toBeLessThanOrEqual(800 - keyboard + 1); // nothing is below the keyboard line
  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeVisible();

  await poster.evaluate(() => {
    const vv = (window as unknown as { __vv: EventTarget & { height: number } }).__vv;
    vv.height = window.innerHeight;
    vv.dispatchEvent(new Event("resize"));
  });
  await expect.poll(bottomEdge).toBeCloseTo(resting, 0);
});
