/* global chrome */
import { activateAppTabs } from "./onboarding.js";
import { LIFETIME, FACEBOOK_URL, appOrigins, isComposer, checkedListing } from "./protocol.js";
const key = id => `listing:${id}`;
async function cleanup() {
  const all = await chrome.storage.session.get(null);
  await chrome.storage.session.remove(Object.keys(all).filter(name => name.startsWith("listing:") && all[name].expiresAt <= Date.now()));
}
async function jobFor(sender) {
  if (sender.frameId !== 0 || !sender.tab?.id || !isComposer(sender.url)) throw new Error("Open the Marketplace item form");
  const name = key(sender.tab.id), job = (await chrome.storage.session.get(name))[name];
  if (!job || job.expiresAt <= Date.now()) { await chrome.storage.session.remove(name); throw new Error("No prepared listing for this tab. Return to SwapCommunity and try again."); }
  return job;
}
async function handle(message, sender) {
  if (message?.type === "START_LISTING") {
    if (sender.frameId !== 0 || !sender.tab?.id || !appOrigins().has(new URL(sender.url).origin)) throw new Error("Open your ad on SwapCommunity");
    const listing = checkedListing(message.listing, new URL(sender.url).origin);
    await cleanup();
    const tab = await chrome.tabs.create({ url: "about:blank", active: true });
    try {
      await chrome.storage.session.set({ [key(tab.id)]: { listing, expiresAt: Date.now() + LIFETIME, done: false } });
      await chrome.tabs.update(tab.id, { url: FACEBOOK_URL });
    } catch (error) { await chrome.tabs.remove(tab.id).catch(() => {}); await chrome.storage.session.remove(key(tab.id)); throw error; }
    return { ok: true };
  }
  if (message?.type === "GET_LISTING") { const job = await jobFor(sender); return { ok: true, listing: job.listing, done: job.done }; }
  if (message?.type === "GET_PHOTO") {
    const job = await jobFor(sender);
    if (job.done || !Number.isInteger(message.index) || message.index < 0 || message.index >= Math.min(10, job.listing.photoUrls.length)) throw new Error("Photo unavailable");
    const response = await fetch(job.listing.photoUrls[message.index], { credentials: "omit", redirect: "error", signal: AbortSignal.timeout(10000) });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw new Error("Could not transfer photo");
    const blob = await response.blob();
    if (!blob.size || blob.size > 6 * 1024 * 1024) throw new Error("Photo is too large");
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const drawing = canvas.getContext("2d");
    drawing.fillStyle = "white"; drawing.fillRect(0, 0, bitmap.width, bitmap.height); drawing.drawImage(bitmap, 0, 0); bitmap.close();
    const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 });
    const bytes = new Uint8Array(await jpeg.arrayBuffer());
    if (bytes.length > 8 * 1024 * 1024) throw new Error("Converted photo is too large");
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 16384) binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
    return { ok: true, data: btoa(binary), type: "image/jpeg", name: `swapcommunity-${message.index + 1}.jpg` };
  }
  if (message?.type === "FINISHED") {
    const job = await jobFor(sender);
    await chrome.storage.session.set({ [key(sender.tab.id)]: { ...job, done: true } });
    return { ok: true };
  }
  throw new Error("Unknown helper request");
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  handle(message, sender).then(respond).catch(error => respond({ ok: false, error: error.message || "Marketplace helper unavailable" }));
  return true;
});
chrome.tabs.onRemoved.addListener(id => { void chrome.storage.session.remove(key(id)); });
void cleanup();

chrome.runtime.onInstalled.addListener(details => {
  if (details.reason === "install" || details.reason === "update") void activateAppTabs(details.reason).catch(() => {});
});
