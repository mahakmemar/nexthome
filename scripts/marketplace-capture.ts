import { chromium, type Page } from "@playwright/test";
import { marketplaceProfileId, marketplaceCaptureSchema, type MarketplaceCapture } from "../src/lib/marketplace-import";

type Obj = Record<string, unknown>;
const object = (value: unknown): Obj | undefined => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Obj : undefined;
export function walk(value: unknown, visit: (value: Obj) => void) {
  if (Array.isArray(value)) { value.forEach(item => walk(item, visit)); return; }
  const record = object(value);
  if (!record) return;
  visit(record);
  Object.values(record).forEach(item => walk(item, visit));
}
function text(value: unknown) { return typeof value === "string" ? value : ""; }
function image(value: unknown) { return text(object(object(value)?.image)?.uri); }
export function listingFromPayload(payloads: unknown[], id: string, sellerId: string): MarketplaceCapture["listings"][number] {
  const candidates: Obj[] = [];
  for (const payload of payloads) walk(payload, record => {
    if (record.id === id) candidates.push(record);
  });
  const listing = Object.assign({}, ...candidates) as Obj;
  if (!candidates.length) throw new Error(`Listing ${id}: Facebook did not provide complete listing details`);
  const seller = object(listing.marketplace_listing_seller);
  if (seller?.id !== sellerId) throw new Error(`Listing ${id}: seller does not match the supplied profile`);
  const status = listing.is_sold === true ? "sold" : listing.is_pending === true ? "pending" : listing.is_sold === false && listing.is_pending === false ? "available" : null;
  if (!status) throw new Error(`Listing ${id}: availability could not be verified`);
  if (status !== "available") return { id, sellerId, status };
  if (!Array.isArray(listing.listing_photos) || !listing.redacted_description) throw new Error(`Listing ${id}: incomplete details`);
  const price = object(listing.listing_price);
  const location = object(object(listing.location)?.reverse_geocode);
  const area = [text(location?.city), text(location?.state)].filter(Boolean).join(", ") || text(object(listing.location_text)?.text);
  const photos = [...new Set([image(listing.primary_listing_photo), ...(listing.listing_photos as unknown[]).map(image)].filter(Boolean))];
  return marketplaceCaptureSchema.shape.listings.element.parse({
    id, sellerId, status, title: listing.marketplace_listing_title,
    description: text(object(listing.redacted_description)?.text),
    price: price?.amount === undefined ? NaN : Number(price.amount), currency: price?.currency,
    publicArea: area, photos,
  });
}
// Follow only connections inside the requested seller object. A recommendations
// connection elsewhere on the page cannot prove this seller's pagination is complete.
export function profileListingPage(payloads: unknown[], sellerId: string) {
  const ids = new Set<string>();
  let complete = false;
  let sellerName = "";
  for (const payload of payloads) walk(payload, seller => {
    if (String(seller.id) !== sellerId) return;
    if (typeof seller.name === "string") sellerName = seller.name;
    for (const [key, connection] of Object.entries(seller)) {
      if (!/listing/i.test(key)) continue;
      const record = object(connection);
      if (!Array.isArray(record?.edges)) continue;
      let count = 0;
      for (const edge of record.edges) {
        const node = object(object(edge)?.node);
        const listing = object(node?.canonical_listing) ?? object(node?.listing) ?? node;
        if (typeof listing?.id !== "string" || !listing.marketplace_listing_title) continue;
        const owner = object(listing.marketplace_listing_seller);
        if (typeof owner?.name === "string") sellerName = owner.name;
        if (owner && owner.id !== sellerId) throw new Error("Profile listing connection included a different seller");
        ids.add(listing.id); count++;
      }
      if ((count || record.edges.length === 0) && object(record.page_info)?.has_next_page === false) complete = true;
    }
  });
  // Facebook streams further edges and defers page_info into separate JSON lines.
  // Accept that completion marker only when the same response identifies this profile.
  const envelopes: Obj[] = [];
  for (const payload of payloads) walk(payload, record => {
    if (record.data) envelopes.push(record);
  });
  const ownsResponse = envelopes.some(payload => {
    const data = object(object(payload)?.data);
    return object(data?.node)?.id === sellerId || object(data?.profile)?.id === sellerId;
  });
  for (const payload of envelopes) {
    const root = object(payload);
    const path = root?.path;
    if (!ownsResponse || !Array.isArray(path) || !path.includes("marketplace_listing_sets")) continue;
    const data = object(root?.data);
    const listing = object(object(data?.node)?.canonical_listing);
    if (listing && object(listing.marketplace_listing_seller)?.id === sellerId && typeof listing.id === "string") ids.add(listing.id);
    if (object(data?.page_info)?.has_next_page === false) complete = true;
  }
  return { ids: [...ids], complete, sellerName };
}
function parseResponses(body: string): unknown[] {
  try { return [JSON.parse(body.replace(/^for\s*\(;;\);\s*/, ""))]; }
  catch { return body.split("\n").flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } }); }
}
async function embedded(page: Page) {
  return page.locator('script[type="application/json"]').evaluateAll(nodes => nodes.flatMap(node => {
    try { return [JSON.parse(node.textContent || "")]; } catch { return []; }
  }));
}

export async function captureMarketplace(profileUrl: string, options: { browserDir?: string; channel?: string } = {}): Promise<MarketplaceCapture> {
  const sellerId = marketplaceProfileId(profileUrl);
  const browser = options.browserDir ? null : await chromium.launch({ headless: true, channel: options.channel });
  const context = browser ? await browser.newContext({ locale: "en-CA" }) : await chromium.launchPersistentContext(options.browserDir!, { headless: false, channel: options.channel, locale: "en-CA" });
  const page = await context.newPage();
  let payloads: unknown[] = [];
  const inFlight = new Set<Promise<void>>();
  page.on("response", response => {
    if (!["facebook.com", "www.facebook.com"].includes(new URL(response.url()).hostname) || !response.headers()["content-type"]?.includes("json")) return;
    const pending = response.text().then(body => { payloads.push(...parseResponses(body)); }).catch(() => {}).finally(() => inFlight.delete(pending));
    inFlight.add(pending);
  });
  const settle = async () => { await Promise.all([...inFlight]); payloads.push(...await embedded(page)); };
  try {
    await page.goto(`https://www.facebook.com/marketplace/profile/${sellerId}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
    if (options.browserDir) {
      console.error("Browser opened. Sign in if Facebook asks; capture starts when the seller’s listings appear (up to 5 minutes).");
      await page.locator('a[href*="/marketplace/item/"]').first().waitFor({ timeout: 300000 });
    } else {
      await page.locator('a[href*="/marketplace/item/"]').first().waitFor({ timeout: 30000 });
    }
    const ids = new Set<string>();
    let complete = false;
    let sellerName = "";
    for (let scroll = 0; scroll < 300; scroll++) {
      await settle();
      const current = profileListingPage(payloads, sellerId);
      payloads = [];
      current.ids.forEach(id => ids.add(id));
      if (current.sellerName) sellerName = current.sellerName;
      complete ||= current.complete;
      if (complete) break;
      await page.evaluate(() => {
        const root = document.querySelector('[role="dialog"]') ?? document.body;
        const scroller = [...root.querySelectorAll<HTMLElement>("div")].find(element =>
          element.scrollHeight > element.clientHeight + 100 && element.clientHeight > 200 &&
          ["auto", "scroll"].includes(getComputedStyle(element).overflowY));
        if (scroller) scroller.scrollTop = scroller.scrollHeight;
        else window.scrollTo(0, document.body.scrollHeight);
      });
      await page.waitForTimeout(1500);
    }
    if (!complete) throw new Error("Could not verify the end of this seller’s listings. No import created; Facebook may require sign-in or have changed its page.");
    const listings: MarketplaceCapture["listings"] = [];
    for (const id of ids) {
      payloads = [];
      await page.goto(`https://www.facebook.com/marketplace/item/${id}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForTimeout(1500);
      await settle();
      const listing = listingFromPayload(payloads, id, sellerId);
      listings.push(listing);
      if (!sellerName) for (const payload of payloads) walk(payload, record => {
        const seller = object(record.marketplace_listing_seller);
        if (seller?.id === sellerId && typeof seller.name === "string") sellerName = seller.name;
      });
    }
    return marketplaceCaptureSchema.parse({ profileUrl, sellerName, complete: true, listings });
  } catch (error) {
    throw new Error(`Facebook capture failed: ${error instanceof Error ? error.message : "Unknown error"}. No welcome link was created.`, { cause: error });
  } finally {
    await context.close();
    await browser?.close();
  }
}
