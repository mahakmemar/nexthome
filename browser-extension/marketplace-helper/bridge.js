/* global chrome */
(() => {
  if (window !== window.top) return;
  if (globalThis.__swapMarketplaceBridge) { window.postMessage({ source: "swap-marketplace-extension", type: "AVAILABLE" }, location.origin); return; }
  globalThis.__swapMarketplaceBridge = true;
  let lastStartClick = 0, busy = false;
  document.addEventListener("click", event => {
    if (event.isTrusted && event.target instanceof Element && event.target.closest("[data-swap-marketplace-start]")) lastStartClick = Date.now();
  }, true);
  const reply = (requestId, data) => window.postMessage({ source: "swap-marketplace-extension", requestId, ...data }, location.origin);
  window.addEventListener("message", async event => {
    const data = event.data;
    if (event.source !== window || event.origin !== location.origin || data?.source !== "swap-marketplace-app" || typeof data.requestId !== "string" || data.requestId.length > 100) return;
    if (data.type === "PING") { reply(data.requestId, { type: "READY", version: chrome.runtime.getManifest().version }); return; }
    if (data.type !== "START" || busy || Date.now() - lastStartClick > 2000 || !/^[a-zA-Z0-9_-]{1,128}$/.test(data.adId)) return;
    lastStartClick = 0; busy = true;
    try {
      const response = await fetch(`/api/ads/${encodeURIComponent(data.adId)}/marketplace`, { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error("Sign in as this ad's seller and try again.");
      const result = await chrome.runtime.sendMessage({ type: "START_LISTING", listing: await response.json() });
      reply(data.requestId, { type: "STARTED", ...result });
    } catch (error) { reply(data.requestId, { type: "STARTED", ok: false, error: error.message || "Could not prepare listing" }); }
    finally { busy = false; }
  });
  window.postMessage({ source: "swap-marketplace-extension", type: "AVAILABLE" }, location.origin);
})();
