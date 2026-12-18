/* global chrome */
export const LIFETIME = 15 * 60 * 1000;
export const FACEBOOK_URL = "https://www.facebook.com/marketplace/create/item/";
export function appOrigins() {
  return new Set(chrome.runtime.getManifest().host_permissions.map(pattern => new URL(pattern).origin));
}
export function isComposer(url) {
  try { const parsed = new URL(url); return parsed.origin === "https://www.facebook.com" && /^\/marketplace\/create\/item\/?$/.test(parsed.pathname); } catch { return false; }
}
export function checkedListing(value, origin) {
  if (!value || value.version !== 1 || !/^[a-zA-Z0-9_-]{1,128}$/.test(value.adId)) throw new Error("Invalid listing");
  if (typeof value.title !== "string" || !value.title.trim() || value.title.length > 500 || typeof value.description !== "string" || value.description.length > 30000) throw new Error("Invalid listing text");
  if (!Number.isFinite(value.price) || value.price < 0 || value.currency !== "CAD") throw new Error("Invalid price");
  const adUrl = new URL(`/ads/${value.adId}`, origin).href, appUrl = new URL("/", origin).href;
  if (value.adUrl !== adUrl || value.appUrl !== appUrl || !value.description.split("\n").includes(adUrl) || !value.description.split("\n").includes(appUrl)) throw new Error("Invalid pickup links");
  if (!Array.isArray(value.photoUrls) || value.photoUrls.length > 15 || !value.photoUrls.every(photo => {
    try { const url = new URL(photo); return url.origin === origin && /^\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/.test(url.pathname) && !url.username && !url.password && !url.search && !url.hash; } catch { return false; }
  })) throw new Error("Invalid listing photos");
  return { version: 1, adId: value.adId, title: value.title, description: value.description, price: value.price, currency: "CAD", adUrl, appUrl, photoUrls: value.photoUrls, photoCount: Number.isSafeInteger(value.photoCount) ? value.photoCount : value.photoUrls.length };
}
