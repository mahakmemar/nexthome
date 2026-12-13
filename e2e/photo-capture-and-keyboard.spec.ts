import { expect, test } from "@playwright/test";
import { keyboardInset } from "../src/lib/keyboard-inset";
import { INITIAL_WIZARD_DATA, POST_DRAFT_KEY } from "../src/lib/wizard";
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

test("Continue follows the form while typing without covering the address field or help text", async ({ browser }) => {
  const poster = await pageAs(browser, "poster", { width: 412, height: 800 });
  // A pretend visual viewport: tests can shrink it the way a phone's keyboard does.
  await poster.addInitScript(({ key, data }) => {
    class FakeViewport extends EventTarget {
      height = window.innerHeight;
      offsetTop = 0;
    }
    const vv = new FakeViewport();
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    (window as unknown as { __vv: FakeViewport }).__vv = vv;
    window.sessionStorage.setItem(key, JSON.stringify({ step: "address", data }));
  }, { key: POST_DRAFT_KEY, data: { ...INITIAL_WIZARD_DATA, publicArea: "Burnaby" } });
  await poster.goto("/post");
  const bar = poster.getByTestId("fixed-bar");
  const button = poster.getByRole("button", { name: "CONTINUE", exact: true });
  const area = poster.getByLabel("Public area (neighborhood or city)");
  const help = poster.getByText("This area is public.", { exact: false });
  await expect(bar).toBeVisible();
  await expect(bar).toHaveCSS("position", "fixed");
  await expect(bar).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(button).toBeDisabled();
  await expect(button).toHaveCSS("opacity", "1");
  const bottomEdge = async () => (await bar.boundingBox().then((b) => (b ? b.y + b.height : 0)))!;
  const resting = await bottomEdge();
  expect(resting).toBeLessThanOrEqual(800 - 56 + 1); // above the bottom tabs

  await area.focus();
  const keyboard = 320;
  await poster.evaluate((h) => {
    const vv = (window as unknown as { __vv: EventTarget & { height: number } }).__vv;
    vv.height = window.innerHeight - h;
    vv.dispatchEvent(new Event("resize"));
  }, keyboard);
  await expect(bar).toHaveCSS("position", "static");
  const [areaBounds, helpBounds, buttonBounds] = await Promise.all([area.boundingBox(), help.boundingBox(), button.boundingBox()]);
  expect(buttonBounds!.y).toBeGreaterThanOrEqual(helpBounds!.y + helpBounds!.height);
  expect(buttonBounds!.y).toBeGreaterThanOrEqual(areaBounds!.y + areaBounds!.height);
  expect(buttonBounds!.width).toBeCloseTo(areaBounds!.width, 0);
  // A phone may pan its visual viewport to keep the focused field in view.
  await poster.evaluate(() => {
    const vv = (window as unknown as { __vv: EventTarget & { offsetTop: number } }).__vv;
    vv.offsetTop = 320;
    vv.dispatchEvent(new Event("scroll"));
  });
  await expect(bar).toHaveCSS("position", "static");
  // A public area alone does not replace the required private pickup address.
  await poster.getByRole("combobox").fill("800 Robson Street, Vancouver");
  await expect(button).toBeEnabled();
  await button.click();
  await expect(poster.getByRole("heading", { name: "Name & description", exact: true })).toBeVisible();

  await poster.evaluate(() => {
    const vv = (window as unknown as { __vv: EventTarget & { height: number; offsetTop: number } }).__vv;
    vv.height = window.innerHeight;
    vv.offsetTop = 0;
    vv.dispatchEvent(new Event("resize"));
  });
  await expect(bar).toHaveCSS("position", "fixed");
  await expect.poll(bottomEdge).toBeCloseTo(resting, 0);
});
