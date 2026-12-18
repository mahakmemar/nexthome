import assert from "node:assert/strict";
import { test } from "node:test";
import { listingFromPayload } from "../scripts/marketplace-capture";
import { marketplaceCaptureSchema, marketplaceProfileId } from "../src/lib/marketplace-import";
const profileUrl = "https://www.facebook.com/marketplace/profile/61576827448389/";
const sellerId = marketplaceProfileId(profileUrl);
const listing = { id: "123456", marketplace_listing_seller: { id: sellerId, name: "Seller" },
  marketplace_listing_title: "Oak chair", redacted_description: { text: "A chair in good condition" },
  listing_price: { amount: "25.50", currency: "CAD" }, is_sold: false, is_pending: false,
  location: { reverse_geocode: { city: "Surrey", state: "BC" } },
  listing_photos: [{ image: { uri: "https://scontent.xx.fbcdn.net/photo.jpg" } }],
};
test("capture extracts listing details, public city and price without inventing a pickup address", () => {
  const result = listingFromPayload([{ data: { listing } }], listing.id, sellerId);
  assert.equal(result.status, "available");
  if (result.status !== "available") throw new Error("Expected available");
  assert.equal(result.price, 25.50);
  assert.equal(result.publicArea, "Surrey, BC");
  assert.equal("address" in result, false);
  assert.equal(result.photos.length, 1);
});
test("capture skips sold/pending even when their detail fields are absent; rejects unknown status and unrelated sellers", () => {
  for (const status of ["sold", "pending"] as const) assert.equal(listingFromPayload([{ id: listing.id, marketplace_listing_seller: listing.marketplace_listing_seller, [`is_${status}`]: true }], listing.id, sellerId).status, status);
  assert.throws(() => listingFromPayload([{ ...listing, is_sold: undefined }], listing.id, sellerId), /availability/);
  assert.throws(() => listingFromPayload([listing], listing.id, "999"), /seller/);
  const usd = listingFromPayload([{ ...listing, listing_price: { amount: "25", currency: "USD" } }], listing.id, sellerId);
  if (usd.status === "available") assert.equal(usd.currency, "USD");
});
test("import refuses incomplete captures, external profiles, missing price, and listings from a different seller", () => {
  const capture = { profileUrl, sellerName: "Seller", complete: true, listings: [listingFromPayload([listing], listing.id, sellerId)] };
  assert(marketplaceCaptureSchema.safeParse(capture).success);
  assert(!marketplaceCaptureSchema.safeParse({ ...capture, complete: false }).success);
  assert(!marketplaceCaptureSchema.safeParse({ ...capture, listings: [{ ...capture.listings[0], sellerId: "999" }] }).success);
  assert.throws(() => marketplaceProfileId("https://evil.test/marketplace/profile/123/"));
  assert.throws(() => listingFromPayload([{ ...listing, listing_price: {} }], listing.id, sellerId));
});

test("pagination completeness comes only from the seller’s listing connection, excluding recommendations and comments", async () => {
  const { profileListingPage } = await import("../scripts/marketplace-capture");
  const connection = { edges: [{ node: listing }], page_info: { has_next_page: false } };
  assert.deepEqual(profileListingPage([{ recommended_listings: connection, user: { id: sellerId, name: "Seller", comments: connection } }], sellerId), { ids: [], complete: false, sellerName: "Seller" });
  assert.deepEqual(profileListingPage([{ user: { id: sellerId, name: "Seller", marketplace_listings: connection } }], sellerId), { ids: [listing.id], complete: true, sellerName: "Seller" });
  assert.equal(profileListingPage([{ user: { id: sellerId, marketplace_listings: { ...connection, page_info: { has_next_page: true } } } }], sellerId).complete, false);
});

test("live Facebook layout splits photos from details and uses canonical_listing plus deferred pagination", async () => {
  const { profileListingPage } = await import("../scripts/marketplace-capture");
  const { listing_photos, ...details } = listing;
  const parsed = listingFromPayload([{ data: { target: details } }, { data: { target: { id: listing.id, listing_photos } } }], listing.id, sellerId);
  assert.equal(parsed.status, "available");
  if (parsed.status === "available") assert.equal(parsed.photos.length, 1);
  const response = [
    { data: { node: { id: sellerId, marketplace_listing_sets: { edges: [{ node: { canonical_listing: listing } }] } } } },
    { path: ["node", "marketplace_listing_sets"], data: { page_info: { has_next_page: false } } },
  ];
  assert.deepEqual(profileListingPage(response, sellerId), { ids: [listing.id], complete: true, sellerName: "Seller" });
  assert.equal(profileListingPage(response.slice(1), sellerId).complete, false);
});

test("a foreign-currency listing stays intact in a capture and requires an explicit import decision", async () => {
  const { marketplaceImportableListings } = await import("../src/lib/marketplace-import");
  const cad = listingFromPayload([listing], listing.id, sellerId);
  const usd = listingFromPayload([{ ...listing, id: "900123", listing_price: { amount: "10.00", currency: "USD" } }], "900123", sellerId);
  const capture = marketplaceCaptureSchema.parse({ profileUrl, sellerName: "Seller", complete: true, listings: [cad, usd] });
  assert.throws(() => marketplaceImportableListings(capture), /Prices were not converted/);
  assert.deepEqual(marketplaceImportableListings(capture, true), { items: [cad], skippedCurrency: 1 });
});

test("a per-listing CAD price override leaves the original captured currency and other listings unchanged", async () => {
  const { marketplaceImportableListings } = await import("../src/lib/marketplace-import");
  const usd = listingFromPayload([{ ...listing, listing_price: { amount: "10.00", currency: "USD" } }], listing.id, sellerId);
  const capture = marketplaceCaptureSchema.parse({ profileUrl, sellerName: "Seller", complete: true, listings: [usd] });
  const converted = marketplaceImportableListings(capture, false, { [listing.id]: 10 });
  assert.equal(converted.items[0].currency, "CAD");
  assert.equal(converted.items[0].price, 10);
  if (capture.listings[0].status === "available") assert.equal(capture.listings[0].currency, "USD");
  assert.throws(() => marketplaceImportableListings(capture, false, { "999": 10 }), /Invalid CAD price/);
});

test("a supplied pickup address moves repeated location lines out of descriptions without removing collection instructions", async () => {
  const { marketplacePickupDetails } = await import("../src/lib/marketplace-import");
  const description = "A lovely chair.\n\nPickup: East 46th Ave and Doman St, Vancouver\nPick up location east 46th ave and Doman street\nPlease bring help for pickup.";
  const updated = marketplacePickupDetails(description, "East 46th Ave and Doman St, Vancouver", "Vancouver, BC");
  assert.equal(updated.address, "East 46th Ave and Doman St, Vancouver");
  assert.equal(updated.publicArea, "Vancouver, BC");
  assert.equal(updated.description, "A lovely chair.\n\nPlease bring help for pickup.");
  assert.equal(marketplacePickupDetails(description).description, description);
});
