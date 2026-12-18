import { openAdminTables } from "./admin-helpers";
import { expect, test, type Page } from "@playwright/test";
import { BASE_URL, loadScenario, pageAs, newPage, setClock } from "./sim";
import { pngPhoto } from "./images";

async function createLink(admin: Page, email = "guest-tracking@example.invalid") {
  const upload = await admin.request.post("/api/uploads", { multipart: { file: { name: "item.png", mimeType: "image/png", buffer: await pngPhoto() } } });
  const { url } = await upload.json();
  const result = await admin.request.post("/api/admin/welcome-invites", { headers: { origin: BASE_URL }, data: { name: "Tracked guest", email, items: ["Guest oak chair", "Guest reading lamp"].map(title => ({ title, description: "Prepared privately for a new home.", photos: [url], address: "123 Private Guest Street", size: "M", price: 0, priceMode: "charge" })) } });
  expect(result.status(), await result.text()).toBe(201);
  return result.json() as Promise<{ id: string; url: string }>;
}
function section(page: Page) { return page.locator("#guest-welcome-links"); }
function row(page: Page, email = "guest-tracking@example.invalid") {
  return section(page).getByRole("table").getByRole("row").filter({ hasText: email });
}

test("Admin lists guest links and every prepared ad, records guest openings and excludes Admin previews @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster", info.project.use.viewport);
  const invite = await createLink(admin);
  await admin.addInitScript(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (value: string) => { (window as Window & { copiedWelcomeLink?: string }).copiedWelcomeLink = value; } } }));
  await admin.goto("/admin");
  await openAdminTables(admin);
  await expect(section(admin).getByRole("heading", { name: "Guest users & welcome links", exact: true })).toBeVisible();
  await expect(row(admin)).toContainText("No recorded opens");
  await expect(row(admin)).toContainText("Guest · Unpublished");
  await expect(row(admin)).toContainText("Guest oak chair");
  await expect(row(admin)).toContainText("Guest reading lamp");
  await row(admin).getByText("Guest oak chair", { exact: true }).click();
  await expect(row(admin).locator("details").filter({ hasText: "Guest oak chair" }).getByText("Pickup: 123 Private Guest Street", { exact: true })).toBeVisible();
  await row(admin).getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(row(admin).getByLabel("Welcome link for Tracked guest", { exact: true })).toHaveValue(invite.url);
  await expect.poll(() => admin.evaluate(() => (window as Window & { copiedWelcomeLink?: string }).copiedWelcomeLink)).toBe(invite.url);
  const popup = admin.waitForEvent("popup");
  await row(admin).getByRole("link", { name: "Open link", exact: true }).click();
  const preview = await popup;
  await expect(preview.getByRole("heading", { name: "Welcome, Tracked guest!", exact: true })).toBeVisible();
  await preview.close();
  await admin.reload();
  await openAdminTables(admin);
  await expect(row(admin)).toContainText("No recorded opens");
  const guest = await newPage(browser, info.project.use.viewport);
  // Fetching the landing HTML/prefetching does not count as opening the guest ads.
  await guest.request.get("/welcome");
  await admin.reload();
  await openAdminTables(admin);
  await expect(row(admin)).toContainText("No recorded opens");
  await guest.goto(invite.url);
  await expect(guest.getByRole("heading", { name: "Welcome, Tracked guest!", exact: true })).toBeVisible();
  await admin.reload();
  await openAdminTables(admin);
  await expect(row(admin).getByText("Opened", { exact: true })).toBeVisible();
  const firstTimes = await row(admin).locator("time").evaluateAll(times => times.slice(0, 2).map(time => time.getAttribute("datetime")));
  await setClock(request, "2026-12-05T09:05", false);
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "Welcome, Tracked guest!", exact: true })).toBeVisible();
  await admin.reload();
  await openAdminTables(admin);
  const laterTimes = await row(admin).locator("time").evaluateAll(times => times.slice(0, 2).map(time => time.getAttribute("datetime")));
  expect(laterTimes[0]).toBe(firstTimes[0]);
  expect(new Date(laterTimes[1]!).getTime()).toBeGreaterThan(new Date(firstTimes[1]!).getTime());
  await guest.request.post("/api/sim/login-as", { data: { persona: "buyer" } });
  const access = await guest.evaluate(() => JSON.parse(sessionStorage.getItem("swap-welcome-access")!));
  const published = await guest.request.post("/api/welcome/publish", { headers: { origin: BASE_URL }, data: { ...access, timeSlots: [["2026-12-06@14-15"], ["2026-12-06@15-16"]], confirmed: true } });
  expect(published.status(), await published.text()).toBe(200);
  await admin.reload();
  await openAdminTables(admin);
  await expect(row(admin)).toContainText("Published");
  await expect(row(admin)).toContainText("Linked account: Bea Buyer");
  await expect(row(admin).getByRole("link", { name: "View published ad", exact: true })).toHaveCount(2);
  expect(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("guest link section is private and a revoked link cannot register an opening", async ({ browser, request }) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  const invite = await createLink(admin, "revoked-tracking@example.invalid");
  const outsider = await newPage(browser);
  expect((await outsider.request.post("/api/admin/welcome-invites", { headers: { origin: BASE_URL }, data: { action: "link", id: invite.id } })).status()).toBe(404);
  expect((await admin.request.post("/api/admin/welcome-invites", { headers: { origin: "https://untrusted.invalid" }, data: { action: "link", id: invite.id } })).status()).toBe(403);
  await admin.request.post("/api/admin/welcome-invites", { headers: { origin: BASE_URL }, data: { action: "revoke", id: invite.id } });
  const guest = await newPage(browser);
  await guest.goto(invite.url);
  await expect(guest.getByRole("alert").filter({ hasText: /no longer available/ })).toBeVisible();
  await admin.goto("/admin");
  await openAdminTables(admin);
  await expect(row(admin, "revoked-tracking@example.invalid")).toContainText("Revoked");
  await expect(row(admin, "revoked-tracking@example.invalid").getByRole("button", { name: "Copy link", exact: true })).toHaveCount(0);
  await expect(row(admin, "revoked-tracking@example.invalid")).toContainText("No recorded opens");
  const buyer = await pageAs(browser, "buyer");
  expect((await buyer.goto("/admin"))?.status()).toBe(404);
  expect(await buyer.content()).not.toContain("revoked-tracking@example.invalid");
  await guest.goto("/admin");
  await expect(guest).toHaveURL(/\/login/);
  expect(await guest.content()).not.toContain("revoked-tracking@example.invalid");
});
