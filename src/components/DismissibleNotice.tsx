"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** A red notice about a missed pick-up that the buyer can hide once they have read it. */
export function DismissibleNotice({ ratingId, children }: { ratingId: string; children: React.ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);

  async function dismiss() {
    setBusy(true);
    try {
      const res = await fetch(`/api/ratings/${ratingId}/dismiss`, { method: "POST" });
      if (!res.ok) throw new Error("dismiss failed");
      // Wait for the saved dismissal before hiding, so an immediate reload stays dismissed.
      setHidden(true);
      router.refresh();
    } catch {
      setHidden(false);
      setBusy(false);
    }
  }

  if (hidden) return null;
  return (
    <div role="status" data-testid="missed-notice" className="rounded-[var(--radius-card)] bg-red-50 p-3 text-sm text-red-700">
      <p>{children}</p>
      <button
        data-observe="DismissibleNotice"
        data-observe-target="DismissibleNotice.dismiss.1"
        type="button"
        onClick={dismiss}
        disabled={busy}
        className="mt-2 rounded-[var(--radius-btn)] border border-red-300 px-3 py-1 text-sm font-semibold text-red-800 disabled:opacity-50"
      >
        Dismiss
      </button>
    </div>
  );
}
