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

async function review(page: Page, count = 1) {
  await page.getByRole("button", { name: "14:00–15:00", exact: true }).first().click();
  await page.getByLabel(/I confirm these items/).check();
  await page.getByRole("button", { name: count === 1 ? "Publish ad" : `Publish ${count} ads`, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Choose how to publish", exact: true })).toBeVisible();
}
async function emailPublish(page: Page, email: string) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  const mail = (await (await page.request.get("/api/sim/outbox")).json()).findLast((mail: { to: string }) => mail.to === email);
  expect(mail).toBeTruthy();
  await page.getByLabel("Sign-in code", { exact: true }).fill(mail.text.match(/code is (\d{6})/)[1]);
  await page.getByRole("button", { name: "Verify and publish", exact: true }).click();
}

test("guest reviews two unpublished ads before choosing email; drafts join the chosen account @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster", info.project.use.viewport);
  await admin.goto("/admin/welcome");
  await admin.getByLabel("Guest name", { exact: true }).fill("Morgan");
  await admin.getByLabel("Guest email", { exact: true }).fill("contact-welcome@example.invalid");
  await admin.getByRole("combobox").fill("123 Test Street");
  const photo = await pngPhoto();
  await admin.locator('input[type="file"]').first().setInputFiles([1, 2].map(i => ({ name: `item-${i}.png`, mimeType: "image/png", buffer: photo })));
  await expect(admin.getByLabel("Title", { exact: true })).toHaveCount(2);
  await admin.getByLabel("Title", { exact: true }).nth(0).fill("Oak chair");
  await admin.getByLabel("Title", { exact: true }).nth(1).fill("Reading lamp");
  await admin.getByRole("button", { name: "Create welcome link", exact: true }).click();
  const url = await admin.getByLabel("Private welcome link").inputValue();
  const seller = await newPage(browser, info.project.use.viewport);
  const mailBefore = (await (await request.get("/api/sim/outbox")).json()).length;
  await seller.goto(url);
  await expect(seller.getByRole("heading", { name: "Welcome, Morgan!" })).toBeVisible();
  expect(new URL(seller.url()).hash).toBe("");
  await expect(seller.getByRole("heading", { name: "Choose how to publish", exact: true })).toHaveCount(0);
  await expect(seller.getByLabel("Email", { exact: true })).toHaveCount(0);
  expect((await (await request.get("/api/sim/outbox")).json()).length).toBe(mailBefore);
  expect(await seller.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await review(seller, 2);
  await expect(seller.getByRole("link", { name: "Continue with Google", exact: true })).toBeVisible();
  await expect(seller.getByRole("link", { name: "Continue with Facebook", exact: true })).toBeVisible();
  expect((await (await request.get("/api/sim/outbox")).json()).length).toBe(mailBefore);
  await emailPublish(seller, "chosen-welcome@example.invalid");
  await expect(seller.getByRole("heading", { name: "Your ads are published!", exact: true })).toBeVisible();
  await expect(seller.getByRole("heading", { name: "All your ads, one account", exact: true })).toBeVisible();
  await expect(seller.getByRole("button", { name: "Copy ad link", exact: true })).toHaveCount(2);
  expect(await (await seller.request.post("/api/auth/check-email", { data: { email: "contact-welcome@example.invalid" } })).json()).toMatchObject({ exists: false });
  expect(await (await seller.request.post("/api/auth/check-email", { data: { email: "chosen-welcome@example.invalid" } })).json()).toMatchObject({ exists: true, hasPassword: false });
  await seller.reload();
  await expect(seller.getByRole("heading", { name: "Your ads are published!", exact: true })).toBeVisible();
  await seller.getByRole("link", { name: "Go to My ads", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Oak chair", exact: true })).toBeVisible();
  await expect(seller.getByRole("heading", { name: "Reading lamp", exact: true })).toBeVisible();
});

test("OAuth return resumes reviewed drafts and separate schedules into the authenticated account @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  const invite = await preparedLink(admin, "guest-contact@example.invalid", 2);
  const seller = await newPage(browser, info.project.use.viewport);
  await seller.goto(invite.url);
  await seller.getByLabel("Use the same times for all ads").uncheck();
  await seller.getByRole("button", { name: "14:00–15:00", exact: true }).nth(0).click();
  await seller.getByRole("button", { name: "15:00–16:00", exact: true }).nth(1).click();
  await seller.getByLabel(/I confirm these items/).check();
  await seller.getByRole("button", { name: "Publish 2 ads", exact: true }).click();
  await expect(seller.getByRole("link", { name: "Continue with Google", exact: true })).toHaveAttribute("href", "/api/auth/google/start?next=%2Fwelcome");
  // Provider identity/account resolution is covered for both providers in unit tests.
  // Resume here using a real authenticated fixture session, without contacting Google/Facebook.
  await seller.request.post("/api/sim/login-as", { data: { persona: "buyer" } });
  await seller.goto("/welcome?welcomeSignedIn=1");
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

test("private previews stay unpublished and a guest cannot publish through the API without an identity", async ({ browser, request }) => {
  await loadScenario(request, "admin-dashboard");
  const guest = await newPage(browser);
  expect((await guest.request.post("/api/admin/welcome-invites", { headers: { origin: BASE_URL }, data: {} })).status()).toBe(404);
  const admin = await pageAs(browser, "poster");
  const invite = await preparedLink(admin);
  const before = (await (await request.get("/api/ads")).json()).length;
  await guest.goto(invite.url);
  await expect(guest.getByRole("heading", { name: "Welcome, New Seller!", exact: true })).toBeVisible();
  const access = await guest.evaluate(() => JSON.parse(sessionStorage.getItem("swap-welcome-access")!));
  expect((await guest.request.post("/api/welcome/publish", { headers: { origin: BASE_URL }, data: { ...access, timeSlots: [["2026-12-06@14-15"]], confirmed: true } })).status()).toBe(401);
  expect((await (await request.get("/api/ads")).json()).length).toBe(before);
  await admin.request.post("/api/admin/welcome-invites", { headers: { origin: BASE_URL }, data: { action: "revoke", id: invite.id } });
  await guest.reload();
  await expect(guest.getByRole("alert").filter({ hasText: /no longer available/ })).toBeVisible();
});

test("guest may claim drafts with an existing email account, keeping one account and returning to review", async ({ browser, request }) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  const invite = await preparedLink(admin, "unregistered-contact@example.invalid");
  const seller = await newPage(browser);
  await seller.goto(invite.url);
  await review(seller);
  await seller.getByRole("button", { name: "Back to review", exact: true }).click();
  await expect(seller.getByRole("button", { name: "14:00–15:00", exact: true })).toHaveAttribute("aria-pressed", "true");
  await seller.getByRole("button", { name: "Publish ad", exact: true }).click();
  await emailPublish(seller, "buyer@sim.test");
  await expect(seller.getByRole("heading", { name: "Your ad is published!", exact: true })).toBeVisible();
  expect(await (await seller.request.post("/api/auth/check-email", { data: { email: "unregistered-contact@example.invalid" } })).json()).toMatchObject({ exists: false });
  await seller.getByRole("link", { name: "Go to My ads", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Welcome item 1", exact: true })).toBeVisible();
});
