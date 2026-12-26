import { expect, test } from "@playwright/test";

test("non-search UI pages and their redirects carry noindex without covering public pages", async ({ request }) => {
  for (const path of ["/account", "/account/messages", "/my-ads", "/login", "/login?next=/account", "/signup?next=/my-ads", "/post", "/post/several", "/forgot-password", "/reset-password", "/email-sign-in", "/admin", "/welcome"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.headers()["x-robots-tag"], path).toContain("noindex");
    if (response.status() === 200 && ["/login", "/forgot-password", "/reset-password"].includes(path)) {
      expect(await response.text(), path).toMatch(/<meta name="robots" content="[^"]*noindex/);
    }
  }
  for (const path of ["/", "/ads", "/give-away-vancouver"]) {
    expect((await request.get(path)).headers()["x-robots-tag"], path).toBeUndefined();
  }
});

test("old category URLs return permanent redirects while preserving search and location", async ({ request, baseURL }) => {
  for (const path of ["/", "/ads"]) {
    for (const category of ["Furniture", "Electronics", "Clothes", "Other items", ""]) {
      const query = new URLSearchParams({ category, q: "oak chair", lat: "49.28", lon: "-123.12", place: "Vancouver" });
      const response = await request.get(`${path}?${query}`, { maxRedirects: 0 });
      expect(response.status()).toBe(308);
      const target = new URL(response.headers().location, baseURL);
      expect(target.pathname).toBe(path);
      expect(target.searchParams.has("category")).toBe(false);
      for (const name of ["q", "lat", "lon", "place"]) expect(target.searchParams.get(name)).toBe(query.get(name));
    }
  }
});

test("All ads retains search, has a canonical and contains no category navigation", async ({ page }) => {
  await page.goto("/ads?category=Furniture");
  await expect(page).toHaveURL(/\/ads$/);
  await expect(page.getByRole("heading", { name: "All ads", exact: true })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search ads", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Item categories" })).toHaveCount(0);
  await expect(page.locator('a[href*="category="]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://theswapcommunity.com/ads");
});
