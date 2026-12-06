"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** The buyer's "I'm on the way" button, which lets the seller know they are coming. */
export function OnTheWayButton({ adId }: { adId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function notify() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ads/${adId}/on-the-way`, { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "Something went wrong");
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setLoading(false);
    }
  }

  return (
    <div className="mt-4">
      {error && <p role="alert" data-observe="OnTheWayButton" className="mb-2 text-sm font-normal text-red-600">{error}</p>}
      <button data-observe="OnTheWayButton" data-observe-target="OnTheWayButton.notify.1"
        type="button"
        onClick={notify}
        disabled={loading}
        className="w-full rounded-[var(--radius-btn)] bg-brand-navy py-3 text-sm font-bold text-white disabled:opacity-50"
      >
        {loading ? "Letting them know..." : "I'm on the way"}
      </button>
    </div>
  );
}
