import { expect, test, type Page } from "@playwright/test";
import { loadScenario, pageAs, newPage, BASE_URL } from "./sim";
import { pngPhoto } from "./images";

async function preparedLink(admin: Page, email = "welcome-new@example.invalid", count = 1) {
  const upload = await admin.request.post("/api/uploads", { multipart: { file: { name: "chair.png", mimeType: "image/png", buffer: await pngPhoto() } } });
  const { url } = await upload.json();
  const response = await admin.request.post("/api/admin/welcome-invites", { headers: { origin: BASE_URL }, data: {
    name: "New Seller", email, items: Array.from({ length: count }, (_, i) => ({ title: `Welcome item ${i + 1}`, description: "Ready for a lovely new home.", photos: [url], address: "123 Test Street", publicArea: "Vancouver", size: "M", price: 0, priceMode: "charge" })),
  } });
  expect(response.status(), await response.text()).toBe(201);
  return response.json() as Promise<{ url: string; id: string }>;
}

test("Admin prepares two ads and the welcome seller publishes shared pickup times without a password @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster", info.project.use.viewport);
  await admin.goto("/admin/welcome");
  await admin.getByLabel("Seller name", { exact: true }).fill("Morgan");
  await admin.getByLabel("Seller email", { exact: true }).fill("morgan-welcome@example.invalid");
  await admin.getByRole("combobox").fill("123 Test Street");
  const photo = await pngPhoto();
  await admin.locator('input[type="file"]').first().setInputFiles([1, 2].map(i => ({ name: `item-${i}.png`, mimeType: "image/png", buffer: photo })));
  await expect(admin.getByLabel("Title", { exact: true })).toHaveCount(2);
  await admin.getByLabel("Title", { exact: true }).nth(0).fill("Oak chair");
  await admin.getByLabel("Title", { exact: true }).nth(1).fill("Reading lamp");
  await admin.getByLabel("Description", { exact: true }).nth(0).fill("A beautiful chair for your home.");
  await admin.getByRole("button", { name: "Create welcome link", exact: true }).click();
  const url = await admin.getByLabel("Private welcome link").inputValue();
  expect(url).toMatch(/\/welcome#[a-f0-9]{64}$/);
  const seller = await newPage(browser, info.project.use.viewport);
  await seller.goto(url);
  await expect(seller.getByRole("heading", { name: "Welcome, Morgan!" })).toBeVisible();
  expect(new URL(seller.url()).hash).toBe("");
  await expect(seller.getByRole("heading", { name: "Oak chair", exact: true })).toBeVisible();
  await expect(seller.getByRole("heading", { name: "Reading lamp", exact: true })).toBeVisible();
  await expect(seller.getByRole("button", { name: "Publish 2 ads", exact: true })).toBeDisabled();
  expect(await seller.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await seller.getByRole("button", { name: "14:00–15:00", exact: true }).click();
  await seller.getByLabel(/I confirm these items/).check();
  await seller.getByRole("button", { name: "Publish 2 ads", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Your ads are published!", exact: true })).toBeVisible();
  await expect(seller.getByRole("button", { name: "Copy ad link", exact: true })).toHaveCount(2);
  await expect(seller.getByRole("button", { name: "Connect Google", exact: true })).toBeVisible();
  await expect(seller.getByRole("button", { name: "Connect Facebook", exact: true })).toBeVisible();
  await seller.reload();
  await expect(seller.getByRole("heading", { name: "Your ads are published!", exact: true })).toBeVisible();
  await seller.getByRole("link", { name: "Set a password", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Set a password", exact: true })).toBeVisible();
  const outbox = await (await request.get("/api/sim/outbox")).json();
  expect(JSON.stringify(outbox)).not.toContain("morgan-welcome@example.invalid");
});

test("seller can choose different pickup times and a second browser cannot reuse the published link @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  const invite = await preparedLink(admin, "separate-times@example.invalid", 2);
  const seller = await newPage(browser, info.project.use.viewport);
  await seller.goto(invite.url);
  await seller.getByLabel("Use the same times for all ads").uncheck();
  await seller.getByRole("button", { name: "14:00–15:00", exact: true }).nth(0).click();
  await seller.getByRole("button", { name: "15:00–16:00", exact: true }).nth(1).click();
  await seller.getByLabel(/I confirm these items/).check();
  await seller.getByRole("button", { name: "Publish 2 ads", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Your ads are published!", exact: true })).toBeVisible();
  const ads = (await (await seller.request.get("/api/ads")).json()).filter((ad: { title: string }) => ad.title.startsWith("Welcome item"));
  expect(ads).toHaveLength(2);
  expect(new Set(ads.map((ad: { timeSlots: string }) => ad.timeSlots)).size).toBe(2);
  const second = await newPage(browser);
  await second.goto(invite.url);
  await expect(second.getByRole("alert").filter({ hasText: /already been published/ })).toBeVisible();
  await seller.request.post("/api/auth/logout");
  await seller.reload();
  await expect(seller.getByRole("alert").filter({ hasText: /already been published/ })).toBeVisible();
});

test("private preview and revoked invitations never publish; non-admin creation is blocked", async ({ browser, request }) => {
  await loadScenario(request, "admin-dashboard");
  const guest = await newPage(browser);
  expect((await guest.request.post("/api/admin/welcome-invites", { headers: { origin: BASE_URL }, data: {} })).status()).toBe(404);
  const admin = await pageAs(browser, "poster");
  const invite = await preparedLink(admin);
  const before = (await (await request.get("/api/ads")).json()).length;
  await guest.goto(invite.url);
  await expect(guest.getByRole("heading", { name: "Welcome, New Seller!", exact: true })).toBeVisible();
  expect((await (await request.get("/api/ads")).json()).length).toBe(before);
  await admin.request.post("/api/admin/welcome-invites", { headers: { origin: BASE_URL }, data: { action: "revoke", id: invite.id } });
  await guest.reload();
  await expect(guest.getByRole("alert").filter({ hasText: /no longer available/ })).toBeVisible();
  expect((await (await request.get("/api/ads")).json()).length).toBe(before);
});

test("an existing email requires sign-in and keeps its account and ad ownership", async ({ browser, request }) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  const invite = await preparedLink(admin, "buyer@sim.test");
  const seller = await newPage(browser);
  await seller.goto(invite.url);
  await seller.getByRole("button", { name: "14:00–15:00", exact: true }).click();
  await seller.getByLabel(/I confirm these items/).check();
  await seller.getByRole("button", { name: "Publish ad", exact: true }).click();
  await expect(seller.getByRole("alert").filter({ hasText: /account already uses this email/ })).toBeVisible();
  await seller.request.post("/api/sim/login-as", { data: { persona: "buyer" } });
  await seller.reload();
  await expect(seller.getByRole("button", { name: "14:00–15:00", exact: true })).toHaveAttribute("aria-pressed", "true");
  await seller.getByLabel(/I confirm these items/).check();
  await seller.getByRole("button", { name: "Publish ad", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Your ad is published!", exact: true })).toBeVisible();
  await seller.getByRole("link", { name: "Go to My ads", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Welcome item 1", exact: true })).toBeVisible();
});
