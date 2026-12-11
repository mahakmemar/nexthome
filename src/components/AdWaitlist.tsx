"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppSettingsButton } from "@/components/PwaProvider";

export function AdWaitlist({ adId, signedIn, initialJoined }: { adId: string; signedIn: boolean; initialJoined: boolean }) {
  const router = useRouter();
  const [joined, setJoined] = useState(initialJoined);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function toggle() {
    if (!signedIn) { setNeedsAuth(true); return; }
    setBusy(true); setError(null);
    try {
      const response = await fetch(`/api/ads/${adId}/waitlist`, { method: joined ? "DELETE" : "POST" });
      if (response.status === 401) { setNeedsAuth(true); return; }
      if (!response.ok) { const body = await response.json().catch(() => ({})); setError(body.error ?? "We couldn't update your alerts. Try again."); if (response.status === 409) router.refresh(); return; }
      setJoined(!joined);
    } catch { setError("Check your connection and try again."); }
    finally { setBusy(false); }
  }
  return <section aria-labelledby="waitlist-title" className="mt-5 rounded-[var(--radius-card)] border border-brand-border p-4">
    <h2 id="waitlist-title" className="font-bold">Interested if this becomes available?</h2>
    <p className="mt-2 text-sm text-neutral-600">Get an alert if this booking is cancelled or expires and the item can be booked again. An alert does not reserve the item.</p>
    <button data-observe="AdWaitlist" data-observe-target="AdWaitlist.toggle.1" type="button" onClick={() => void toggle()} disabled={busy}
      className="mt-3 w-full rounded-[var(--radius-btn)] bg-brand-pink px-4 py-3 text-sm font-bold text-on-cta disabled:opacity-40">
      {busy ? "Updating…" : joined ? "Stop availability alerts" : "Notify me if available"}
    </button>
    {joined && <><p role="status" className="mt-3 text-sm font-semibold text-brand-green">You&apos;re on the notification list.</p>
      <p className="mt-2 text-sm text-neutral-600">Alerts appear in SwapCommunity. Enable browser notifications to receive them while the app is closed.</p><AppSettingsButton /></>}
    {needsAuth && <div role="alert" className="mt-3 text-sm"><p>Log in or sign up to receive availability alerts.</p>
      <Link data-observe="AdWaitlist" data-observe-target="AdWaitlist.login.2" href={`/login?next=${encodeURIComponent(`/ads/${adId}`)}`} className="mt-2 inline-block font-bold text-brand-blue underline">Log in or sign up</Link>
    </div>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </section>;
}
