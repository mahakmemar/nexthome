/** Only a real Chrome Web Store detail page may become the public install destination. */
export function validMarketplaceStoreUrl(raw?: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const url = new URL(raw.trim());
    if (url.origin !== "https://chromewebstore.google.com" || url.username || url.password || !/^\/detail\/(?:[a-z0-9-]+\/)?[a-p]{32}\/?$/.test(url.pathname)) return null;
    url.search = ""; url.hash = "";
    return url.href;
  } catch { return null; }
}
export function marketplaceStoreUrl() { return validMarketplaceStoreUrl(process.env.MARKETPLACE_CHROME_STORE_URL); }
