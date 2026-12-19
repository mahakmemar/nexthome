import { expect, test, type Page } from "@playwright/test";
import { BASE_URL, loadScenario, newPage, pageAs } from "./sim";
import sharp from "sharp";

const facebookPostUrl = (id: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`${BASE_URL}/ads/${id}`)}`;
const modal = (page: Page) => page.getByRole("dialog", { name: "Share to Facebook Groups", exact: true });
async function openShare(page: Page, id: string) {
  await page.goto(`/ads/${id}`);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(modal(page)).toBeVisible();
  return modal(page);
}

test("Facebook's crawler gets the first listing photo as a public JPEG preview @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const ad = await (await request.get(`/api/ads/${ads.open}`)).json();
  const first = JSON.parse(ad.photos)[0] as string;
  const expectedImage = `${BASE_URL}/share-images/${first.split("/").at(-1)!.replace(/\.webp$/, ".jpg")}`;
  const headers = { "user-agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)" };
  const response = await request.get(`/ads/${ads.open}?slot=private-query`, { headers });
  expect(response.status()).toBe(200);
  const head = (await response.text()).split("</head>")[0];
  expect(head).toContain(`<meta property="og:title" content="${ad.title}"`);
  expect(head).toContain(`<meta property="og:url" content="${BASE_URL}/ads/${ads.open}"`);
  expect(head).toContain(`<meta property="og:image" content="${expectedImage}"`);
  expect(head).not.toContain("private-query");
  const image = await request.get(expectedImage, { headers });
  expect(image.status()).toBe(200); expect(image.headers()["content-type"]).toBe("image/jpeg");
  const size = await sharp(await image.body()).metadata(); expect([size.width, size.height]).toEqual([1200, 630]);
  const seller = await pageAs(browser, "poster");
  expect((await seller.request.patch(`/api/ads/${ads.open}`, { headers: { origin: BASE_URL }, data: { action: "pause", expectedVersion: ad.contentVersion } })).status()).toBe(200);
  const hidden = await request.get(`/ads/${ads.open}`, { headers }); expect(hidden.status()).toBe(404);
  expect((await hidden.text()).split("</head>")[0]).not.toContain(expectedImage);
});

test("Share is available to publishers on published listings and never to viewers @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.goto("/my-ads");
  await expect(seller.getByRole("button", { name: "Share", exact: true })).toHaveCount(4);
  for (const id of [ads.open, ads.dated]) {
    const dialog = await openShare(seller, id);
    await expect(dialog).toContainText("Choose a Facebook Group, paste your post, and publish it.");
    await expect(dialog.getByRole("link", { name: /^Open Facebook/ })).toHaveAttribute("href", facebookPostUrl(id));
    await expect(dialog.getByRole("link", { name: /^Open Facebook/ })).toHaveAttribute("rel", "noopener noreferrer");
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(seller.getByRole("button", { name: "Share", exact: true })).toBeFocused();
  }
  expect((await seller.request.post(`/api/ads/${ads.dated}/complete`)).status()).toBe(200);
  await seller.goto("/my-ads"); await expect(seller.getByRole("button", { name: "Share", exact: true })).toHaveCount(4);
  const buyer = await pageAs(browser, "buyer");
  for (const path of ["/my-ads", `/ads/${ads.open}`, `/ads/${ads.dated}`]) { await buyer.goto(path); await expect(buyer.getByRole("button", { name: "Share", exact: true })).toHaveCount(0); }
  const guest = await newPage(browser); await guest.goto(`/ads/${ads.open}`); await expect(guest.getByRole("button", { name: "Share", exact: true })).toHaveCount(0);
});

test("Copy post includes the actual price, public location and URL without private pickup details @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  const ad = await (await seller.request.get(`/api/ads/${ads.open}`)).json();
  expect((await seller.request.patch(`/api/ads/${ads.open}`, { headers: { origin: BASE_URL }, data: { action: "edit", title: ad.title, description: ad.description, price: Math.abs(ad.price), priceMode: ad.price < 0 ? "pay" : "charge", photos: JSON.parse(ad.photos), timeSlots: JSON.parse(ad.timeSlots), publicArea: "Mount Pleasant, Vancouver", expectedVersion: ad.contentVersion } })).status()).toBe(200);
  await seller.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const dialog = await openShare(seller, ads.open);
  const post = `${ad.title} – Mount Pleasant, Vancouver\n\n${ad.description.replace(/\s+/g, " ").trim()}\n\nFree\n\nBook your pickup directly on SwapCommunity!\n\n${BASE_URL}/ads/${ads.open}`;
  await expect(dialog.getByLabel("Your Facebook post", { exact: true })).toHaveValue(post);
  expect(post).not.toContain(ad.address);
  await dialog.getByRole("button", { name: "Copy post", exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Post copied." })).toBeVisible();
  expect(await seller.evaluate(() => navigator.clipboard.readText())).toBe(post);
});

test("Sellers save groups across reloads and listings, open them and remove them @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster"); const dialog = await openShare(seller, ads.open);
  await expect(dialog.getByLabel("Group name", { exact: true })).toBeVisible();
  await dialog.getByLabel("Group name", { exact: true }).fill("Vancouver neighbours");
  await dialog.getByLabel("Facebook Group URL", { exact: true }).fill("https://example.invalid/groups/nope/");
  await dialog.getByRole("button", { name: "Save group", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Facebook Group URL");
  await dialog.getByLabel("Facebook Group URL", { exact: true }).fill("https://m.facebook.com/groups/vancouver.neighbours/?ref=share");
  await dialog.getByRole("button", { name: "Save group", exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Group saved." })).toBeVisible();
  await seller.reload(); await seller.getByRole("button", { name: "Share", exact: true }).click();
  await expect(modal(seller).getByRole("listitem")).toContainText("Vancouver neighbours");
  await modal(seller).getByRole("button", { name: "Close", exact: true }).click();
  await openShare(seller, ads.tomorrow);
  const group = modal(seller).getByRole("link", { name: /Open Group: Vancouver neighbours/ });
  await expect(group).toHaveAttribute("href", "https://www.facebook.com/groups/vancouver.neighbours/");
  await seller.context().route("https://www.facebook.com/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Facebook Group</h1>" }));
  const opened = seller.waitForEvent("popup"); await group.click(); const popup = await opened;
  await popup.waitForLoadState(); expect(popup.url()).toBe("https://www.facebook.com/groups/vancouver.neighbours/"); await popup.close();
  await expect(modal(seller)).toBeVisible();
  await modal(seller).getByRole("button", { name: "Remove Vancouver neighbours", exact: true }).click();
  await expect(modal(seller).getByRole("status").filter({ hasText: "Group removed." })).toBeVisible();
  await seller.reload(); await seller.getByRole("button", { name: "Share", exact: true }).click();
  await expect(modal(seller)).toContainText("No saved groups yet.");
  expect(await seller.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Saved group API enforces session ownership, canonical duplicates and same-origin writes", async ({ browser, request }) => {
  const { users } = await loadScenario(request, "booked-ads");
  const owner = await pageAs(browser, "poster"), other = await pageAs(browser, "buyer");
  const path = "/api/facebook-groups", headers = { origin: BASE_URL };
  const data = { name: "Vancouver neighbours", url: "https://facebook.com/groups/vancouver.neighbours/?ref=share" };
  expect((await request.get(path)).status()).toBe(401);
  expect((await request.post(path, { headers, data })).status()).toBe(401);
  expect((await request.delete(path, { headers, data: { id: "unknown" } })).status()).toBe(401);
  expect((await owner.request.post(path, { headers: { origin: "https://other.invalid" }, data })).status()).toBe(403);
  expect((await owner.request.post(path, { headers: { ...headers, "sec-fetch-site": "cross-site" }, data })).status()).toBe(403);
  expect((await other.request.post(path, { headers, data: { ...data, userId: users.poster } })).status()).toBe(400);
  const created = await owner.request.post(path, { headers, data }); expect(created.status()).toBe(201);
  const group = (await created.json()).group;
  expect(Object.keys(group).sort()).toEqual(["id", "name", "url"]);
  expect(group.url).toBe("https://www.facebook.com/groups/vancouver.neighbours/");
  expect((await owner.request.post(path, { headers, data: { ...data, url: "https://m.facebook.com/groups/VANCOUVER.NEIGHBOURS/posts/123/" } })).status()).toBe(409);
  const own = await owner.request.get(path); expect(own.headers()["cache-control"]).toContain("no-store"); expect((await own.json()).groups).toEqual([group]);
  expect((await (await other.request.get(`${path}?userId=${users.poster}`)).json()).groups).toEqual([]);
  expect((await other.request.delete(path, { headers, data: { id: group.id } })).status()).toBe(404);
  const otherGroup = await other.request.post(path, { headers, data }); expect(otherGroup.status()).toBe(201);
  const second = (await otherGroup.json()).group;
  expect((await owner.request.delete(path, { headers, data: { id: second.id } })).status()).toBe(404);
  expect((await owner.request.delete(path, { headers, data: { id: group.id } })).status()).toBe(200);
  expect((await (await other.request.get(path)).json()).groups).toEqual([second]);
  for (const url of ["https://facebook.com/marketplace/", "https://www.facebook.com.example.invalid/groups/123/", "https://facebook.com/groups/feed/"]) expect((await owner.request.post(path, { headers, data: { ...data, url } })).status()).toBe(400);
});

test("Clipboard failure and unavailable group storage still allow manual sharing", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads"); const seller = await pageAs(browser, "poster");
  await seller.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { throw new Error("Unavailable"); } } }));
  await seller.route("**/api/facebook-groups", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Couldn't load your groups. Please try again." }) }));
  const dialog = await openShare(seller, ads.open); await expect(dialog.getByRole("alert")).toContainText("Couldn't load your groups");
  await dialog.getByRole("button", { name: "Copy post", exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Clipboard isn't available" })).toBeVisible();
  await expect(dialog.getByLabel("Your Facebook post", { exact: true })).toHaveAttribute("readonly", "");
  await expect(dialog.getByRole("link", { name: /^Open Facebook/ })).toHaveAttribute("href", facebookPostUrl(ads.open));
  await seller.unroute("**/api/facebook-groups"); await dialog.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(dialog).toContainText("No saved groups yet.");
});

test("Open Facebook opens the listing post composer in a new tab without publishing", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads"); const seller = await pageAs(browser, "poster");
  await seller.context().route("https://www.facebook.com/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Facebook</h1>" }));
  const dialog = await openShare(seller, ads.open); const opened = seller.waitForEvent("popup");
  await dialog.getByRole("link", { name: /^Open Facebook/ }).click(); const popup = await opened;
  await popup.waitForLoadState(); expect(popup.url()).toBe(facebookPostUrl(ads.open)); const shared = new URL(popup.url()); expect([...shared.searchParams.keys()]).toEqual(["u"]); expect(shared.searchParams.get("u")).toBe(`${BASE_URL}/ads/${ads.open}`); await popup.close(); await expect(dialog).toBeVisible();
});
