import type { ReactNode } from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";

/** Native disclosure keeps tables usable with a keyboard and before JavaScript loads. */
export function AdminTable({ title, headingId, level = 3, children }: { title: ReactNode; headingId?: string; level?: 2 | 3; children: ReactNode }) {
  const Heading = level === 2 ? "h2" : "h3";
  return <details open data-admin-table className="group/admin-table min-w-0 rounded-[var(--radius-card)] border border-brand-border bg-white p-4">
    <summary data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-brand-navy [&::-webkit-details-marker]:hidden">
      <Heading id={headingId} className={level === 2 ? "text-xl font-bold" : "text-base font-bold"}>{title}</Heading>
      <ChevronDownIcon aria-hidden="true" className="h-5 w-5 shrink-0 transition-transform group-open/admin-table:rotate-180" />
    </summary>
    <div className="mt-3 min-w-0">{children}</div>
  </details>;
}
