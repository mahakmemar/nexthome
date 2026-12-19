import { expect, test } from "@playwright/test";
import { loadScenario, newPage, pageAs } from "./sim";
import sharp from "sharp";

test("Facebook's crawler gets the first listing photo as a public JPEG preview @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const ad = await (await request.get(`/api/ads/${ads.open}`)).json();
  const first = JSON.parse(ad.photos)[0] as string;
  const expectedImage = `http://localhost:3000/share-images/${first.split("/").at(-1)!.replace(/\.webp$/, ".jpg")}`;
  const headers = { "user-agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)" };
  const response = await request.get(`/ads/${ads.open}?slot=private-query`, { headers });
  expect(response.status()).toBe(200);
  const head = (await response.text()).split("</head>")[0];
  expect(head).toContain(`<meta property="og:title" content="${ad.title}"`);
  expect(head).toContain(`<meta property="og:url" content="http://localhost:3000/ads/${ads.open}"`);
  expect(head).toContain(`<meta property="og:image" content="${expectedImage}"`);
  expect(head).toContain('<meta property="og:image:width" content="1200"');
  expect(head).toContain('<meta property="og:image:height" content="630"');
  expect(head).not.toContain("private-query");
  const image = await request.get(expectedImage, { headers });
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/jpeg");
  const size = await sharp(await image.body()).metadata();
  expect([size.width, size.height]).toEqual([1200, 630]);

  const seller = await pageAs(browser, "poster");
  const pause = await seller.request.patch(`/api/ads/${ads.open}`, { headers: { origin: "http://localhost:3000" }, data: { action: "pause", expectedVersion: ad.contentVersion } });
  expect(pause.status()).toBe(200);
  const hidden = await request.get(`/ads/${ads.open}`, { headers });
  expect(hidden.status()).toBe(404);
  const hiddenHead = (await hidden.text()).split("</head>")[0];
  expect(hiddenHead).not.toContain(expectedImage);
  expect(hiddenHead).not.toContain(ad.title);
});

test("Share on Facebook opens a regular post for the seller's available ad @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.goto("/my-ads");
  const share = seller.getByRole("button", { name: "Share on Facebook", exact: true });
  await expect(share).toHaveCount(1);
  const dialog = seller.getByRole("dialog", { name: "Share on Facebook", exact: true });
  await expect(dialog).not.toBeVisible();
  await share.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Facebook post text", { exact: true })).toHaveValue(new RegExp(ads.open));
  const facebook = dialog.getByRole("link", { name: /Open Facebook/ });
  const url = new URL((await facebook.getAttribute("href"))!);
  expect(url.origin).toBe("https://www.facebook.com");
  expect(url.pathname).toBe("/sharer/sharer.php");
  expect(url.searchParams.get("u")).toBe(`http://localhost:3000/ads/${ads.open}`);
  expect([...url.searchParams.keys()]).toEqual(["u"]);
  await expect(dialog).toContainText("paste it into your Facebook post");
  await expect(dialog).toContainText("Review and publish your post there.");
  await expect(facebook).toHaveAttribute("target", "_blank");
  await expect(facebook).toHaveAttribute("rel", "noopener noreferrer");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(share).toBeFocused();
  await share.click();
  await seller.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  const buyer = await pageAs(browser, "buyer");
  await buyer.goto("/my-ads");
  await expect(buyer.getByRole("button", { name: "Share on Facebook", exact: true })).toHaveCount(0);
  for (const id of [ads.open, ads.dated]) {
    await seller.goto(`/ads/${id}`);
    await expect(seller.getByRole("button", { name: "Share on Facebook", exact: true })).toBeVisible();
    await buyer.goto(`/ads/${id}`);
    await expect(buyer.getByRole("button", { name: "Share on Facebook", exact: true })).toHaveCount(0);
  }
  const guest = await newPage(browser);
  await guest.goto(`/ads/${ads.open}`);
  await expect(guest.getByRole("button", { name: "Share on Facebook", exact: true })).toHaveCount(0);
});

test("Copy description includes the seller’s text, pickup booking link and Facebook reply notice", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await seller.goto("/my-ads");
  await seller.getByRole("button", { name: "Share on Facebook", exact: true }).click();
  const dialog = seller.getByRole("dialog", { name: "Share on Facebook", exact: true });
  await dialog.getByRole("button", { name: "Copy description", exact: true }).click();
  await expect(dialog.getByRole("status")).toHaveText("Description copied.");
  const ad = await (await request.get(`/api/ads/${ads.open}`)).json();
  const expected = `${ad.description.trim()}\n\nBook a pickup time that works for you: http://localhost:3000/ads/${ads.open}\n\nI won’t respond to comments or DMs on Facebook.`;
  expect(await seller.evaluate(() => navigator.clipboard.readText())).toBe(expected);
  await expect(dialog.getByLabel("Facebook post text", { exact: true })).toHaveValue(expected);
  await expect(dialog.getByRole("button", { name: "Copy link", exact: true })).toHaveCount(0);
  await seller.goto(`/ads/${ads.open}`);
  await seller.getByRole("button", { name: "Share on Facebook", exact: true }).click();
  await expect(seller.getByLabel("Facebook post text", { exact: true })).toHaveValue(expected);
});

test("a blocked clipboard keeps the full description available for manual copying", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { throw new Error("Clipboard unavailable"); } } }));
  await seller.goto("/my-ads");
  await seller.getByRole("button", { name: "Share on Facebook", exact: true }).click();
  const dialog = seller.getByRole("dialog", { name: "Share on Facebook", exact: true });
  await dialog.getByRole("button", { name: "Copy description", exact: true }).click();
  const link = dialog.getByLabel("Facebook post text", { exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("readonly", "");
  await expect(link).toHaveValue(new RegExp(ads.open));
  await expect(dialog.getByRole("status")).toContainText("Select the description above and copy it");
});

test("Open Facebook opens a post with the ad link in a new tab and keeps the description available", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.context().route("https://www.facebook.com/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Facebook post composer</h1>" }));
  await seller.goto("/my-ads");
  await seller.getByRole("button", { name: "Share on Facebook", exact: true }).click();
  const dialog = seller.getByRole("dialog", { name: "Share on Facebook", exact: true });
  const popup = seller.waitForEvent("popup");
  await dialog.getByRole("link", { name: /Open Facebook/ }).click();
  const facebook = await popup;
  await facebook.waitForLoadState();
  expect(new URL(facebook.url()).pathname).toBe("/sharer/sharer.php");
  expect(new URL(facebook.url()).searchParams.get("u")).toBe(`http://localhost:3000/ads/${ads.open}`);
  await expect(dialog.getByLabel("Facebook post text", { exact: true })).toHaveValue(new RegExp(ads.open));
  await expect(dialog).toBeVisible();
  await facebook.close();
});
