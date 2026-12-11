import { expect, test } from "@playwright/test";
import { loadScenario, pageAs } from "./sim";

test("Share on Facebook opens a copy-link modal for the seller's available ad @desktop", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.goto("/my-ads");
  const share = seller.getByRole("button", { name: "Share on Facebook", exact: true });
  await expect(share).toHaveCount(1);
  const dialog = seller.getByRole("dialog", { name: "Share on Facebook", exact: true });
  await expect(dialog).not.toBeVisible();
  await share.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Link to this ad", { exact: true })).toHaveValue(`http://localhost:3000/ads/${ads.open}`);
  const facebook = dialog.getByRole("link", { name: /Open Facebook/ });
  const url = new URL((await facebook.getAttribute("href"))!);
  expect(url.origin).toBe("https://www.facebook.com");
  expect(url.pathname).toBe("/sharer/sharer.php");
  expect(url.searchParams.get("u")).toBe(`http://localhost:3000/ads/${ads.open}`);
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
});

test("Copy link copies just the ad URL", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await seller.goto("/my-ads");
  await seller.getByRole("button", { name: "Share on Facebook", exact: true }).click();
  const dialog = seller.getByRole("dialog", { name: "Share on Facebook", exact: true });
  await dialog.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(dialog.getByRole("status")).toHaveText("Link copied.");
  expect(await seller.evaluate(() => navigator.clipboard.readText())).toBe(`http://localhost:3000/ads/${ads.open}`);
});

test("a blocked clipboard keeps the ad link available for manual copying", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { throw new Error("Clipboard unavailable"); } } }));
  await seller.goto("/my-ads");
  await seller.getByRole("button", { name: "Share on Facebook", exact: true }).click();
  const dialog = seller.getByRole("dialog", { name: "Share on Facebook", exact: true });
  await dialog.getByRole("button", { name: "Copy link", exact: true }).click();
  const link = dialog.getByLabel("Link to this ad", { exact: true });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("readonly", "");
  await expect(link).toHaveValue(`http://localhost:3000/ads/${ads.open}`);
  await expect(dialog.getByRole("status")).toContainText("Select the link above and copy it");
});

test("Open Facebook opens the share page in a new tab with the ad link", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  await seller.context().route("https://www.facebook.com/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Facebook share page</h1>" }));
  await seller.goto("/my-ads");
  await seller.getByRole("button", { name: "Share on Facebook", exact: true }).click();
  const dialog = seller.getByRole("dialog", { name: "Share on Facebook", exact: true });
  const popup = seller.waitForEvent("popup");
  await dialog.getByRole("link", { name: /Open Facebook/ }).click();
  const facebook = await popup;
  await facebook.waitForLoadState();
  expect(new URL(facebook.url()).searchParams.get("u")).toBe(`http://localhost:3000/ads/${ads.open}`);
  await expect(dialog).toBeVisible();
  await facebook.close();
});
