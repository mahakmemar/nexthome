export const MARKETPLACE_INSTALL_INTENT_KEY = "swap-marketplace-install";
export function rememberMarketplaceInstall(adUrl: string) {
  try {
    const adId = new URL(adUrl).pathname.match(/^\/ads\/([a-zA-Z0-9_-]{1,128})$/)?.[1];
    if (adId) sessionStorage.setItem(MARKETPLACE_INSTALL_INTENT_KEY, JSON.stringify({ adId, startedAt: Date.now() }));
  } catch { /* Installation still works if storage is unavailable; the user returns manually. */ }
}
export function clearMarketplaceInstall() {
  try { sessionStorage.removeItem(MARKETPLACE_INSTALL_INTENT_KEY); } catch { /* Private browsing may block storage. */ }
}
