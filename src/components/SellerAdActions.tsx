"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SellerAdActions({ ad }: { ad: { id: string; status: string; isPaused: boolean; contentVersion: number } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const style = "min-h-11 whitespace-nowrap rounded-[var(--radius-btn)] border border-brand-border px-2 py-3 text-center text-sm font-semibold disabled:opacity-40";
  async function togglePause() {
    setBusy(true); setError(null); setNotice(null);
    try {
      const response = await fetch(`/api/ads/${ad.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: ad.isPaused ? "resume" : "pause", expectedVersion: ad.contentVersion }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "We couldn't update this ad. Please try again.");
      } else { setNotice(body.notice ?? null); router.refresh(); }
    } catch { setError("Check your connection and try again. Your ad has not been removed."); }
    finally { setBusy(false); }
  }
  return <div className="mt-3">
    {ad.status === "COMPLETED" ? <Link data-observe="SellerAdActions" data-observe-target="SellerAdActions.relist.3"
      href={`/ads/${ad.id}/edit?mode=relist`} className={`block ${style}`}>Relist ad</Link>
    : ad.status === "CLAIMED" ? <p className="text-xs text-neutral-600">This ad is booked. Its agreed details stay unchanged until the booking ends.</p>
    : <>
      {ad.isPaused && <p className="mb-2 text-sm font-semibold text-neutral-600">Paused · hidden from public listings.</p>}
      <div className="grid grid-cols-2 gap-2">
        <Link data-observe="SellerAdActions" data-observe-target="SellerAdActions.edit.1" href={`/ads/${ad.id}/edit`} className={style}>Edit ad</Link>
        <button data-observe="SellerAdActions" data-observe-target="SellerAdActions.pause.2" type="button" onClick={() => void togglePause()} disabled={busy} className={style}>
          {busy ? "Updating…" : ad.isPaused ? "Resume ad" : "Pause ad"}
        </button>
      </div>
    </>}
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-2 text-sm text-neutral-700">{notice}</p>}
  </div>;
}
