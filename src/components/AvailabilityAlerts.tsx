"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type AvailabilityNotice = { adId: string; title: string };

export function AvailabilityAlerts() {
  const path = usePathname();
  const [alerts, setAlerts] = useState<AvailabilityNotice[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    async function refresh() {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/availability-alerts", { cache: "no-store" });
        if (!response.ok && response.status !== 401) return;
        const data = response.ok ? await response.json() : [];
        if (active) setAlerts(data);
      } catch { /* Retain unread alerts when temporarily offline. */ }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus); document.addEventListener("visibilitychange", onFocus);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onFocus); };
  }, [path]);
  async function dismiss(adId: string) {
    setError(null);
    try {
      const response = await fetch(`/api/ads/${adId}/waitlist`, { method: "DELETE" });
      if (!response.ok) { setError("We couldn't dismiss this alert. Please try again."); return; }
      setAlerts(current => current.filter(alert => alert.adId !== adId));
    } catch { setError("Check your connection and try again."); }
  }
  if (!alerts.length) return null;
  return <section aria-label="Availability alerts" className="space-y-2 px-4 pt-4 desktop:px-8">
    {alerts.map(alert => <div key={alert.adId} role="status" className="rounded-[var(--radius-card)] border border-brand-border bg-brand-tint p-4">
      <p className="font-semibold">Available again: {alert.title}</p>
      <p className="mt-1 text-sm">Choose a pick-up time to book it. Availability can change until you finish booking.</p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <Link data-observe="AvailabilityAlerts" data-observe-target="AvailabilityAlerts.open.1" href={`/ads/${alert.adId}`} className="rounded-[var(--radius-btn)] bg-brand-pink px-4 py-2 text-sm font-bold text-on-cta">View ad and book</Link>
        <button data-observe="AvailabilityAlerts" data-observe-target="AvailabilityAlerts.dismiss.2" type="button" onClick={() => void dismiss(alert.adId)} className="py-2 text-sm font-semibold text-brand-navy underline">Dismiss</button>
      </div>
    </div>)}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </section>;
}
