import { expect, test, type Page } from "@playwright/test";
import { loadScenario, pageAs, newPage, BASE_URL } from "./sim";
import { pngPhoto } from "./images";

async function preparedLink(admin: Page, email = "welcome-new@example.invalid", count = 1, address = "123 Test Street") {
  const upload = await admin.request.post("/api/uploads", { multipart: { file: { name: "chair.png", mimeType: "image/png", buffer: await pngPhoto() } } });
  const { url } = await upload.json();
  const response = await admin.request.post("/api/admin/welcome-invites", { headers: { origin: BASE_URL }, data: {
    name: "New Seller", email, items: Array.from({ length: count }, (_, i) => ({ title: `Welcome item ${i + 1}`, description: "Ready for a lovely new home.", photos: [url], address, publicArea: "Vancouver", size: "M", price: 0, priceMode: "charge" })),
  } });
  expect(response.status(), await response.text()).toBe(201);
  return response.json() as Promise<{ url: string; id: string }>;
}

async function review(page: Page, count = 1) {
  await page.getByRole("button", { name: "13:00–15:00", exact: true }).first().click();
  await page.getByLabel(/I confirm these items/).check();
  await page.getByRole("button", { name: count === 1 ? "Publish ad" : `Publish ${count} ads`, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Choose how to publish", exact: true })).toBeVisible();
}
async function socialPublish(page: Page) {
  await expect(page.getByLabel("Email", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continue with email", exact: true })).toHaveCount(0);
  await expect(page.getByText("or use your email", { exact: true })).toHaveCount(0);
  // Provider account resolution is verified in unit tests. Resume the actual UI with
  // an authenticated fixture session rather than contacting real provider accounts.
  await page.request.post("/api/sim/login-as", { data: { persona: "buyer" } });
  await page.goto("/welcome?welcomeSignedIn=1");
}

test("guest reviews unpublished ads before choosing Facebook; no email signup is shown @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster", info.project.use.viewport);
  await admin.goto("/admin/welcome");
  await admin.getByLabel("Guest name", { exact: true }).fill("Morgan");
  await admin.getByLabel("Guest email (optional)", { exact: true }).fill("contact-welcome@example.invalid");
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
  expect(new URL(seller.url()).hash).toBe(new URL(url).hash);
  const copiedLink = await newPage(browser, info.project.use.viewport);
  await copiedLink.goto(seller.url());
  await expect(copiedLink.getByRole("heading", { name: "Welcome, Morgan!" })).toBeVisible();
  await copiedLink.context().close();
  await expect(seller.getByRole("heading", { name: "Choose how to publish", exact: true })).toHaveCount(0);
  await expect(seller.getByLabel("Email", { exact: true })).toHaveCount(0);
  expect((await (await request.get("/api/sim/outbox")).json()).length).toBe(mailBefore);
  expect(await seller.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await review(seller, 2);
  await expect(seller.getByRole("link", { name: "Continue with Google", exact: true })).toHaveCount(0);
  await expect(seller.getByRole("link", { name: "Continue with Facebook", exact: true })).toBeVisible();
  expect((await (await request.get("/api/sim/outbox")).json()).length).toBe(mailBefore);
  await socialPublish(seller);
  await expect(seller.getByRole("heading", { name: "Your ads are published!", exact: true })).toBeVisible();
  await expect(seller.getByRole("heading", { name: "All your ads, one account", exact: true })).toBeVisible();
  await expect(seller.getByRole("button", { name: "Copy ad link", exact: true })).toHaveCount(2);
  expect(await (await seller.request.post("/api/auth/check-email", { data: { email: "contact-welcome@example.invalid" } })).json()).toMatchObject({ exists: false });
  expect(await (await seller.request.post("/api/auth/check-email", { data: { email: "buyer@sim.test" } })).json()).toMatchObject({ exists: true, hasPassword: true });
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
  await seller.getByRole("button", { name: "13:00–15:00", exact: true }).nth(0).click();
  await seller.getByRole("button", { name: "15:00–17:00", exact: true }).nth(1).click();
  await seller.getByLabel(/I confirm these items/).check();
  await seller.getByRole("button", { name: "Publish 2 ads", exact: true }).click();
  await expect(seller.getByRole("link", { name: "Continue with Facebook", exact: true })).toHaveAttribute("href", "/api/auth/facebook/start?next=%2Fwelcome");
  await expect(seller.getByRole("link", { name: "Continue with Google", exact: true })).toHaveCount(0);
  // Provider identity/account resolution is covered for both providers in unit tests.
  // Resume here using a real authenticated fixture session, without contacting Google/Facebook.
  await seller.request.post("/api/sim/login-as", { data: { persona: "buyer" } });
  await seller.goto("/welcome?welcomeSignedIn=1");
  await expect(seller.getByRole("heading", { name: "Your ads are published!", exact: true })).toBeVisible();
  await expect(seller).toHaveURL(invite.url);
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

test("guest can return to review and claim drafts with the selected account", async ({ browser, request }) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  const invite = await preparedLink(admin, "unregistered-contact@example.invalid");
  const seller = await newPage(browser);
  await seller.goto(invite.url);
  await review(seller);
  await seller.getByRole("button", { name: "Back to review", exact: true }).click();
  await expect(seller.getByRole("button", { name: "13:00–15:00", exact: true })).toHaveAttribute("aria-pressed", "true");
  await seller.getByRole("button", { name: "Publish ad", exact: true }).click();
  await socialPublish(seller);
  await expect(seller.getByRole("heading", { name: "Your ad is published!", exact: true })).toBeVisible();
  expect(await (await seller.request.post("/api/auth/check-email", { data: { email: "unregistered-contact@example.invalid" } })).json()).toMatchObject({ exists: false });
  await seller.getByRole("link", { name: "Go to My ads", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Welcome item 1", exact: true })).toBeVisible();
});

test("guest edits one ad before sign-in, keeps the other ad and pickup times, then publishes the saved changes @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  const invite = await preparedLink(admin, "guest-edit-contact@example.invalid", 2);
  const guest = await newPage(browser, info.project.use.viewport);
  await guest.goto(invite.url);
  await guest.getByRole("button", { name: "13:00–15:00", exact: true }).click();
  await guest.getByLabel(/I confirm these items/).check();
  await guest.getByRole("link", { name: "Edit Welcome item 1", exact: true }).click();
  await expect(guest).toHaveURL(/\/welcome\/edit\/[a-f0-9-]+$/);
  await expect(guest.getByRole("heading", { name: "Edit ad", exact: true })).toBeVisible();
  await guest.getByLabel("Title", { exact: true }).fill("Guest edited chair");
  await guest.getByLabel("Description", { exact: true }).fill("A beautiful chair, updated by its owner.");
  await guest.getByLabel("Size", { exact: true }).selectOption("L");
  await guest.getByPlaceholder("Street and number, city", { exact: true }).fill("456 Updated Guest Street");
  await guest.getByLabel("Amount (CAD)", { exact: true }).fill("25");
  await guest.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(guest).toHaveURL(invite.url);
  await expect(guest.getByRole("heading", { name: "Guest edited chair", exact: true })).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Welcome item 2", exact: true })).toBeVisible();
  await expect(guest.getByRole("button", { name: "13:00–15:00", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(guest.getByLabel(/I confirm these items/)).not.toBeChecked();
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "Guest edited chair", exact: true })).toBeVisible();
  expect(await (await guest.request.post("/api/auth/check-email", { data: { email: "guest-edit-contact@example.invalid" } })).json()).toMatchObject({ exists: false });
  await guest.getByLabel(/I confirm these items/).check();
  await guest.getByRole("button", { name: "Publish 2 ads", exact: true }).click();
  await socialPublish(guest);
  await expect(guest.getByRole("heading", { name: "Your ads are published!", exact: true })).toBeVisible();
  const ads = await (await guest.request.get("/api/ads")).json();
  const edited = ads.find((ad: { title: string }) => ad.title === "Guest edited chair");
  expect(edited).toMatchObject({ price: 25, size: "L", address: "456 Updated Guest Street", description: "A beautiful chair, updated by its owner." });
});

test("guest edit cancel keeps the original ad, and draft IDs from another invitation cannot be edited", async ({ browser, request }) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  const first = await preparedLink(admin, "first-edit@example.invalid");
  const other = await preparedLink(admin, "other-edit@example.invalid");
  const guest = await newPage(browser);
  await guest.goto(first.url);
  await guest.getByRole("link", { name: "Edit Welcome item 1", exact: true }).click();
  await guest.getByLabel("Title", { exact: true }).fill("Unsaved guest change");
  await guest.getByRole("link", { name: "Cancel", exact: true }).click();
  await expect(guest.getByRole("heading", { name: "Welcome item 1", exact: true })).toBeVisible();
  const otherPage = await newPage(browser);
  await otherPage.goto(other.url);
  const otherEdit = await otherPage.getByRole("link", { name: "Edit Welcome item 1", exact: true }).getAttribute("href");
  await guest.goto(otherEdit!);
  await expect(guest.getByRole("alert").filter({ hasText: /not part of your welcome link/ })).toBeVisible();
});

test("city-only guest drafts need no email and require an exact address before Facebook sign-in @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  const invite = await preparedLink(admin, "", 1, "");
  const guest = await newPage(browser, info.project.use.viewport);
  await guest.goto(invite.url);
  await guest.getByRole("button", { name: "13:00–15:00", exact: true }).click();
  await guest.getByLabel(/I confirm these items/).check();
  await expect(guest.getByRole("button", { name: "Publish ad", exact: true })).toBeDisabled();
  await expect(guest.getByText(/Exact pickup address needed/)).toBeVisible();
  await guest.getByRole("link", { name: "Edit Welcome item 1", exact: true }).click();
  await guest.getByPlaceholder("Street and number, city", { exact: true }).fill("123 Private Guest Street");
  await guest.getByRole("button", { name: "Save changes", exact: true }).click();
  await guest.getByLabel(/I confirm these items/).check();
  await guest.getByRole("button", { name: "Publish ad", exact: true }).click();
  await expect(guest.getByRole("link", { name: "Continue with Facebook", exact: true })).toBeVisible();
  await expect(guest.getByRole("link", { name: "Continue with Google", exact: true })).toHaveCount(0);
});

test("large welcome bundles show five full ads and remaining thumbnails until Show all is selected @desktop", async ({ browser, request }, info) => {
  await loadScenario(request, "admin-dashboard");
  const admin = await pageAs(browser, "poster");
  const invite = await preparedLink(admin, "", 8);
  const guest = await newPage(browser, info.project.use.viewport);
  await guest.goto(invite.url);
  await expect(guest.getByRole("article")).toHaveCount(5);
  const previews = guest.getByRole("region", { name: "3 more ads", exact: true });
  await expect(previews.getByRole("img")).toHaveCount(3);
  expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(guest.getByRole("heading", { name: "Welcome item 6", exact: true })).toHaveCount(0);
  await expect(guest.getByRole("button", { name: "Publish 8 ads", exact: true })).toBeVisible();
  await guest.getByRole("button", { name: "Show all 8 ads", exact: true }).click();
  await expect(guest.getByRole("article")).toHaveCount(8);
  await expect(guest.getByRole("heading", { name: "Welcome item 6", exact: true })).toBeVisible();
  await expect(previews).toHaveCount(0);
  await expect(guest).toHaveURL(invite.url);
});
