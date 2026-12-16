"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { currentLocation } from "@/lib/device-location";

type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
type Platform = "ios" | "android" | "desktop";
const SetupContext = createContext<() => void>(() => {});
const button = "rounded-[var(--radius-btn)] bg-brand-navy px-4 py-3 text-sm font-bold text-white disabled:opacity-50";
const secondary = "rounded-[var(--radius-btn)] border border-brand-border px-4 py-3 text-sm font-semibold text-brand-navy disabled:opacity-50";

export function AppSettingsButton({ rowClassName, children, className, ariaLabel }: { rowClassName?: string; children?: React.ReactNode; className?: string; ariaLabel?: string } = {}) {
  const open = useContext(SetupContext);
  if (children) return <button data-observe="PwaProvider" data-observe-target="PwaProvider.open.1" type="button" className={className} aria-label={ariaLabel} onClick={open}>{children}</button>;
  if (rowClassName) {
    // As a row in a list of settings (the account page).
    return (
      <button data-observe="PwaProvider" data-observe-target="PwaProvider.open.1" type="button" className={`${rowClassName} w-full`} onClick={open}>
        <span>App, notifications &amp; location</span>
        <span aria-hidden="true" className="text-neutral-500">›</span>
      </button>
    );
  }
  return <button data-observe="PwaProvider" data-observe-target="PwaProvider.open.1" type="button" className={`${secondary} mt-4`} onClick={open}>App, notifications & location</button>;
}

async function notificationAction(action: string, data: object) {
  const res = await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...data }) });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || "Couldn't update notifications. Please try again.");
  return result;
}

export function PwaProvider({ children, accountId }: { children: React.ReactNode; accountId: string | null }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [platform, setPlatform] = useState<Platform>("desktop");
  const [actualPlatform, setActualPlatform] = useState<Platform>("desktop");
  const [installReady, setInstallReady] = useState(false);
  const [installAccepted, setInstallAccepted] = useState(false);
  const [supported, setSupported] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [location, setLocation] = useState<"prompt" | "granted" | "denied" | "unsupported">("prompt");
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const prompt = useRef<InstallPrompt | null>(null);
  const worker = useRef<Promise<ServiceWorkerRegistration> | null>(null);
  const subscription = useRef<PushSubscription | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const openSetup = useCallback(() => setOpen(true), []);

  useEffect(() => {
    let cancelled = false;
    const onInstallPrompt = (event: Event) => { event.preventDefault(); prompt.current = event as InstallPrompt; setInstallReady(true); };
    const onInstalled = () => { prompt.current = null; setInstallReady(false); setInstalled(true); };
    const media = window.matchMedia("(display-mode: standalone)");
    const refresh = async () => {
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
      const device = ios ? "ios" : /Android/.test(navigator.userAgent) ? "android" : "desktop";
      const standalone = media.matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
      if (cancelled) return;
      document.documentElement.setAttribute("data-layout", standalone ? "app" : "browser");
      setActualPlatform(device); setPlatform(device); setInstalled(standalone);
      setSupported("Notification" in window && "PushManager" in window && "serviceWorker" in navigator);
      if ("Notification" in window) setPermission(Notification.permission);
      if (!navigator.geolocation) setLocation("unsupported");
      else if (navigator.permissions) {
        try {
          const state = await navigator.permissions.query({ name: "geolocation" });
          if (!cancelled) setLocation(state.state);
        } catch { /* Safari may not expose permission state. */ }
      }
      try {
        const config = await fetch("/api/notifications", { cache: "no-store" }).then(res => res.json());
        if (cancelled) return;
        setPublicKey(config.publicKey);
        const registration = await worker.current;
        const sub = await registration?.pushManager?.getSubscription();
        subscription.current = sub || null;
        const status = accountId && sub ? await notificationAction("status", { endpoint: sub.endpoint }) : null;
        if (!cancelled) setSubscribed(!!status?.subscribed && Notification.permission === "granted");
      } catch { if (!cancelled) setSubscribed(false); }
    };
    if ("serviceWorker" in navigator) {
      worker.current = navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      void worker.current.catch(() => {});
    }
    // Check state without requesting either permission on page load.
    void Promise.resolve().then(() => {
      try { setShowBanner(localStorage.getItem("swapcommunity-setup-dismissed") !== "1"); } catch { setShowBanner(true); }
      return refresh();
    });
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("focus", refresh);
    media.addEventListener("change", refresh);
    return () => { cancelled = true; window.removeEventListener("beforeinstallprompt", onInstallPrompt); window.removeEventListener("appinstalled", onInstalled); window.removeEventListener("focus", refresh); media.removeEventListener("change", refresh); };
  }, [accountId]);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  function dismissBanner() {
    setShowBanner(false);
    try { localStorage.setItem("swapcommunity-setup-dismissed", "1"); } catch { /* Optional preference. */ }
  }

  async function install() {
    const captured = prompt.current;
    if (!captured) return;
    prompt.current = null; setInstallReady(false);
    await captured.prompt();
    setInstallAccepted((await captured.userChoice).outcome === "accepted");
  }

  async function enableNotifications() {
    if (!supported || !publicKey || !accountId) return;
    // Permission is requested directly from this click, as required on iPhone.
    const permissionResult = Notification.requestPermission();
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await permissionResult;
      setPermission(result);
      if (result !== "granted") throw new Error(result === "denied" ? "Notifications are blocked. Allow them in your browser's site settings or your device's notification settings, then return here." : "Notifications weren't enabled. You can try again whenever you're ready.");
      const registration = await worker.current;
      if (!registration) throw new Error("Couldn't prepare notifications. Reload the page and try again.");
      await navigator.serviceWorker.ready;
      const raw = atob(publicKey.replace(/-/g, "+").replace(/_/g, "/"));
      const key = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) key[i] = raw.charCodeAt(i);
      const sub = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key.buffer });
      await notificationAction("subscribe", { subscription: sub.toJSON() });
      subscription.current = sub; setSubscribed(true);
      setNotice("Notifications are on for this device.");
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't enable notifications. Please try again."); }
    finally { setBusy(false); }
  }

  async function disableNotifications() {
    setBusy(true); setError(""); setNotice("");
    try {
      const sub = subscription.current;
      if (sub) { await notificationAction("unsubscribe", { endpoint: sub.endpoint }); await sub.unsubscribe(); }
      const registration = await worker.current;
      for (const notification of await registration?.getNotifications() || []) notification.close();
      subscription.current = null; setSubscribed(false); setNotice("Notifications are off for this device.");
    } catch { setError("Couldn't turn off notifications. Please try again."); }
    finally { setBusy(false); }
  }

  async function sendTest() {
    if (!subscription.current) return;
    setBusy(true); setError(""); setNotice("");
    try { await notificationAction("test", { endpoint: subscription.current.endpoint }); setNotice("Test notification sent. Check your device's notifications."); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't send the test notification."); }
    finally { setBusy(false); }
  }

  async function enableLocation() {
    setLocating(true); setLocationError("");
    try { await currentLocation(); setLocation("granted"); }
    catch (e) { setLocationError(e instanceof Error ? e.message : "Couldn't enable location."); }
    finally { setLocating(false); }
  }

  return <SetupContext.Provider value={openSetup}>
    {showBanner && path === "/" && <aside className="mx-4 my-3 flex items-center gap-3 rounded-[var(--radius-card)] border border-brand-border bg-brand-tint p-3">
      <button data-observe="PwaProvider" data-observe-target="PwaProvider.openSetup.2" className="flex-1 text-left text-sm text-brand-navy" onClick={openSetup} aria-haspopup="dialog"><strong className="block">{installed ? "Set up notifications & location" : "Take SwapCommunity with you"}</strong><span>{installed ? "Get pick-up updates and find nearby items." : "Install the app, get updates and find items nearby."}</span></button>
      <button data-observe="PwaProvider" data-observe-target="PwaProvider.dismissBanner.3" onClick={dismissBanner} className="px-2 py-3 text-brand-navy" aria-label="Dismiss app setup reminder">✕</button>
    </aside>}
    {children}
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); setOpen(false); }} aria-labelledby="app-setup-title" className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-[var(--radius-card)] border border-brand-border bg-white p-5 text-foreground shadow-xl backdrop:bg-black/50">
      <div className="flex items-center justify-between gap-4"><h2 id="app-setup-title" className="text-xl font-bold">SwapCommunity on your device</h2><button data-observe="PwaProvider" data-observe-target="PwaProvider.setOpen.4" className="p-2" aria-label="Close app setup" onClick={() => setOpen(false)}>✕</button></div>
      <p className="mt-2 text-sm text-neutral-600">Keep free finds close by. You choose which features to enable.</p>
      <section className="mt-6 border-t border-brand-border pt-4" aria-labelledby="install-title">
        <h3 id="install-title" className="font-bold">1. {installed ? "App installed" : "Install the app"}</h3>
        {installed ? <p className="mt-2 text-sm">You&apos;re using SwapCommunity from its app icon.</p> : <>
          <label className="mt-3 block text-sm">Instructions for <select data-observe="PwaProvider" data-observe-target="PwaProvider.change.5" aria-label="Installation instructions for" value={platform} onChange={event => setPlatform(event.target.value as Platform)} className="ml-2 rounded border border-brand-border p-2"><option value="ios">iPhone / iPad</option><option value="android">Android</option><option value="desktop">Computer</option></select></label>
          {platform === "ios" ? <ol className="my-3 list-decimal space-y-2 pl-5 text-sm"><li>Open <strong>theswapcommunity.com</strong> in <strong>Safari</strong>. If you&apos;re inside another app, open the link in Safari first.</li><li>Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>. You may need to scroll down or open the browser menu to find Share.</li><li>Keep <strong>Open as Web App</strong> on if shown, then tap <strong>Add</strong>. Open the new SwapCommunity icon.</li></ol>
            : platform === "android" ? <ol className="my-3 list-decimal space-y-2 pl-5 text-sm"><li>Open <strong>theswapcommunity.com</strong> in <strong>Chrome</strong>.</li><li>Open the <strong>⋮ menu</strong> and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li><li>Confirm installation, then open the new SwapCommunity icon.</li></ol>
              : <p className="my-3 text-sm">In Chrome or Edge, choose <strong>Install SwapCommunity</strong> near the address bar or in the browser menu. If installation isn&apos;t offered, you can keep using this website.</p>}
          {installReady && <button data-observe="PwaProvider" data-observe-target="PwaProvider.install.6" className={button} onClick={() => void install()}>Install SwapCommunity</button>}
          {installAccepted && <p role="status" className="mt-2 text-sm">Installation accepted. Open the new app icon to finish setup.</p>}
        </>}
      </section>
      <section className="mt-6 border-t border-brand-border pt-4" aria-labelledby="notifications-title">
        <h3 id="notifications-title" className="font-bold">2. {subscribed ? "Notifications enabled" : "Enable notifications"}</h3>
        <p className="my-2 text-sm">Get alerts for new messages and bookings, even when the app is closed. Tap an alert to open the item. Message contents stay inside the app.</p>
        {!accountId ? <p className="text-sm"><Link data-observe="PwaProvider" data-observe-target="PwaProvider.setOpen.7" href="/login?next=/account" className="text-brand-blue underline" onClick={() => setOpen(false)}>Log in</Link> to turn on notifications.</p>
          : actualPlatform === "ios" && !installed ? <p className="text-sm">On iPhone and iPad, install the app first, then open its Home Screen icon and enable notifications here. Requires iOS or iPadOS 16.4 or later.</p>
            : !supported ? <p className="text-sm">Push notifications aren&apos;t available in this browser. Try Chrome on Android or an installed Safari web app on iPhone.</p>
              : !publicKey ? <p className="text-sm">Notifications are temporarily unavailable. Please try again later.</p>
                : <>
                  {permission === "denied" && <p className="mb-3 text-sm">Notifications are blocked. Allow them for SwapCommunity in your browser&apos;s site settings or your device&apos;s notification settings, then return here.</p>}
                  <button data-observe="PwaProvider" data-observe-target="PwaProvider.disableNotifications.8" className={button} disabled={busy || permission === "denied" && !subscribed} onClick={() => void (subscribed ? disableNotifications() : enableNotifications())}>{busy ? "Updating…" : subscribed ? "Turn off notifications" : "Enable notifications"}</button>
                  {subscribed && <button data-observe="PwaProvider" data-observe-target="PwaProvider.sendTest.9" className={`${secondary} ml-2 mt-2`} disabled={busy} onClick={() => void sendTest()}>Send test notification</button>}
                </>}
        {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <p className="mt-3 text-xs text-neutral-600">Signing out stops notifications for this sign-in. Your device&apos;s notification and Focus settings control sound and lock-screen alerts.</p>
      </section>
      <section className="mt-6 border-t border-brand-border pt-4" aria-labelledby="location-title">
        <h3 id="location-title" className="font-bold">3. {location === "granted" ? "Location enabled" : "Enable location"}</h3>
        <p className="my-2 text-sm">Use your location to find nearby items and fill in a pick-up address. We only request your position when you choose to use it; we don&apos;t track it in the background.</p>
        {location === "granted" ? <p role="status" className="text-sm">Location is allowed. Choose “Use my current location” in search to find nearby items.</p>
          : location === "unsupported" ? <p className="text-sm">Location isn&apos;t available in this browser. You can type an area or address instead.</p>
            : <><button data-observe="PwaProvider" data-observe-target="PwaProvider.enableLocation.10" className={button} disabled={locating} onClick={() => void enableLocation()}>{locating ? "Finding your location…" : "Enable location"}</button><p className="mt-2 text-sm">Tap <strong>Allow</strong> when your device asks. If blocked, allow location in the browser&apos;s site settings and turn on your device&apos;s Location Services.</p></>}
        {locationError && <p role="alert" className="mt-3 text-sm text-red-700">{locationError}</p>}
        <p className="mt-3 text-xs text-neutral-600">Location is optional. Searching by area or typing an address always works.</p>
      </section>
      <button data-observe="PwaProvider" data-observe-target="PwaProvider.setOpen.11" className={`${secondary} mt-6 w-full`} onClick={() => setOpen(false)}>Done</button>
    </dialog>
  </SetupContext.Provider>;
}
