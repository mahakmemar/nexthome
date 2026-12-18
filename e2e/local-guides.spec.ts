import { expect, test } from "@playwright/test";
import { localLandingPages } from "../src/content/local-landing-pages";

test("six local guides render unique search metadata, useful content and related links @desktop", async ({ page, request }) => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  for (const guide of localLandingPages) {
    const response = await page.goto(`/${guide.slug}`);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(guide.title);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(guide.heading);
    titles.add(await page.title());
    const description = await page.locator('meta[name="description"]').getAttribute("content");
    descriptions.add(description!);
    expect(description).toBe(guide.description);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://theswapcommunity.com/${guide.slug}`);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", `https://theswapcommunity.com/${guide.slug}`);
    await expect(page.getByRole("link", { name: guide.cta, exact: true }).first()).toHaveAttribute("href", "/post");
    await expect(page.getByRole("navigation", { name: "Related local guides" }).getByRole("link")).toHaveCount(5);
    await expect(page.getByRole("heading", { name: guide.localHeading, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "A waitlist for booked items", exact: true })).toBeVisible();
    await expect(page.locator("article")).toContainText("An alert does not reserve the item");
    await expect(page.locator("article")).toContainText("two-hour");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    expect(graph["@graph"][0]["@type"]).toBe("WebPage");
    expect(graph["@graph"][0].url).toBe(`https://theswapcommunity.com/${guide.slug}`);
    const crawler = await request.get(`/${guide.slug}`, { headers: { "user-agent": "facebookexternalhit/1.1" } });
    const head = (await crawler.text()).split("</head>")[0];
    expect(head).toContain(`<title>${guide.title}</title>`);
    expect(head).toContain(`rel="canonical" href="https://theswapcommunity.com/${guide.slug}"`);
  }
  expect(titles.size).toBe(6);
  expect(descriptions.size).toBe(6);
});

test("the sitemap lists the guides and local previews stay out of indexing", async ({ page, request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  for (const guide of localLandingPages) expect(xml).toContain(`<loc>https://theswapcommunity.com/${guide.slug}</loc>`);
  expect(xml).not.toMatch(/\/admin|\/account|\/welcome|\/post|\/designs/);
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Disallow: /");
  await page.goto("/give-away-vancouver");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const missing = await request.get("/nonexistent-local-guide");
  expect(missing.status()).toBe(404);
});
