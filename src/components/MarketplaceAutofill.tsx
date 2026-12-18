"use client";
import { useEffect, useRef, useState } from "react";
import { validMarketplaceStoreUrl } from "@/lib/marketplace-store";
import { clearMarketplaceInstall, rememberMarketplaceInstall } from "@/lib/marketplace-install-intent";

export function MarketplaceAutofill({ adUrl, active }: { adUrl: string; active: boolean }) {
  const [ready, setReady] = useState(false);
  const [storeUrl, setStoreUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef<{ ping?: string; start?: string }>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    void fetch("/api/marketplace-helper/store", { cache: "no-store" }).then(response => response.ok ? response.json() : null).then(data => { if (mounted) setStoreUrl(validMarketplaceStoreUrl(data?.url)); }).catch(() => {});
    const ping = () => {
      pending.current.ping = crypto.randomUUID();
      window.postMessage({ source: "swap-marketplace-app", type: "PING", requestId: pending.current.ping }, location.origin);
    };
    const receive = (event: MessageEvent) => {
      const data = event.data;
      if (event.source !== window || event.origin !== location.origin || data?.source !== "swap-marketplace-extension") return;
      if (data.type === "AVAILABLE") ping();
      if (data.type === "READY" && data.requestId === pending.current.ping) { setReady(true); clearMarketplaceInstall(); }
      if (data.type === "STARTED" && data.requestId === pending.current.start) {
        if (timer.current) clearTimeout(timer.current);
        pending.current.start = undefined;
        setBusy(false);
        setMessage(data.ok ? "Marketplace opened. Check the helper’s status there, then review and publish your listing." : data.error || "Could not open the prepared listing. Try again.");
      }
    };
    window.addEventListener("message", receive); window.addEventListener("focus", ping); ping();
    let probes = 0;
    const probeTimer = setInterval(() => { ping(); if (++probes >= 5) clearInterval(probeTimer); }, 1000);
    return () => { mounted = false; clearInterval(probeTimer); window.removeEventListener("message", receive); window.removeEventListener("focus", ping); if (timer.current) clearTimeout(timer.current); };
  }, [active]);
  function start() {
    const adId = new URL(adUrl).pathname.match(/^\/ads\/([a-zA-Z0-9_-]+)$/)?.[1];
    if (!adId || !ready || busy) return;
    setBusy(true); setMessage("");
    pending.current.start = crypto.randomUUID();
    window.postMessage({ source: "swap-marketplace-app", type: "START", requestId: pending.current.start, adId }, location.origin);
    timer.current = setTimeout(() => { pending.current.start = undefined; setBusy(false); setMessage("The helper did not respond. Refresh SwapCommunity after installing or enabling it, then try again."); }, 20000);
  }
  return <div className="mt-5 space-y-3">
    <p className="text-sm text-neutral-600">{ready ? "Facebook sharing is enabled. Your ad is ready to create." : "Click below to create a Facebook Marketplace ad."}</p>
    {!ready && (storeUrl ? <a data-observe="FacebookShare" data-observe-target="FacebookShare.install.6" data-swap-marketplace-install href={storeUrl} target="_blank" rel="noopener noreferrer" onClick={() => rememberMarketplaceInstall(adUrl)} className="block min-h-11 rounded-[var(--radius-btn)] bg-brand-pink px-4 py-3 text-center text-sm font-bold text-on-cta">Enable Facebook sharing</a> : <div className="space-y-2"><button data-observe="FacebookShare" data-observe-target="FacebookShare.install.6" type="button" disabled className="w-full rounded-[var(--radius-btn)] bg-brand-pink px-4 py-3 text-sm font-bold text-on-cta disabled:opacity-50">Enable Facebook sharing</button><p className="text-xs text-neutral-600">Browser-store installation is coming soon. You can still use the manual Marketplace link below.</p></div>)}
    {ready && <button data-observe="FacebookShare" data-observe-target="FacebookShare.autofill.7" data-swap-marketplace-start type="button" disabled={busy} onClick={start} className="w-full rounded-[var(--radius-btn)] bg-brand-pink px-4 py-3 text-sm font-bold text-on-cta disabled:opacity-50">{busy ? "Opening prepared listing…" : "Create Marketplace ad"}</button>}
    {message && <p role="status" className="text-sm text-neutral-700">{message}</p>}
  </div>;
}
