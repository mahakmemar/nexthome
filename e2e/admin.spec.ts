import { expect, test, type Page } from "@playwright/test";
import { loadScenario, newPage, pageAs, setClock, SIM_PASSWORD } from "./sim";

function metric(page: Page, label: string) {
  return page.locator("dl > div").filter({ has: page.getByText(label, { exact: true }) }).locator("dd");
}

async function view(page: Page, id: string) {
  const response = page.waitForResponse(r => r.url().endsWith(`/api/ads/${id}/view`) && r.request().method() === "POST");
  await page.goto(`/ads/${id}`);
  expect((await response).status()).toBe(204);
}

test("only administrators can access dashboard data and the account link @desktop", async ({ browser, request }) => {
  await loadScenario(request, "admin-dashboard");
  const visitor = await newPage(browser);
  await visitor.goto("/admin");
  await expect(visitor).toHaveURL(/\/login\?next=/);
  await expect(visitor.getByRole("heading", { name: "Admin dashboard" })).toHaveCount(0);
  await expect(visitor.getByRole("heading", { name: "Google Analytics", exact: true })).toHaveCount(0);
  await expect(visitor.getByRole("table", { name: "Guest browser fingerprints and ad visits" })).toHaveCount(0);
  const buyer = await pageAs(browser, "buyer");
  expect((await buyer.goto("/admin"))?.status()).toBe(404);
  await expect(buyer.getByRole("heading", { name: "Google Analytics", exact: true })).toHaveCount(0);
  await expect(buyer.getByText("poster@sim.test")).toHaveCount(0);
  await expect(buyer.getByRole("table", { name: "Guest browser fingerprints and ad visits" })).toHaveCount(0);
  await buyer.goto("/account");
  await expect(buyer.getByRole("link", { name: "Admin dashboard" })).toHaveCount(0);
  const admin = await pageAs(browser, "poster");
  await admin.goto("/account");
  await admin.getByRole("link", { name: "Admin dashboard" }).click();
  await expect(admin.getByRole("heading", { name: "Admin dashboard" })).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Google Analytics", exact: true })).toBeVisible();
  await expect(admin.getByText("Google Analytics is disabled in simulate mode.", { exact: false })).toBeVisible();
  await admin.getByRole("navigation", { name: "Google Analytics date range" }).getByRole("link", { name: "7 days", exact: true }).click();
  await expect(admin).toHaveURL(/analyticsDays=7/);
  await expect(admin.getByRole("navigation", { name: "Google Analytics date range" }).getByRole("link", { name: "7 days", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(metric(admin, "Total users")).toHaveText("4");
  await expect(metric(admin, "Users with a recorded sign-in")).toHaveText("2");
  await expect(metric(admin, "Total ads")).toHaveText("3");
  await expect(admin.getByText("No guest browsers have viewed ads yet.", { exact: true })).toBeVisible();
  const users = admin.getByRole("table", { name: "Users, posted ads and sign-in activity" });
  await expect(users.getByRole("row").filter({ hasText: "poster@sim.test" }).getByRole("link", { name: "View 2 ads by Pat Poster" })).toBeVisible();
  const allAds = admin.getByRole("table", { name: "Ads, their owners and audience" });
  const bookedAd = allAds.getByRole("row").filter({ hasText: "Admin sample bookshelf" });
  await expect(bookedAd).toContainText("Bea Buyer");
  await expect(bookedAd).toContainText("buyer@sim.test");
  await expect(bookedAd).toContainText("Today 10:00–11:00");
  await expect(allAds.getByRole("row").filter({ hasText: "Admin sample desk" })).toContainText("Not booked");
  await users.getByRole("link", { name: "View 1 ads by Bea Buyer" }).click();
  await expect(admin).toHaveURL(/analyticsDays=7/);
  await expect(admin.getByRole("heading", { name: "Ads by Bea Buyer" })).toBeVisible();
  const ads = admin.getByRole("table", { name: "Ads, their owners and audience" });
  await expect(ads.getByRole("link", { name: "Buyer sample lamp" })).toBeVisible();
  await expect(ads.getByRole("link", { name: "Admin sample desk" })).toHaveCount(0);
  await expect(ads.getByText("Completed", { exact: true })).toBeVisible();
  await admin.getByRole("link", { name: "Clear filters" }).click();
  await admin.getByLabel("Search users or ads").fill("poster@sim.test");
  await admin.getByRole("button", { name: "Search", exact: true }).click();
  await expect(users.getByRole("row")).toHaveCount(2);
  await expect(ads.getByRole("row")).toHaveCount(3);
  await expect(ads.getByText("Booked", { exact: true })).toBeVisible();
});

test("guest views count once per browser and ad while signed-in repeats and owner exclusion are preserved @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  await view(admin, ads.open);
  const buyer = await pageAs(browser, "buyer");
  await view(buyer, ads.open);
  const otherDevice = await pageAs(browser, "buyer");
  await view(otherDevice, ads.open);
  const guest = await newPage(browser);
  await view(guest, ads.open);
  await view(guest, ads.open);
  await view(guest, ads.open);
  const tab = await guest.context().newPage();
  await view(tab, ads.open);
  const repeatRequests = await Promise.all(Array.from({ length: 3 }, () => guest.request.post(`/api/ads/${ads.open}/view`, { headers: { origin: "http://localhost:3000" } })));
  for (const response of repeatRequests) expect(response.status()).toBe(204);
  await admin.goto("/admin");
  await expect(metric(admin, "Ad views")).toHaveText("3");
  await expect(metric(admin, "Signed-in ad viewers")).toHaveText("1");
  await expect(metric(admin, "Unique guest browsers viewing ads")).toHaveText("1");
  const row = admin.getByRole("table", { name: "Ads, their owners and audience" }).getByRole("row").filter({ hasText: "Admin sample desk" });
  await expect(row.getByRole("cell").nth(2)).toHaveText("3");
  await expect(row.getByRole("cell").nth(3)).toHaveText("1");
  await expect(row.getByRole("cell").nth(4)).toHaveText("1");
  const fingerprints = admin.getByRole("table", { name: "Guest browser fingerprints and ad visits" });
  await expect(fingerprints.locator("tbody tr")).toHaveCount(1);
  const fingerprint = await fingerprints.locator("tbody code").innerText();
  expect(fingerprint).toMatch(/^[a-f0-9]{64}$/);
  const visitorCookie = (await guest.context().cookies()).find(cookie => cookie.name === "ad_visitor")!;
  expect(fingerprint).not.toContain(visitorCookie.value);
  await expect(fingerprints.locator("tbody tr").getByRole("link")).toHaveText("1 ad");
  expect((await buyer.goto(`/admin?browser=${fingerprint}`))?.status()).toBe(404);
  await expect(buyer.getByRole("table", { name: "Guest browser fingerprints and ad visits" })).toHaveCount(0);
  expect((await buyer.goto("/admin"))?.status()).toBe(404);
  expect(await buyer.content()).not.toContain(fingerprint);
  expect((await request.post(`/api/ads/${ads.open}/view`, { headers: { origin: "https://untrusted.invalid" } })).status()).toBe(403);
  expect((await request.post("/api/ads/does-not-exist/view", { headers: { origin: "http://localhost:3000" } })).status()).toBe(404);
  await admin.reload();
  await expect(metric(admin, "Ad views")).toHaveText("3");
  const anotherBrowser = await newPage(browser);
  await view(anotherBrowser, ads.open);
  await admin.reload();
  await expect(metric(admin, "Ad views")).toHaveText("4");
  await expect(metric(admin, "Unique guest browsers viewing ads")).toHaveText("2");
  await expect(row.getByRole("cell").nth(4)).toHaveText("2");
  await expect(fingerprints.locator("tbody tr")).toHaveCount(2);
  await setClock(request, "2026-12-05T09:05", false);
  await view(guest, ads.booked);
  await view(guest, ads.booked);
  await admin.reload();
  await expect(metric(admin, "Ad views")).toHaveText("5");
  await expect(metric(admin, "Unique guest browsers viewing ads")).toHaveText("2");
  await expect(row.getByRole("cell").nth(2)).toHaveText("4");
  const guestRow = fingerprints.locator("tbody tr").filter({ hasText: fingerprint });
  await expect(guestRow.getByRole("link")).toHaveText("2 ads");
  const times = await guestRow.locator("time").evaluateAll(elements => elements.map(element => element.getAttribute("datetime")!));
  expect(new Date(times[1]).getTime()).toBeGreaterThan(new Date(times[0]).getTime());
  await guestRow.getByRole("link").click();
  await expect(admin.getByRole("heading", { name: "Ads viewed by guest browser", exact: true })).toBeVisible();
  await expect(row).toBeVisible();
  const adTable = admin.getByRole("table", { name: "Ads, their owners and audience" });
  await expect(adTable.getByRole("link", { name: "Admin sample bookshelf", exact: true })).toBeVisible();
  await expect(adTable.getByRole("link", { name: "Buyer sample lamp", exact: true })).toHaveCount(0);
  await expect(adTable.locator("tbody tr")).toHaveCount(2);
  await expect(fingerprints.locator("tbody tr")).toHaveCount(2);
});

test("successful logins are counted and signup cannot grant administrator access", async ({ browser, request }) => {
  await loadScenario(request, "admin-dashboard");
  const buyer = await newPage(browser);
  const login = (password: string) => buyer.request.post("/api/auth/login", { data: { email: "buyer@sim.test", password } });
  expect((await login("wrong-password")).status()).toBe(401);
  expect((await login(SIM_PASSWORD)).status()).toBe(200);
  expect((await login(SIM_PASSWORD)).status()).toBe(200);
  const signup = await buyer.request.post("/api/auth/signup", { data: {
    email: "not-an-admin@example.test", password: "long-enough-password", repeatPassword: "long-enough-password", isAdmin: true,
  } });
  expect(signup.status()).toBe(201);
  expect((await buyer.goto("/admin"))?.status()).toBe(404);
  const admin = await pageAs(browser, "poster");
  await admin.goto("/admin");
  await expect(metric(admin, "Total users")).toHaveText("5");
  await expect(metric(admin, "Users signed in in the last 24 hours")).toHaveText("3");
  const row = admin.getByRole("table", { name: "Users, posted ads and sign-in activity" }).getByRole("row").filter({ hasText: "buyer@sim.test" });
  await expect(row.getByRole("cell").nth(1)).toHaveText("2");
  await expect(row.getByRole("cell").nth(2)).not.toHaveText("No recorded sign-in");
  const ads = await (await request.get("/api/ads")).json();
  for (const ad of ads) for (const user of [ad.poster, ad.claimedBy].filter(Boolean)) {
    expect(Object.keys(user).sort()).toEqual(["id", "name"]);
  }
});

test("user pagination preserves search and does not skip or duplicate users", async ({ browser, request }) => {
  await loadScenario(request, "admin-dashboard");
  const visitor = await newPage(browser);
  for (let i = 0; i < 26; i++) {
    const response = await visitor.request.post("/api/auth/signup", { data: { email: `pagination-${String(i).padStart(2, "0")}@example.test`, password: "long-enough-password", repeatPassword: "long-enough-password" } });
    expect(response.status()).toBe(201);
  }
  const admin = await pageAs(browser, "poster");
  await admin.goto("/admin?q=pagination-");
  const users = admin.getByRole("table", { name: "Users, posted ads and sign-in activity" });
  await expect(users.getByRole("row")).toHaveCount(26);
  const firstPage = await users.locator("tbody th").allTextContents();
  await admin.getByRole("navigation", { name: "users pages" }).getByRole("link", { name: "Next" }).click();
  await expect(admin).toHaveURL(/q=pagination-/);
  await expect(users.getByRole("row")).toHaveCount(2);
  expect(firstPage).not.toContain(await users.locator("tbody th").textContent());
});
