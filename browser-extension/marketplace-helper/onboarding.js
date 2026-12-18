/* global chrome */
/** Activate the bridge in existing app tabs without refreshing or losing the user's place. */
export async function activateAppTabs(reason) {
  const patterns = chrome.runtime.getManifest().host_permissions;
  const tabs = await chrome.tabs.query({ url: patterns });
  const candidates = await Promise.all(tabs.map(async tab => {
    try {
      const [read] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => {
        try { return JSON.parse(sessionStorage.getItem("swap-marketplace-install") || "null"); } catch { return null; }
      } });
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["bridge.js"] });
      const pending = read?.result;
      return pending && /^[a-zA-Z0-9_-]{1,128}$/.test(pending.adId) && Number.isFinite(pending.startedAt) && pending.startedAt <= Date.now() && Date.now() - pending.startedAt < 10 * 60 * 1000 ? { tab, startedAt: pending.startedAt } : null;
    } catch { return null; } // Closed tabs and user-restricted site access are left alone.
  }));
  if (reason !== "install") return;
  const selected = candidates.filter(Boolean).sort((a, b) => b.startedAt - a.startedAt)[0];
  if (selected) {
    await chrome.tabs.update(selected.tab.id, { active: true });
    await chrome.windows.update(selected.tab.windowId, { focused: true }).catch(() => {});
  }
}
