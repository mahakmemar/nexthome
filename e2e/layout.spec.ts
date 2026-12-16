import { expect, test } from "@playwright/test";

test("browser tabs use the available width and adapt navigation on resize @desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/ads");
  const width = async () => (await page.locator(".app-shell").boundingBox())?.width;
  const main = page.getByRole("navigation", { name: "Main", exact: true });
  await expect.poll(width).toBe(1200);
  await expect(main.getByRole("link", { name: "SwapCommunity", exact: true })).toBeVisible();

  for (const viewport of [800, 768, 600, 393]) {
    await page.setViewportSize({ width: viewport, height: 900 });
    await expect.poll(width).toBe(viewport);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(main.getByRole("link", { name: "SwapCommunity", exact: true })).toHaveCount(viewport >= 768 ? 1 : 0);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(width).toBe(1200);
  await expect(main.getByRole("link", { name: "SwapCommunity", exact: true })).toBeVisible();

  await expect(main.locator('a[href^="/post"]')).toHaveCount(1);
  await main.getByRole("link", { name: "Post advertisement", exact: true }).click();
  await expect(page).toHaveURL(/\/post$/);
  await expect(page.getByRole("navigation", { name: "Posting mode", exact: true })).toBeVisible();
  await expect(main.getByRole("link", { name: "Post advertisement", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("fixed-bar")).toHaveCSS("position", "static");
  await page.setViewportSize({ width: 600, height: 900 });
  await expect(page.getByTestId("fixed-bar")).toHaveCSS("position", "fixed");
  await expect.poll(async () => (await page.getByTestId("fixed-bar").boundingBox())?.width).toBe(600);
});

test("Home Screen launches keep the app layout and bottom tabs on wide screens @desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await page.goto("/post");
  await expect.poll(async () => (await page.locator(".app-shell").boundingBox())?.width).toBe(480);
  const main = page.getByRole("navigation", { name: "Main", exact: true });
  await expect(main.getByRole("link", { name: "SwapCommunity", exact: true })).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Post an ad", exact: true })).toBeVisible();
  await expect(page.getByTestId("fixed-bar")).toHaveCSS("position", "fixed");
  await expect.poll(async () => (await page.getByTestId("fixed-bar").boundingBox())?.width).toBe(480);
  await page.setViewportSize({ width: 393, height: 900 });
  await expect.poll(async () => (await page.locator(".app-shell").boundingBox())?.width).toBe(393);
});

test("standalone display changes switch between app and browser layouts without reloading @desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    const media = original("(display-mode: standalone)");
    let standalone = true;
    Object.defineProperty(media, "matches", { get: () => standalone });
    window.matchMedia = query => query === "(display-mode: standalone)" ? media : original(query);
    (window as unknown as { setStandalone: (value: boolean) => void }).setStandalone = value => {
      standalone = value;
      media.dispatchEvent(new Event("change"));
    };
  });
  const ready = page.waitForResponse(response => response.url().endsWith("/api/notifications"));
  await page.goto("/ads");
  await ready;
  const width = async () => (await page.locator(".app-shell").boundingBox())?.width;
  await expect.poll(width).toBe(480);
  await page.evaluate(() => (window as unknown as { setStandalone: (value: boolean) => void }).setStandalone(false));
  await expect.poll(width).toBe(1200);
  await expect(page.getByRole("navigation", { name: "Main", exact: true }).getByRole("link", { name: "SwapCommunity", exact: true })).toBeVisible();
  await page.evaluate(() => (window as unknown as { setStandalone: (value: boolean) => void }).setStandalone(true));
  await expect.poll(width).toBe(480);
});
