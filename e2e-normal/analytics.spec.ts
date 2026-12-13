import { expect, test, type BrowserContext, type Page } from "@playwright/test";

test.use({ serviceWorkers: "block" });
test.afterEach(async ({ context }) => { await context.unrouteAll({ behavior: "wait" }); });

// Use the production origin but serve the local test build. Stub the Google
// script so these checks never send traffic to the real Analytics property.
async function productionSite(context: BrowserContext, baseURL = "http://localhost:3000") {
  await context.route("https://theswapcommunity.com/**", async route => {
    const source = new URL(route.request().url());
    const response = await route.fetch({ url: `${baseURL}${source.pathname}${source.search}` });
    await route.fulfill({ response });
  });
  await context.route("https://www.googletagmanager.com/**", route => route.fulfill({ contentType: "application/javascript", body: "/* Google tag stub: no events sent. */" }));
}
async function commands(page: Page) {
  return page.evaluate(() => ((window as Window & { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []).map(command => Array.from(command)));
}

test("Google Analytics queues one safe page view per public route and excludes private pages", async ({ page, context, baseURL }) => {
  await productionSite(context, baseURL);
  await page.goto("https://theswapcommunity.com/?q=private@example.test#secret");
  await expect.poll(async () => (await commands(page)).filter(command => command[0] === "event").length).toBe(1);
  let queued = await commands(page);
  expect(queued.find(command => command[0] === "set")?.[1]).toMatchObject({ send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
  expect(queued.find(command => command[0] === "config")).toEqual(["config", "G-BCTXGYZPM4", { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false }]);
  expect(queued.find(command => command[0] === "event")).toEqual(["event", "page_view", { send_to: "G-BCTXGYZPM4", page_location: "https://theswapcommunity.com/", page_title: "SwapCommunity", page_referrer: "" }]);
  expect(JSON.stringify(queued)).not.toContain("private@example.test");
  expect(JSON.stringify(queued)).not.toContain("#secret");
  await expect(page.locator('script[src*="googletagmanager.com/gtag/js"]')).toHaveCount(1);
  await page.evaluate(() => history.pushState(null, "", "/?q=another-private-value"));
  expect((await commands(page)).filter(command => command[0] === "event")).toHaveLength(1);
  // Use a real Next Link to exercise app-router transitions without reloading.
  await page.getByRole("link", { name: "Ads", exact: true }).first().click();
  await expect(page).toHaveURL("https://theswapcommunity.com/ads");
  await expect.poll(async () => (await commands(page)).filter(command => command[0] === "event").length).toBe(2);
  queued = await commands(page);
  expect(queued.filter(command => command[0] === "event").at(-1)?.[2]).toMatchObject({ page_location: "https://theswapcommunity.com/ads", page_referrer: "https://theswapcommunity.com/" });
  await page.getByRole("link", { name: "Account", exact: true }).first().click();
  await expect(page).toHaveURL("https://theswapcommunity.com/account");
  await expect.poll(() => page.evaluate(() => (window as unknown as Record<string, unknown>)["ga-disable-G-BCTXGYZPM4"])).toBe(true);
  expect((await commands(page)).filter(command => command[0] === "event")).toHaveLength(2);
  await page.goto("https://theswapcommunity.com/login?next=/admin");
  expect((await commands(page)).filter(command => command[0] === "event")).toHaveLength(0);
  await expect(page.locator('script[src*="googletagmanager.com/gtag/js"]')).toHaveCount(0);
});

test("local development origins and browser privacy signals do not load the Google tag", async ({ page, context, baseURL }) => {
  await page.goto("/");
  expect(await commands(page)).toHaveLength(0);
  await expect(page.locator('script[src*="googletagmanager.com/gtag/js"]')).toHaveCount(0);
  await productionSite(context, baseURL);
  await context.addInitScript(() => Object.defineProperty(navigator, "doNotTrack", { value: "1", configurable: true }));
  await page.goto("https://theswapcommunity.com/");
  expect(await commands(page)).toHaveLength(0);
  await expect(page.locator('script[src*="googletagmanager.com/gtag/js"]')).toHaveCount(0);
});
