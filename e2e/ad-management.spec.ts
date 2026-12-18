import { expect, test, type Page } from "@playwright/test";
import { choosePickupTime, showPickupTime, loadScenario, newPage, pageAs, setClock } from "./sim";
import { pngPhoto } from "./images";
import { randomUUID } from "node:crypto";

async function editData(page: Page, id: string) {
  const ad = await (await page.request.get(`/api/ads/${id}`)).json();
  return { action: "edit", title: ad.title, description: ad.description, price: Math.abs(ad.price), priceMode: ad.price < 0 ? "pay" : "charge",
    photos: JSON.parse(ad.photos), timeSlots: JSON.parse(ad.timeSlots), expectedVersion: ad.contentVersion };
}

test("editing shows saved times selected, opens their date and supports thirty pickup choices @desktop", async ({ browser, request }, info) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  const original = ["2026-12-17@09-11", "2026-12-18@15-17"];
  expect((await seller.request.patch(`/api/ads/${ads.open}`, { data: { timeSlots: original } })).status()).toBe(200);
  await seller.goto(`/ads/${ads.open}/edit`);
  const selected = seller.getByRole("group", { name: "Selected pick-up times", exact: true });
  const dates = seller.getByRole("group", { name: "Pick a date", exact: true });
  await expect(selected.getByRole("button")).toHaveCount(2);
  await expect(dates.getByRole("button", { pressed: true })).toContainText("17");
  const dateBounds = await dates.getByRole("button", { pressed: true }).boundingBox();
  const stripBounds = await dates.boundingBox();
  expect(dateBounds!.x).toBeGreaterThanOrEqual(stripBounds!.x);
  expect(dateBounds!.x + dateBounds!.width).toBeLessThanOrEqual(stripBounds!.x + stripBounds!.width + 1);
  expect((await selected.boundingBox())!.y).toBeLessThan(stripBounds!.y);
  const savedChoice = seller.getByRole("button", { name: "09:00–11:00", exact: true });
  await expect(savedChoice).toHaveAttribute("aria-pressed", "true");
  await savedChoice.click();
  await expect(savedChoice).toHaveAttribute("aria-pressed", "false");
  await seller.getByRole("button", { name: "11:00–13:00", exact: true }).click();
  await seller.getByRole("link", { name: "Cancel", exact: true }).click();
  expect(JSON.parse((await (await seller.request.get(`/api/ads/${ads.open}`)).json()).timeSlots)).toEqual(original);
  await seller.getByRole("link", { name: "Edit ad", exact: true }).click();
  await expect(savedChoice).toHaveAttribute("aria-pressed", "true");
  await expect(seller.getByRole("button", { name: "11:00–13:00", exact: true })).toHaveAttribute("aria-pressed", "false");
  await savedChoice.click();
  await seller.getByRole("button", { name: "11:00–13:00", exact: true }).click();
  await seller.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${ads.open}$`));
  const saved = await (await seller.request.get(`/api/ads/${ads.open}`)).json();
  expect(JSON.parse(saved.timeSlots).sort()).toEqual(["2026-12-17@11-13", "2026-12-18@15-17"]);

  const thirtySlots = Array.from({ length: 30 }, (_, i) => {
    const hour = 7 + (i % 8) * 2;
    return `2026-12-${15 + Math.floor(i / 8)}@${String(hour).padStart(2, "0")}-${String(hour + 2).padStart(2, "0")}`;
  });
  const update = await seller.request.patch(`/api/ads/${ads.open}`, { data: { ...await editData(seller, ads.open), timeSlots: thirtySlots } });
  expect(update.status()).toBe(200);
  await seller.goto(`/ads/${ads.open}/edit`);
  await expect(selected.getByRole("button")).toHaveCount(30);
  await expect(seller.getByText("30/30 selected")).toBeVisible();
  await dates.getByRole("button").nth(8).click(); // 13 Dec has no selected slots.
  const extra = seller.getByRole("button", { name: "13:00–15:00", exact: true });
  await expect(extra).toBeDisabled();
  await selected.getByRole("button").first().click();
  await expect(extra).toBeEnabled();
  await extra.click();
  await seller.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${ads.open}$`));
  const overflow = await seller.request.patch(`/api/ads/${ads.open}`, { data: { ...await editData(seller, ads.open), timeSlots: [...thirtySlots, "2026-12-13@17-19"] } });
  expect(overflow.status()).toBe(400);
  expect((await overflow.json()).error).toBe("You can offer up to 30 time slots");
  const final = await (await seller.request.get(`/api/ads/${ads.open}`)).json();
  expect(JSON.parse(final.timeSlots)).toHaveLength(30);
});

test("expired saved times are hidden while future times stay preselected @desktop", async ({ browser, request }, info) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  await setClock(request, "2026-12-06T09:00");
  await seller.goto(`/ads/${ads.open}/edit`);
  await expect(seller.getByRole("status").filter({ hasText: "Expired pick-up times are excluded" })).toBeVisible();
  await expect(seller.getByText("Sat 5 Dec 14:00–15:00", { exact: false })).toHaveCount(0);
  const selected = seller.getByRole("group", { name: "Selected pick-up times", exact: true });
  await expect(selected.getByRole("button")).toHaveCount(2);
  await expect(selected.getByRole("button", { name: "Remove Today 10:00–11:00", exact: true })).toBeVisible();
  await expect(seller.getByRole("button", { name: "09:00–11:00", exact: true })).toHaveAttribute("aria-pressed", "false");
  await seller.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${ads.open}$`));
  const saved = await (await seller.request.get(`/api/ads/${ads.open}`)).json();
  expect(JSON.parse(saved.timeSlots)).toEqual(["2026-12-06@10-11", "2026-12-07@16-17"]);
});

test("seller edits title, description, price and photos without replacing the ad @desktop", async ({ browser, request }, info) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster", info.project.use.viewport);
  await seller.goto(`/ads/${ads.open}`);
  await seller.getByRole("link", { name: "Edit ad", exact: true }).click();
  await seller.getByLabel("Title", { exact: true }).fill("Updated desk");
  await seller.getByLabel("Description", { exact: true }).fill("New measurements and details.");
  await seller.locator("#photo-input").setInputFiles({ name: "replacement.png", mimeType: "image/png", buffer: await pngPhoto("#114499") });
  await expect(seller.getByRole("img", { name: "Photo 2", exact: true })).toBeVisible();
  await seller.getByRole("button", { name: "Make cover", exact: true }).click();
  await seller.getByRole("button", { name: "Remove photo 2", exact: true }).click();
  await seller.getByRole("radio", { name: "I pay for pick-up", exact: true }).check();
  await seller.getByLabel("Amount (CAD)", { exact: true }).fill("12.75");
  await seller.getByRole("button", { name: "15:00–17:00", exact: true }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${ads.open}/edit$`));
  await seller.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${ads.open}$`));
  await expect(seller.getByRole("heading", { name: "Updated desk", exact: true })).toBeVisible();
  const ad = await (await seller.request.get(`/api/ads/${ads.open}`)).json();
  expect(ad.price).toBe(-12.75); expect(ad.total).toBe(-12.75);
  expect(ad.description).toBe("New measurements and details.");
  expect(JSON.parse(ad.photos)).toHaveLength(1);
  expect(JSON.parse(ad.photos)[0]).not.toContain("00000000510a");
  expect(JSON.parse(ad.timeSlots)).toContain("2026-12-05@15-17");
  expect(ad.contentVersion).toBe(1);
  await seller.goto("/my-ads");
  await expect(seller.getByRole("link", { name: /Updated desk Posted by/ })).toBeVisible();
});

test("pause hides the ad from browsing and direct buyer links, and resume restores it @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  const guest = await newPage(browser);
  await seller.goto(`/ads/${ads.open}`);
  await seller.getByRole("button", { name: "Pause ad", exact: true }).click();
  await expect(seller.getByRole("button", { name: "Resume ad", exact: true })).toBeVisible();
  expect((await buyer.goto(`/ads/${ads.open}`))?.status()).toBe(404);
  expect((await guest.request.get(`/api/ads/${ads.open}`)).status()).toBe(404);
  expect((await buyer.request.post(`/api/ads/${ads.open}/pick-up`, { data: { slot: "2026-12-05@14-15" } })).status()).toBe(409);
  const publicAds = await (await request.get("/api/ads")).json();
  expect(publicAds.some((ad: { id: string }) => ad.id === ads.open)).toBe(false);
  for (const path of ["/", "/ads"]) {
    await guest.goto(path);
    await expect(guest.locator(`a[href="/ads/${ads.open}"]`)).toHaveCount(0);
  }
  await seller.goto("/my-ads");
  await expect(seller.getByText("Paused", { exact: true })).toBeVisible();
  await expect(seller.getByRole("button", { name: "Share on Facebook", exact: true })).toHaveCount(0);
  await seller.getByRole("button", { name: "Resume ad", exact: true }).click();
  await expect(seller.getByRole("button", { name: "Pause ad", exact: true })).toBeVisible();
  await buyer.goto(`/ads/${ads.open}`);
  await showPickupTime(buyer, "14:00–15:00");
  await expect(buyer.getByRole("radio", { name: "14:00–15:00", exact: true })).toBeVisible();
  const resumed = await (await seller.request.get(`/api/ads/${ads.open}`)).json();
  expect(resumed.isPaused).toBe(false);
  expect(resumed.contentVersion).toBe(2);
});

test("resuming an expired ad restores its listing, removes old times and prompts for new ones @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  expect((await seller.request.patch(`/api/ads/${ads.open}`, { data: { action: "pause", expectedVersion: 0 } })).status()).toBe(200);
  await setClock(request, "2026-12-09T09:00");
  await seller.goto(`/ads/${ads.open}`);
  await seller.getByRole("button", { name: "Resume ad", exact: true }).click();
  await expect(seller.getByRole("status").filter({ hasText: "Add new pick-up times so buyers can book it" })).toBeVisible();
  const resumed = await (await seller.request.get(`/api/ads/${ads.open}`)).json();
  expect(resumed.isPaused).toBe(false);
  expect(JSON.parse(resumed.timeSlots)).toEqual([]);
  expect((await (await request.get("/api/ads")).json()).some((ad: { id: string }) => ad.id === ads.open)).toBe(true);
  const buyer = await pageAs(browser, "buyer");
  await buyer.goto(`/ads/${ads.open}`);
  await expect(buyer.getByRole("button", { name: "PICK UP", exact: true })).toBeDisabled();
  await seller.getByRole("link", { name: "Edit ad", exact: true }).click();
  await expect(seller.getByRole("button", { name: "Save changes", exact: true })).toBeDisabled();
  await expect(seller.getByRole("group", { name: "Selected pick-up times", exact: true })).toHaveCount(0);
  await seller.getByRole("link", { name: "Cancel", exact: true }).click();
  expect(JSON.parse((await (await seller.request.get(`/api/ads/${ads.open}`)).json()).timeSlots)).toEqual([]);
  await seller.getByRole("link", { name: "Edit ad", exact: true }).click();
  await seller.getByRole("button", { name: "13:00–15:00", exact: true }).click();
  await seller.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${ads.open}$`));
  const edited = await (await seller.request.get(`/api/ads/${ads.open}`)).json();
  expect(edited.isPaused).toBe(false);
  expect(JSON.parse(edited.timeSlots)).toEqual(["2026-12-09@13-15"]);
  await expect(seller.getByRole("button", { name: "Pause ad", exact: true })).toBeVisible();
});

test("resuming drops only expired times and keeps valid previous selections @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.goto(`/ads/${ads.open}`);
  await seller.getByRole("button", { name: "Pause ad", exact: true }).click();
  await expect(seller.getByRole("button", { name: "Resume ad", exact: true })).toBeVisible();
  await setClock(request, "2026-12-06T09:00");
  await seller.reload();
  await seller.getByRole("button", { name: "Resume ad", exact: true }).click();
  await expect(seller.getByRole("status").filter({ hasText: "remaining times are still selected" })).toBeVisible();
  const ad = await (await seller.request.get(`/api/ads/${ads.open}`)).json();
  expect(ad.isPaused).toBe(false);
  expect(JSON.parse(ad.timeSlots)).toEqual(["2026-12-06@10-11", "2026-12-07@16-17"]);
  await seller.getByRole("link", { name: "Edit ad", exact: true }).click();
  await expect(seller.getByRole("group", { name: "Selected pick-up times" }).getByRole("button")).toHaveCount(2);
});

test("only the seller can edit or relist, and booked details cannot change", async ({ browser, request }) => {
  const { ads, users } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  const path = `/api/ads/${ads.open}`;
  const data = await editData(seller, ads.open);
  expect((await request.patch(path, { data })).status()).toBe(401);
  expect((await buyer.request.patch(path, { data })).status()).toBe(403);
  expect((await buyer.goto(`/ads/${ads.open}/edit`))?.status()).toBe(404);
  for (const change of [{ title: "" }, { price: -1 }, { price: 1.001 }, { photos: [] }, { photos: ["https://example.com/photo.png"] }, { timeSlots: [] }, { priceMode: "pay", price: 0 }]) {
    expect((await seller.request.patch(path, { data: { ...data, ...change } })).status()).toBe(400);
  }
  expect((await seller.request.patch(path, { data: { ...data, posterId: users.buyer, status: "COMPLETED", isPaused: true } })).status()).toBe(200);
  const edited = await (await seller.request.get(path)).json();
  expect(edited.posterId).toBe(users.poster); expect(edited.status).toBe("ACTIVE"); expect(edited.isPaused).toBe(false);
  expect((await seller.request.patch(`/api/ads/${ads.dated}`, { data: { action: "pause", expectedVersion: 0 } })).status()).toBe(409);
  expect((await seller.request.patch(`/api/ads/${ads.dated}`, { data })).status()).toBe(409);
  await seller.goto(`/ads/${ads.dated}/edit`);
  await expect(seller.getByText("This ad is booked.", { exact: false })).toBeVisible();
  await expect(seller.getByRole("button", { name: "Save changes" })).toHaveCount(0);
});

test("relisting a completed ad creates a fresh listing and preserves the original @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "flaky-buyer");
  const seller = await pageAs(browser, "poster");
  const original = await (await seller.request.get(`/api/ads/${ads.past1}`)).json();
  await seller.goto("/my-ads");
  const card = seller.getByRole("link", { name: /Past pick-up 1 Posted by/ }).locator("..");
  await card.getByRole("link", { name: "Relist ad", exact: true }).click();
  await expect(seller.getByLabel("Title", { exact: true })).toHaveValue("Past pick-up 1");
  await expect(seller.getByRole("button", { name: "Publish again", exact: true })).toBeDisabled();
  await seller.getByRole("button", { name: "13:00–15:00", exact: true }).click();
  await seller.getByRole("button", { name: "Publish again", exact: true }).click();
  await expect(seller).toHaveURL(/\/ads\/[^/]+$/);
  const id = new URL(seller.url()).pathname.split("/").pop()!;
  expect(id).not.toBe(ads.past1);
  const fresh = await (await seller.request.get(`/api/ads/${id}`)).json();
  expect(fresh.status).toBe("ACTIVE"); expect(fresh.isPaused).toBe(false);
  expect(fresh.claimedById).toBeNull(); expect(fresh.claimedAt).toBeNull(); expect(fresh.claimedSlot).toBeNull(); expect(fresh.onTheWayAt).toBeNull();
  expect(fresh.photos).toBe(original.photos); expect(fresh.posterId).toBe(original.posterId);
  expect(JSON.parse(fresh.timeSlots)).toEqual(["2026-12-05@13-15"]);
  expect(await (await seller.request.get(`/api/ads/${ads.past1}`)).json()).toEqual(original);
});

test("relist retries are idempotent and cannot be used on another seller's ad", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "flaky-buyer");
  const seller = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  const data = { ...await editData(seller, ads.past1), requestId: randomUUID(), timeSlots: ["2026-12-06@14-15"] };
  const path = `/api/ads/${ads.past1}/relist`;
  expect((await request.post(path, { data })).status()).toBe(401);
  expect((await buyer.request.post(path, { data })).status()).toBe(403);
  expect((await seller.request.post(`/api/ads/${ads.open}/relist`, { data })).status()).toBe(409);
  const responses = await Promise.all([seller.request.post(path, { data }), seller.request.post(path, { data })]);
  for (const response of responses) { expect(response.ok()).toBe(true); expect((await response.json()).id).toBe(data.requestId); }
  const adsAfter = await (await request.get("/api/ads")).json();
  expect(adsAfter.filter((ad: { id: string }) => ad.id === data.requestId)).toHaveLength(1);
});

test("stale edits and stale buyer pages cannot overwrite or book changed terms @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  const buyer = await pageAs(browser, "buyer");
  await buyer.goto(`/ads/${ads.open}`);
  await choosePickupTime(buyer, "14:00–15:00");
  const data = await editData(seller, ads.open);
  expect((await seller.request.patch(`/api/ads/${ads.open}`, { data: { ...data, price: 25 } })).status()).toBe(200);
  expect((await seller.request.patch(`/api/ads/${ads.open}`, { data: { ...data, title: "Stale title" } })).status()).toBe(409);
  await buyer.getByRole("button", { name: "PICK UP", exact: true }).click();
  await expect(buyer.getByRole("alert").filter({ hasText: "price changed" })).toBeVisible();
  expect((await (await seller.request.get(`/api/ads/${ads.open}`)).json()).status).toBe("ACTIVE");
  await buyer.reload();
  await choosePickupTime(buyer, "14:00–15:00");
  await buyer.getByRole("button", { name: "PICK UP", exact: true }).click();
  await expect(buyer.getByText("You have booked Today 14:00–15:00 to pick up this item.")).toBeVisible();
});

test("editing or pausing while a buyer books leaves one consistent outcome", async ({ browser, request }) => {
  for (const action of ["edit", "pause"]) {
    const { ads } = await loadScenario(request, "booked-ads");
    const seller = await pageAs(browser, "poster");
    const buyer = await pageAs(browser, "buyer");
    const data = { ...await editData(seller, ads.open), action, price: 17 };
    const path = `/api/ads/${ads.open}`;
    const [change, book] = await Promise.all([
      seller.request.patch(path, { data }), buyer.request.post(`${path}/pick-up`, { data: { slot: "2026-12-05@14-15", expectedVersion: 0 } }),
    ]);
    const ad = await (await seller.request.get(path)).json();
    if (change.ok()) { expect(book.status()).toBe(409); expect(ad.status).toBe("ACTIVE"); expect(action === "pause" ? ad.isPaused : ad.price).toBe(action === "pause" ? true : 17); }
    else { expect(change.status()).toBe(409); expect(book.status()).toBe(200); expect(ad.status).toBe("CLAIMED"); expect(ad.price).toBe(0); expect(ad.isPaused).toBe(false); }
  }
});

test("cancelling or a failed save preserves the original and keeps the editing draft", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.goto(`/ads/${ads.open}/edit`);
  await seller.getByLabel("Title", { exact: true }).fill("Unsaved title");
  await seller.getByRole("link", { name: "Cancel", exact: true }).click();
  await expect(seller.getByRole("heading", { name: "Free desk (open to book)", exact: true })).toBeVisible();
  await seller.getByRole("link", { name: "Edit ad", exact: true }).click();
  await seller.getByLabel("Title", { exact: true }).fill("Retry this title");
  await seller.route(`**/api/ads/${ads.open}`, route => route.request().method() === "PATCH" ? route.abort("failed") : route.continue());
  await seller.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(seller.getByRole("alert").filter({ hasText: "Your edits are still here" })).toBeVisible();
  await expect(seller.getByLabel("Title", { exact: true })).toHaveValue("Retry this title");
  await seller.unroute(`**/api/ads/${ads.open}`);
  await seller.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(seller).toHaveURL(new RegExp(`/ads/${ads.open}$`));
});
