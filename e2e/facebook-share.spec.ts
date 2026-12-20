import { expect, test, type Page } from "@playwright/test";
import { BASE_URL, loadScenario, newPage, pageAs } from "./sim";
import sharp from "sharp";
import { VANCOUVER_FACEBOOK_COMMUNITIES } from "../src/content/facebook-communities";

const facebookPostUrl = (id: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`${BASE_URL}/ads/${id}`)}`;
const modal = (page: Page) => page.getByRole("dialog", { name: "Share to Facebook Groups", exact: true });
async function openShare(page: Page, id: string) {
  await page.goto(`/ads/${id}`);
  await page.getByRole("button", { name: "Share to Facebook communities", exact: true }).click();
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
  expect(head).toContain(`<meta property="og:title" content="${ad.title} – Local pickup"`);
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

test("Available listings share directly for sellers and visitors; unavailable listings have no share controls @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.goto("/my-ads");
  await expect(seller.getByRole("link", { name: /^Share on Facebook/ })).toHaveCount(1);
  const dialog = await openShare(seller, ads.open);
  await expect(dialog.getByRole("link", { name: /^Open Facebook/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(seller.getByRole("button", { name: "Share to Facebook communities", exact: true })).toBeFocused();
  const card = seller.getByTestId("facebook-community-card");
  await expect(card).toBeVisible();
  await expect(card.getByRole("link", { name: /^Share a Facebook post instead/ })).toHaveAttribute("href", facebookPostUrl(ads.open));
  expect(await card.evaluate(element => {
    const times = document.getElementById("seller-times");
    return !!times && !!(element.compareDocumentPosition(times) & Node.DOCUMENT_POSITION_FOLLOWING);
  })).toBe(true);

  const buyer = await pageAs(browser, "buyer"), guest = await newPage(browser);
  for (const page of [buyer, guest]) {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(`/ads/${ads.open}?slot=private-query`);
    await expect(page.getByRole("link", { name: /^Share on Facebook/ })).toHaveAttribute("href", facebookPostUrl(ads.open));
    await expect(page.getByRole("button", { name: "Share to Facebook communities", exact: true })).toHaveCount(0);
    await expect(page.getByTestId("facebook-community-card")).toHaveCount(0);
    await page.context().route("https://www.facebook.com/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Facebook composer</h1>" }));
    const opened = page.waitForEvent("popup"); await page.getByRole("link", { name: /^Share on Facebook/ }).click();
    const popup = await opened; await popup.waitForLoadState(); expect(popup.url()).toBe(facebookPostUrl(ads.open)); await popup.close();
    await expect(page.getByRole("status").filter({ hasText: "Post copied. Paste it into your Facebook post." })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("Solid wood bookshelf"); expect(copied).toContain("Please use the available pickup times at the following link to arrange pickup."); expect(copied).toContain(`${BASE_URL}/ads/${ads.open}`); expect(copied).not.toContain("private-query");
  }
  for (const page of [seller, buyer, guest]) {
    await page.goto(`/ads/${ads.dated}`);
    await expect(page.getByRole("link", { name: /^Share on Facebook/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Share to Facebook communities", exact: true })).toHaveCount(0);
    await expect(page.getByTestId("facebook-community-card")).toHaveCount(0);
  }
  expect((await seller.request.post(`/api/ads/${ads.dated}/complete`)).status()).toBe(200);
  const completed = await request.get(`/ads/${ads.dated}`, { headers: { "user-agent": "facebookexternalhit/1.1" } });
  expect((await completed.text()).split("</head>")[0]).not.toContain('property="og:image"');
  await seller.goto("/my-ads"); await expect(seller.getByRole("link", { name: /^Share on Facebook/ })).toHaveCount(1);
  const missing = await request.get("/ads/deleted-listing", { headers: { "user-agent": "facebookexternalhit/1.1" } });
  expect(missing.status()).toBe(404); expect((await missing.text()).split("</head>")[0]).not.toContain('property="og:image"');
});

test("Copy post includes the actual price, public location and URL without private pickup details @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  const ad = await (await seller.request.get(`/api/ads/${ads.open}`)).json();
  expect((await seller.request.patch(`/api/ads/${ads.open}`, { headers: { origin: BASE_URL }, data: { action: "edit", title: ad.title, description: ad.description, price: Math.abs(ad.price), priceMode: ad.price < 0 ? "pay" : "charge", photos: JSON.parse(ad.photos), timeSlots: JSON.parse(ad.timeSlots), publicArea: "Mount Pleasant, Vancouver", expectedVersion: ad.contentVersion } })).status()).toBe(200);
  await seller.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const dialog = await openShare(seller, ads.open);
  const post = `${ad.title} – Mount Pleasant, Vancouver\n\n${ad.description.replace(/\s+/g, " ").trim()}\n\nFree\n\nPlease use the available pickup times at the following link to arrange pickup.\n\n${BASE_URL}/ads/${ads.open}`;
  await expect(dialog.getByLabel("Your Facebook post", { exact: true })).toHaveValue(post);
  expect(post).not.toContain(ad.address);
  for (const agent of ["facebookexternalhit/1.1", "meta-externalagent/1.1", "Mozilla/5.0"]) {
    const response = await request.get(`/ads/${ads.open}?slot=private-query`, { headers: { "user-agent": agent } });
    expect(response.status()).toBe(200); const head = (await response.text()).split("</head>")[0];
    expect(head).toContain(`property="og:title" content="${ad.title} – Mount Pleasant, Vancouver"`);
    expect(head).toContain('Pickup: Mount Pleasant, Vancouver.'); expect(head).toContain('Free');
    expect(head).toContain('property="og:type" content="website"'); expect(head).toContain('property="og:site_name" content="SwapCommunity"');
    expect(head).not.toContain(ad.address); expect(head).not.toContain("private-query");
  }

  await dialog.getByRole("button", { name: "Copy post", exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Post copied." })).toBeVisible();
  expect(await seller.evaluate(() => navigator.clipboard.readText())).toBe(post);
});

test("Sellers save groups across reloads and listings, open them and remove them @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "seller-and-buyer");
  const seller = await pageAs(browser, "poster"); const dialog = await openShare(seller, ads.ad1);
  await expect(dialog.getByRole("button", { name: /^(Add group|Hide form)$/ })).toBeEnabled();
  const addGroup = dialog.getByRole("button", { name: "Add group", exact: true });
  if (await addGroup.count()) await addGroup.click();
  await expect(dialog.getByLabel("Group name", { exact: true })).toBeVisible();
  await dialog.getByLabel("Group name", { exact: true }).fill("Vancouver neighbours");
  await dialog.getByLabel("Facebook Group URL", { exact: true }).fill("https://example.invalid/groups/nope/");
  await dialog.getByRole("button", { name: "Save group", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Facebook Group URL");
  await dialog.getByLabel("Facebook Group URL", { exact: true }).fill("https://m.facebook.com/groups/vancouver.neighbours/?ref=share");
  await dialog.getByRole("button", { name: "Save group", exact: true }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Group saved." })).toBeVisible();
  await seller.reload(); await seller.getByRole("button", { name: "Share to Facebook communities", exact: true }).click();
  await expect(modal(seller).getByRole("listitem").filter({ hasText: "Vancouver neighbours" })).toContainText("Vancouver neighbours");
  await modal(seller).getByRole("button", { name: "Close", exact: true }).click();
  await openShare(seller, ads.ad2);
  const group = modal(seller).getByRole("link", { name: /Open Group: Vancouver neighbours/ });
  await expect(group).toHaveAttribute("href", "https://www.facebook.com/groups/vancouver.neighbours/");
  await seller.context().route("https://www.facebook.com/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Facebook Group</h1>" }));
  const opened = seller.waitForEvent("popup"); await group.click(); const popup = await opened;
  await popup.waitForLoadState(); expect(popup.url()).toBe("https://www.facebook.com/groups/vancouver.neighbours/"); await popup.close();
  await expect(modal(seller)).toBeVisible();
  await modal(seller).getByRole("button", { name: "Remove Vancouver neighbours", exact: true }).click();
  await expect(modal(seller).getByRole("status").filter({ hasText: "Group removed." })).toBeVisible();
  await seller.reload(); await seller.getByRole("button", { name: "Share to Facebook communities", exact: true }).click();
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
  expect(Object.keys(group).sort()).toEqual(["id", "isSelected", "name", "url"]);
  expect(group.url).toBe("https://www.facebook.com/groups/vancouver.neighbours/");
  expect((await owner.request.post(path, { headers, data: { ...data, url: "https://m.facebook.com/groups/VANCOUVER.NEIGHBOURS/posts/123/" } })).status()).toBe(409);
  const own = await owner.request.get(path); expect(own.headers()["cache-control"]).toContain("no-store"); expect((await own.json()).groups).toEqual([group]);
  expect((await (await other.request.get(`${path}?userId=${users.poster}`)).json()).groups).toEqual([]);
  expect((await other.request.delete(path, { headers, data: { id: group.id } })).status()).toBe(404);
  expect((await request.patch(path, { headers, data: { id: group.id, isSelected: true } })).status()).toBe(401);
  expect((await other.request.patch(path, { headers, data: { id: group.id, isSelected: true } })).status()).toBe(404);
  expect((await owner.request.patch(path, { headers: { origin: "https://other.invalid" }, data: { id: group.id, isSelected: true } })).status()).toBe(403);
  expect((await owner.request.patch(path, { headers, data: { id: group.id, isSelected: "true" } })).status()).toBe(400);
  expect((await owner.request.patch(path, { headers, data: { id: group.id, isSelected: true, userId: users.poster } })).status()).toBe(400);
  const selected = await owner.request.patch(path, { headers, data: { id: group.id, isSelected: true } });
  expect(selected.status()).toBe(200); expect((await selected.json()).group.isSelected).toBe(true);
  expect((await (await owner.request.get(path)).json()).groups[0].isSelected).toBe(true);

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
  await expect(dialog.getByRole("link", { name: /^Open Facebook/ })).toHaveCount(0);
  await seller.unroute("**/api/facebook-groups"); await dialog.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(dialog).toContainText("No saved groups yet.");
});

test("Regular Facebook sharing remains outside the community modal", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads"); const seller = await pageAs(browser, "poster");
  await seller.context().route("https://www.facebook.com/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Facebook</h1>" }));
  const dialog = await openShare(seller, ads.open);
  await expect(dialog.getByRole("link", { name: /^Open Facebook/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  const opened = seller.waitForEvent("popup");
  await seller.getByRole("link", { name: /^Share a Facebook post instead/ }).click(); const popup = await opened;
  await popup.waitForLoadState(); expect(popup.url()).toBe(facebookPostUrl(ads.open)); const shared = new URL(popup.url()); expect([...shared.searchParams.keys()]).toEqual(["u"]); expect(shared.searchParams.get("u")).toBe(`${BASE_URL}/ads/${ads.open}`); await popup.close(); await expect(dialog).not.toBeVisible();
  await expect(seller.getByRole("status").filter({ hasText: "Post copied. Paste it into your Facebook post." })).toBeVisible();
});


test("Direct sharing keeps the composer usable and exposes the prepared post when clipboard access fails", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads"); const guest = await newPage(browser, { width: 390, height: 844 });
  await guest.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { throw new Error("Blocked"); } } }));
  await guest.context().route("https://www.facebook.com/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Facebook composer</h1>" }));
  await guest.goto(`/ads/${ads.open}`); const opened = guest.waitForEvent("popup"); await guest.getByRole("link", { name: /^Share on Facebook/ }).click();
  const popup = await opened; await popup.waitForLoadState(); expect(popup.url()).toBe(facebookPostUrl(ads.open)); await popup.close();
  await expect(guest.getByRole("status").filter({ hasText: "Copying was blocked." })).toBeVisible();
  const post = guest.getByLabel("Facebook post to copy", { exact: true }); await expect(post).toHaveAttribute("readonly", "");
  expect(await post.inputValue()).toContain("Solid wood bookshelf"); expect(await post.inputValue()).toContain(`Please use the available pickup times at the following link to arrange pickup.\n\n${BASE_URL}/ads/${ads.open}`);
  expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Community checkboxes remember defaults across listings, survive errors and open each chosen group manually @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "seller-and-buyer"); const seller = await pageAs(browser, "poster");
  const names = ["Vancouver fixture neighbours", "West Vancouver fixture neighbours"];
  for (const [index, name] of names.entries()) {
    const response = await seller.request.post("/api/facebook-groups", { headers: { origin: BASE_URL }, data: { name, url: `https://www.facebook.com/groups/swap-fixture-${index}/` } });
    expect(response.status()).toBe(201);
  }
  await seller.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  let dialog = await openShare(seller, ads.ad1);
  const checkbox = (name: string) => dialog.getByRole("checkbox", { name: `Share to ${name} by default`, exact: true });
  for (const name of names) { await expect(checkbox(name)).not.toBeChecked(); await checkbox(name).check(); await expect(dialog.getByRole("status").filter({ hasText: "Community selection saved." })).toBeVisible(); }
  await expect(dialog.getByRole("heading", { name: "Share to selected communities (2)", exact: true })).toBeVisible();
  await seller.reload(); await seller.getByRole("button", { name: "Share to Facebook communities", exact: true }).click();
  dialog = modal(seller); for (const name of names) await expect(checkbox(name)).toBeChecked();
  await dialog.getByRole("button", { name: "Close", exact: true }).click(); dialog = await openShare(seller, ads.ad2);
  for (const name of names) await expect(checkbox(name)).toBeChecked();
  await checkbox(names[1]).uncheck(); await expect(dialog.getByRole("heading", { name: "Share to selected communities (1)", exact: true })).toBeVisible();
  await seller.route("**/api/facebook-groups", route => route.request().method() === "PATCH" ? route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Couldn't save your selection. Please try again." }) }) : route.continue());
  await checkbox(names[0]).uncheck(); await expect(dialog.getByRole("alert")).toContainText("Couldn't save your selection"); await expect(checkbox(names[0])).toBeChecked();
  await seller.unroute("**/api/facebook-groups");
  await seller.context().route("https://www.facebook.com/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Facebook Group</h1>" }));
  const opened = seller.waitForEvent("popup"); await dialog.getByRole("link", { name: `Share to ${names[0]} (opens in a new tab)`, exact: true }).click();
  const popup = await opened; await popup.waitForLoadState(); expect(popup.url()).toBe("https://www.facebook.com/groups/swap-fixture-0/"); await popup.close();
  expect(await seller.evaluate(() => navigator.clipboard.readText())).toContain(`${BASE_URL}/ads/${ads.ad2}`);
  const saved = (await (await seller.request.get("/api/facebook-groups")).json()).groups;
  expect(saved.find((group: { name: string }) => group.name === names[0]).isSelected).toBe(true); expect(saved.find((group: { name: string }) => group.name === names[1]).isSelected).toBe(false);
  await dialog.getByRole("button", { name: `Remove ${names[0]}`, exact: true }).click();
  await expect(dialog.getByRole("region", { name: "Share to selected communities", exact: true })).toHaveCount(0);
});


test("Vancouver suggestions can be selected, remembered privately and removed back to unchecked suggestions @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads"); const seller = await pageAs(browser, "poster");
  const dialog = await openShare(seller, ads.open);
  expect(VANCOUVER_FACEBOOK_COMMUNITIES.length).toBeGreaterThan(0);
  for (const group of VANCOUVER_FACEBOOK_COMMUNITIES) {
    await expect(dialog.getByRole("checkbox", { name: `Share to ${group.name} by default`, exact: true })).not.toBeChecked();
    await expect(dialog.getByRole("link", { name: `Open Group: ${group.name} (opens in a new tab)`, exact: true })).toHaveAttribute("href", group.url);
  }
  const first = VANCOUVER_FACEBOOK_COMMUNITIES[0], checkboxName = `Share to ${first.name} by default`;
  await dialog.getByRole("checkbox", { name: checkboxName, exact: true }).check();
  await expect(dialog.getByRole("status").filter({ hasText: "Community selection saved." })).toBeVisible();
  const saved = (await (await seller.request.get("/api/facebook-groups")).json()).groups;
  expect(saved).toHaveLength(1); expect(saved[0].url).toBe(first.url); expect(saved[0].isSelected).toBe(true);
  const other = await pageAs(browser, "buyer"); expect((await (await other.request.get("/api/facebook-groups")).json()).groups).toEqual([]);
  await seller.reload(); await seller.getByRole("button", { name: "Share to Facebook communities", exact: true }).click();
  await expect(modal(seller).getByRole("checkbox", { name: checkboxName, exact: true })).toBeChecked();
  await modal(seller).getByRole("button", { name: `Remove ${first.name}`, exact: true }).click();
  await expect(modal(seller).getByRole("status").filter({ hasText: "Group removed from your saved choices." })).toBeVisible();
  await expect(modal(seller).getByRole("checkbox", { name: checkboxName, exact: true })).not.toBeChecked();
  expect((await (await seller.request.get("/api/facebook-groups")).json()).groups).toEqual([]);
});
