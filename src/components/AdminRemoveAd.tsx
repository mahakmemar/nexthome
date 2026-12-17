"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AdminRemoveAd({ id, title, version, updatedAt }: { id: string; title: string; version: number; updatedAt: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    if (busy) return;
    if (!window.confirm(`Are you sure you want to remove this ad?\n\n${title}`)) return;
    if (!window.confirm(`Are you sure you want to remove this ad?\n\nFinal confirmation: “${title}” will be permanently removed, including its pickup booking, messages and ratings. This cannot be undone.`)) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/admin/ads/${id}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmed: true, confirmedAgain: true, expectedVersion: version, expectedUpdatedAt: updatedAt }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Couldn't remove this ad.");
      router.refresh();
    } catch (error) { setError(error instanceof Error ? error.message : "Couldn't connect. Please try again."); }
    finally { setBusy(false); }
  }
  return <div className="mt-2">
    <button data-observe="AdminRemoveAd" data-observe-target="AdminRemoveAd.remove.1" type="button" disabled={busy} onClick={() => void remove()} className="whitespace-nowrap rounded-lg border border-red-200 px-2 py-1.5 text-xs font-semibold text-red-700 disabled:opacity-40">{busy ? "Removing…" : "Remove ad"}</button>
    {error && <p role="alert" className="mt-2 max-w-xs text-xs font-normal text-red-700">{error}</p>}
  </div>;
}
