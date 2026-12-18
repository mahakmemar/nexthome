import "dotenv/config";
import { parseArgs } from "node:util";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { marketplaceCaptureSchema, marketplaceProfileId, importMarketplaceDrafts, marketplaceImportableListings, marketplacePickupDetails } from "../src/lib/marketplace-import";
import { db } from "../src/lib/db";
import { detectImageType, saveUpload } from "../src/lib/uploads";
import { MAX_PHOTOS, MAX_UPLOAD_BYTES } from "../src/lib/photos";
import path from "node:path";

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  "pickup-address": { type: "string" }, "public-area": { type: "string" }, "admin-id": { type: "string" }, "cad-price": { type: "string", multiple: true }, input: { type: "string" }, output: { type: "string" },
  "capture-only": { type: "boolean" }, "skip-non-cad": { type: "boolean" }, "browser-dir": { type: "string" }, channel: { type: "string" }, help: { type: "boolean" },
} });
async function downloadPhoto(input: string) {
  const url = new URL(input);
  if (url.protocol !== "https:" || url.port || url.username || url.password || !["fbcdn.net", "fbsbx.com"].some(host => url.hostname.endsWith(`.${host}`))) {
    throw new Error("Listing photo is not hosted on Facebook’s image CDN");
  }
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30000) });
  if (!response.ok || !response.body) throw new Error(`Photo download failed (${response.status})`);
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  const reader = response.body.getReader();
  while (true) {
    const { done, value: chunk } = await reader.read();
    if (done) break;
    bytes += chunk.length;
    if (bytes > MAX_UPLOAD_BYTES) { await reader.cancel(); throw new Error("Listing photo exceeds 5 MB"); }
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);
  if (!detectImageType(buffer)) throw new Error("Listing photo is not a JPEG, PNG or WebP image");
  return sharp(buffer, { limitInputPixels: 40_000_000 }).rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
}
async function main() {
  if (values.help) {
    console.log(`Usage: npm run marketplace:import -- <seller-profile-url> --admin-id <id>
  --output capture.json    Save a capture for transfer or retry (file must not exist)
  --capture-only           Capture without modifying the application database; requires --output
  --pickup-address <text>  Set a shared pickup address and remove duplicate location lines
  --public-area <text>     Set the shared public city/neighborhood
  --cad-price <id>=<price> Override one listing’s price in CAD; repeat for more listings
  --skip-non-cad           Explicitly omit listings priced in another currency
  --input capture.json     Import a previously saved complete capture instead of opening Facebook
  --browser-dir <dir>      Use a dedicated visible browser profile (sign in there if needed)
  --channel chrome         Use installed Google Chrome instead of Playwright Chromium
Loads DATABASE_URL, UPLOAD_DIR, APP_URL and SESSION_SECRET from the environment/.env.
Prints a private welcome link. Does not message the seller or publish ads.`);
    return;
  }
  if (values["capture-only"] && !values.output) throw new Error("--capture-only requires --output");
  if (!values.input && positionals.length !== 1) throw new Error("Supply one seller profile URL, or --input capture.json");
  if (values.input && positionals.length) throw new Error("Use a profile URL or --input, not both");
  if (!values["capture-only"]) {
    if (!values["admin-id"]) throw new Error("--admin-id is required");
    const admin = await db.user.findUnique({ where: { id: values["admin-id"] }, select: { isAdmin: true } });
    if (!admin?.isAdmin) throw new Error("--admin-id must identify an existing administrator");
    if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) throw new Error("Set SESSION_SECRET before importing");
    if (!process.env.APP_URL) throw new Error("Set APP_URL to the target site before importing");
  }
  const capture = values.input ? marketplaceCaptureSchema.parse(JSON.parse(await readFile(values.input, "utf8")))
    : await (await import("./marketplace-capture")).captureMarketplace(positionals[0], { browserDir: values["browser-dir"], channel: values.channel });
  if (values.output) await writeFile(values.output, JSON.stringify(capture, null, 2), { flag: "wx", mode: 0o600 });
  if (values["capture-only"]) { console.log(`Captured ${capture.listings.length} listings in ${values.output}`); return; }
  const profileId = marketplaceProfileId(capture.profileUrl);
  const existing = await db.welcomeInvite.findUnique({ where: { sourceProfileId: profileId } });
  if (existing?.revokedAt) throw new Error("This seller’s welcome link was revoked");
  const seen = new Set<string>(existing ? JSON.parse(existing.sourceListingIds) : []);
  const cadPrices = Object.fromEntries((values["cad-price"] ?? []).map(value => {
    const match = /^(\d+)=(\d+(?:\.\d{1,2})?)$/.exec(value);
    if (!match) throw new Error("Use --cad-price <listing-id>=<CAD amount>");
    return [match[1], Number(match[2])];
  }));
  const { items: available, skippedCurrency } = marketplaceImportableListings(capture, values["skip-non-cad"], cadPrices);
  const fresh = available.filter(item => { if (seen.has(item.id)) return false; seen.add(item.id); return true; });
  const saved: string[] = [];
  let committed = false;
  try {
    const items = [];
    for (const item of fresh) {
      console.error(`Importing listing ${item.id}: ${item.title}`);
      const photos: string[] = [];
      for (const photo of item.photos.slice(0, MAX_PHOTOS)) {
        const data = await downloadPhoto(photo);
        const name = `${randomUUID()}.webp`;
        await saveUpload(name, data); saved.push(name); photos.push(`/uploads/${name}`);
      }
      if (item.title.length > 25 || item.description.length > 1000 || item.photos.length > MAX_PHOTOS) console.error(`Listing ${item.id}: fitted to app limits (25 title characters, 1000 description characters, ${MAX_PHOTOS} photos). Original data remains in --output if provided.`);
      const pickup = marketplacePickupDetails(item.description, values["pickup-address"], values["public-area"] || item.publicArea);
      items.push({ sourceId: item.id, data: {
        title: item.title.slice(0, 25), photos,
        ...pickup, description: pickup.description.slice(0, 1000),
        latitude: null, longitude: null,
        size: "M" as const, price: item.price, priceMode: "charge" as const,
      } });
    }
    const result = await importMarketplaceDrafts({ profileId, sellerName: capture.sellerName, createdById: values["admin-id"]!, items });
    committed = true;
    console.log(JSON.stringify({ url: `${process.env.APP_URL!.replace(/\/$/, "")}/welcome#${result.token}`, added: result.added,
      existing: available.length - result.added, unavailable: capture.listings.filter(item => item.status !== "available").length, skippedCurrency, priceOverrides: Object.keys(cadPrices).length, expiresAt: result.expiresAt }, null, 2));
  } finally {
    if (!committed) for (const name of saved) await unlink(path.resolve(process.env.UPLOAD_DIR || "uploads", name)).catch(() => {});
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Import failed"); process.exitCode = 1; }).finally(() => db.$disconnect());
