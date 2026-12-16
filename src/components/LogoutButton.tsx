"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogoutButton({ className }: { className?: string } = {}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function logout() {
    setLoading(true);
    await fetch("/api/auth/logout", { method: "POST" });
    try {
      const registration = await navigator.serviceWorker?.getRegistration("/");
      await (await registration?.pushManager?.getSubscription())?.unsubscribe();
      registration?.active?.postMessage("clear-notifications");
    } catch { /* Server-side logout has already revoked this sign-in's notifications. */ }
    router.refresh();
    setLoading(false);
  }

  return (
    <button data-observe="LogoutButton" data-observe-target="LogoutButton.logout.1"
      type="button"
      onClick={logout}
      disabled={loading}
      className={className ?? "mt-1 w-full rounded-[var(--radius-btn)] border border-red-300 bg-white py-3 text-sm font-bold text-red-700 disabled:opacity-50"}
    >
      {loading ? "Logging out..." : "Log out"}
    </button>
  );
}
