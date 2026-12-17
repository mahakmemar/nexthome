import { expect, test } from "@playwright/test";
import { loadScenario } from "./sim";

const LABEL = "Share SwapCommunity with your friends";
const PUBLIC_URL = "https://theswapcommunity.com/";

test.beforeEach(async ({ request }) => { await loadScenario(request, "empty"); });

test("the invitation stays off regular browser pages at both phone and desktop widths @desktop", async ({ page }) => {
  for (const width of [393, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("button", { name: LABEL, exact: true })).toHaveCount(0);
    await expect(page.locator('aside[aria-label="Share SwapCommunity"]')).toBeHidden();
  }
});

test("installed app shares the canonical homepage and cancellation does not copy a link @desktop", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => { (window as unknown as { shared: ShareData }).shared = data; } });
  });
  await page.goto("/account?token=private-test-token");
  const share = page.getByRole("button", { name: LABEL, exact: true });
  await expect(share).toBeVisible();
  await share.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared?: ShareData }).shared?.url)).toBe(PUBLIC_URL);
  expect(await page.evaluate(() => (window as unknown as { shared: ShareData }).shared.title)).toBe("SwapCommunity");
  await expect(page.getByRole("status")).toHaveText("Thanks for sharing SwapCommunity!");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: async () => { throw new DOMException("Cancelled", "AbortError"); } });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { (window as unknown as { copied: boolean }).copied = true; } } });
  });
  await share.click();
  await expect(share).toBeEnabled();
  expect(await page.evaluate(() => (window as unknown as { copied?: boolean }).copied)).toBeUndefined();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/Link copied/)).toHaveCount(0);
});

test("without native sharing the installed app copies the public link @desktop", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => { (window as unknown as { copied: string }).copied = text; } } });
  });
  await page.goto("/ads?private=should-not-be-shared");
  await page.getByRole("button", { name: LABEL, exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { copied?: string }).copied)).toBe(PUBLIC_URL);
  await expect(page.getByRole("status")).toHaveText("Link copied. Share it with your friends.");
});

test("sharing and clipboard denial show a selectable link instead of losing the action @desktop", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    Object.defineProperty(navigator, "share", { configurable: true, value: async () => { throw new DOMException("Denied", "NotAllowedError"); } });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("Clipboard unavailable"); } } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: LABEL, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Share SwapCommunity", exact: true });
  await expect(dialog).toBeVisible();
  const input = dialog.getByLabel("SwapCommunity link", { exact: true });
  await expect(input).toHaveValue(PUBLIC_URL);
  await input.click();
  expect(await input.evaluate(node => (node as HTMLInputElement).selectionEnd! - (node as HTMLInputElement).selectionStart!)).toBe(PUBLIC_URL.length);
  await dialog.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(dialog.getByRole("status")).toHaveText("Select the link above to copy it.");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
