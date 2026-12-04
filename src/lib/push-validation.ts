import { ECDH } from "node:crypto";
import type { PushSubscription } from "web-push";

// Allow only browser push providers, never arbitrary URLs or private network targets.
export function pushProvider(url: URL) {
  if (url.hostname === "fcm.googleapis.com" && ["/fcm/send/", "/wp/", "/preprod/wp/"].some(prefix => url.pathname.startsWith(prefix))) return "google";
  if (url.hostname === "jmt17.google.com" && url.pathname.startsWith("/fcm/send/")) return "google";
  if (["updates.push.services.mozilla.com", "updates-autopush.stage.mozaws.net", "updates-autopush.dev.mozaws.net"].includes(url.hostname) && url.pathname.startsWith("/wpush/")) return "mozilla";
  if (url.hostname.endsWith(".push.apple.com")) return "apple";
  if (url.hostname.endsWith(".notify.windows.com") && url.pathname === "/w/") return "microsoft";
  return null;
}

export function validSubscription(value: unknown): PushSubscription | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as PushSubscription;
  try {
    const url = new URL(candidate.endpoint);
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash || candidate.endpoint.length > 4096 || !pushProvider(url)) return null;
    const { p256dh, auth } = candidate.keys;
    if (!/^[A-Za-z0-9_-]+$/.test(p256dh) || !/^[A-Za-z0-9_-]+$/.test(auth)) return null;
    if (Buffer.from(p256dh, "base64url").length !== 65 || Buffer.from(auth, "base64url").length !== 16) return null;
    ECDH.convertKey(Buffer.from(p256dh, "base64url"), "prime256v1");
    return { endpoint: url.href, keys: { p256dh, auth } };
  } catch { return null; }
}
