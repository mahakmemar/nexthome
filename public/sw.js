const CACHE = "swapcommunity-offline-v1";
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(["/offline.html", "/icons/icon-192.png"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("swapcommunity-offline-") && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
// Never cache accounts, API responses, messages, or listings. Offline is a neutral page.
self.addEventListener("fetch", event => {
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match("/offline.html")));
  }
});
self.addEventListener("push", event => {
  let notice;
  try { notice = event.data?.json(); } catch { /* Use the generic message. */ }
  event.waitUntil(self.registration.showNotification(notice?.title || "SwapCommunity", {
    body: notice?.body || "You have an update. Open SwapCommunity to see it.",
    icon: "/icons/icon-192.png", badge: "/icons/badge.png",
    tag: notice?.tag || "swapcommunity-update", data: { url: notice?.url || "/account" },
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const candidate = new URL(event.notification.data?.url || "/account", self.location.origin);
  const url = candidate.origin === self.location.origin && /^\/(ads\/[^/]+|account)\/?$/.test(candidate.pathname)
    ? candidate.href : new URL("/account", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async windows => {
    const existing = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (existing) { await existing.navigate(url); return existing.focus(); }
    return self.clients.openWindow(url);
  }));
});
self.addEventListener("message", event => {
  if (event.data === "clear-notifications") event.waitUntil(self.registration.getNotifications().then(notices => notices.forEach(notice => notice.close())));
});
