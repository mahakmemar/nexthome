import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { listingShareMetadata } from "../src/lib/listing-share";
import { GET } from "../src/app/share-images/[name]/route";

const first = "/uploads/00000000-0000-0000-0000-000000000001.webp";
const second = "/uploads/00000000-0000-0000-0000-000000000002.webp";
const ad = { id: "test-ad", title: "A useful chair", description: "A clean chair.\n  Ready for pickup.", photos: JSON.stringify([first, second]), isPaused: false, status: "ACTIVE" as const, price: 25, publicArea: "Mount Pleasant, Vancouver" };

test("Facebook preview uses the first photo, absolute canonical URL and known image dimensions", () => {
  const metadata = listingShareMetadata(ad, "https://theswapcommunity.com");
  assert.equal(metadata.alternates?.canonical, "https://theswapcommunity.com/ads/test-ad");
  assert.equal(metadata.openGraph?.title, `${ad.title} – ${ad.publicArea}`);
  assert.equal(metadata.description?.replace(/\s/g, " "), "A clean chair. Ready for pickup. · CAD 25 · Pickup: Mount Pleasant, Vancouver. Choose an available pickup time on SwapCommunity to arrange pickup.");
  assert.deepEqual(metadata.openGraph?.images, [{ url: "https://theswapcommunity.com/share-images/00000000-0000-0000-0000-000000000001.jpg", width: 1200, height: 630, type: "image/jpeg", alt: ad.title }]);
  const changed = listingShareMetadata({ ...ad, photos: JSON.stringify([second, first]) }, "https://theswapcommunity.com");
  assert.notDeepEqual(changed.openGraph?.images, metadata.openGraph?.images);
});

test("paused and missing listings do not disclose listing titles, descriptions or images", () => {
  for (const listing of [null, { ...ad, isPaused: true }, { ...ad, status: "CLAIMED" as const }, { ...ad, status: "COMPLETED" as const }]) {
    const metadata = listingShareMetadata(listing, "https://theswapcommunity.com");
    assert.deepEqual(metadata.robots, { index: false, follow: false });
    assert.equal(metadata.openGraph, undefined);
    assert.equal(JSON.stringify(metadata).includes(ad.title), false);
    assert.equal(JSON.stringify(metadata).includes(first), false);
  }
});

test("invalid first photos do not inject URLs, select a different photo or break the listing", () => {
  for (const photos of ["bad-json", "null", "{}", "[]", JSON.stringify([null, second]), JSON.stringify(["javascript:alert(1)"]), JSON.stringify(["https://private.test/image.jpg"]), JSON.stringify(["/uploads/../secret.webp"])]) {
    assert.deepEqual(listingShareMetadata({ ...ad, photos }, "https://theswapcommunity.com").openGraph?.images, [{ url: "https://theswapcommunity.com/images/listing-share-fallback.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "SwapCommunity – local finds and easy pickups" }]);
  }
  const demo = "https://picsum.photos/seed/chair/900/700";
  assert.deepEqual(listingShareMetadata({ ...ad, photos: JSON.stringify([demo]) }, "https://theswapcommunity.com").openGraph?.images, [{ url: demo, alt: ad.title }]);
});

test("a public JPEG preview preserves the cover image and has Facebook-compatible dimensions", async () => {
  const id = randomUUID();
  const path = `uploads/${id}.webp`;
  await mkdir("uploads", { recursive: true });
  await writeFile(path, await sharp({ create: { width: 300, height: 600, channels: 3, background: "#ff0000" } }).webp().toBuffer(), { flag: "wx" });
  try {
    const response = await GET(new Request("http://localhost/"), { params: Promise.resolve({ name: `${id}.jpg` }) });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "image/jpeg");
    assert.match(response.headers.get("Cache-Control")!, /immutable/);
    const image = Buffer.from(await response.arrayBuffer());
    const metadata = await sharp(image).metadata();
    assert.equal(metadata.format, "jpeg");
    assert.equal(metadata.width, 1200);
    assert.equal(metadata.height, 630);
    const pixel = await sharp(image).extract({ left: 600, top: 315, width: 1, height: 1 }).raw().toBuffer();
    assert.ok(pixel[0] > 240 && pixel[1] < 15 && pixel[2] < 15);
    // Contain fitting keeps the whole portrait, without stretching or cropping.
    const border = await sharp(image).extract({ left: 10, top: 315, width: 1, height: 1 }).raw().toBuffer();
    assert.ok(border[0] > 230 && border[1] > 230 && border[2] > 230);
  } finally { await unlink(path); }
});

test("the preview image handler rejects missing images, other files and path traversal", async () => {
  for (const name of ["../secret.jpg", "secret.jpg", "00000000-0000-0000-0000-000000000003.webp", "00000000-0000-0000-0000-000000000003.jpg"]) {
    const response = await GET(new Request("http://localhost/"), { params: Promise.resolve({ name }) });
    assert.equal(response.status, 404);
  }
});


test("metadata includes free and seller-paid prices, public area fallback, and excludes private data", () => {
  const listing = { ...ad, publicArea: null, address: "123 Hidden Street", doorCode: "private-code", photos: "[]" };
  const metadata = listingShareMetadata({ ...listing, price: 0 }, "https://theswapcommunity.com");
  assert.equal(metadata.openGraph?.title, `${ad.title} – Local pickup`);
  assert.match(metadata.description!, /Free/);
  assert.equal((metadata.openGraph as { type: string }).type, "website");
  assert.equal(metadata.openGraph?.siteName, "SwapCommunity");
  assert(!JSON.stringify(metadata).includes(listing.address)); assert(!JSON.stringify(metadata).includes(listing.doorCode));
  assert.match(listingShareMetadata({ ...listing, price: -20 }, "https://theswapcommunity.com").description!, /Seller pays CAD\s20/);
});

test("fallback image is a public 1200 by 630 JPEG", async () => {
  const meta = await sharp("public/images/listing-share-fallback.jpg").metadata();
  assert.equal(meta.format, "jpeg"); assert.equal(meta.width, 1200); assert.equal(meta.height, 630);
});
