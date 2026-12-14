import type { ReactNode } from "react";

/** Native disclosure keeps each date compact and supports keyboard activation. */
export function PickupDay({ title, children, initiallyOpen = false }: { title: string; children: ReactNode; initiallyOpen?: boolean }) {
  return <details data-pickup-day open={initiallyOpen} className="group rounded-[var(--radius-btn)] border border-brand-border bg-white">
    <summary data-observe="PickupDay" data-observe-target="PickupDay.toggle.1" className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-neutral-700 [&::-webkit-details-marker]:hidden">
      <span>{title}</span><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true"><path d="m5 7.5 5 5 5-5" /></svg>
    </summary>
    <div className="border-t border-brand-border p-3">{children}</div>
  </details>;
}
