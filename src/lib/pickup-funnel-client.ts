"use client";

type Entry = { clientId: string; token?: string; touchedAt: number; clicked?: boolean };
type ClientStage = "pickup_clicked" | "sign_in_opened" | "email_left";
const pending = new Map<string, Promise<void>>();
const IDLE = 30 * 60_000;
const key = (adId: string) => `swap-pickup-funnel:${adId}`;
function load(adId: string): Entry | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key(adId)) ?? "null");
    return value && /^[a-f0-9]{32}$/.test(value.clientId) && value.touchedAt > Date.now() - IDLE ? value : null;
  } catch { return null; }
}
function save(adId: string, value: Entry) {
  try { sessionStorage.setItem(key(adId), JSON.stringify(value)); } catch { /* Tracking is optional. */ }
}
function adFromNext(next?: string) {
  if (!next) return null;
  try { const url = new URL(next, location.origin); return url.origin === location.origin ? url.pathname.match(/^\/ads\/([^/]+)$/)?.[1] ?? null : null; }
  catch { return null; }
}

export function recordVisibleAd(adId: string) {
  const entry = load(adId) ?? { clientId: Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join(""), touchedAt: Date.now() };
  save(adId, { ...entry, touchedAt: Date.now() });
  const request = fetch(`/api/ads/${encodeURIComponent(adId)}/view`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ journeyId: entry.clientId }), keepalive: true,
  }).then(response => {
    const token = response.headers.get("x-swap-pickup-journey");
    if (response.ok && token) save(adId, { ...(load(adId) ?? entry), token, clientId: response.headers.get("x-swap-pickup-client") ?? entry.clientId, touchedAt: Date.now() });
  }).catch(() => {});
  pending.set(adId, request);
}

export function recordPickupClientStage(adId: string, stage: ClientStage, unloading = false) {
  const entry = load(adId);
  if (!entry) return;
  save(adId, { ...entry, touchedAt: Date.now(), ...(stage === "pickup_clicked" ? { clicked: true } : {}) });
  if (stage !== "pickup_clicked" && !entry.clicked) return;
  const send = async () => {
    const current = load(adId);
    if (!current?.token) return;
    const body = JSON.stringify({ token: current.token, stage });
    await fetch("/api/pickup-funnel", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {
      if (unloading) {
        try { navigator.sendBeacon("/api/pickup-funnel", new Blob([body], { type: "application/json" })); } catch { /* Best effort on exit. */ }
      }
    });
  };
  if (unloading && entry.token) { void send(); return; }
  const request = (pending.get(adId) ?? Promise.resolve()).then(send).catch(() => {});
  pending.set(adId, request);
}

export function recordPickupAuthStage(next: string | undefined, stage: "sign_in_opened" | "email_left", unloading = false) {
  const adId = adFromNext(next);
  if (adId) recordPickupClientStage(adId, stage, unloading);
}
export async function pickupAuthToken(next?: string, waitForTracking = false) {
  const adId = adFromNext(next);
  if (!adId) return undefined;
  // Give an in-flight view/click a short chance to finish, without holding up authentication.
  const tracking = pending.get(adId) ?? Promise.resolve();
  if (waitForTracking) await tracking;
  else await Promise.race([tracking, new Promise(resolve => setTimeout(resolve, 250))]);
  const entry = load(adId);
  return entry?.clicked ? entry.token : undefined;
}
export async function pickupAuthHeaders(next?: string): Promise<Record<string, string>> {
  const token = await pickupAuthToken(next);
  return token ? { "x-swap-pickup-journey": token } : {};
}
