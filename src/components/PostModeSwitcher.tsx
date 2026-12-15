"use client";

import Link from "next/link";

export function PostModeSwitcher({ mode, disabled = false }: { mode: "single" | "several"; disabled?: boolean }) {
  return <nav aria-label="Posting mode" className={`mx-4 mt-4 grid grid-cols-2 gap-1 rounded-[var(--radius-btn)] border border-brand-border bg-neutral-100 p-1 ${disabled ? "opacity-50" : ""}`}>
    {([
      { key: "single", label: "One item", href: "/post" },
      { key: "several", label: "Several items", href: "/post/several" },
    ] as const).map(option => <Link data-observe="PostModeSwitcher" data-observe-target="PostModeSwitcher.chooseMode.1"
      key={option.key} href={option.href} aria-current={mode === option.key ? "page" : undefined}
      aria-disabled={disabled || undefined} tabIndex={disabled ? -1 : undefined}
      onClick={event => { if (disabled) event.preventDefault(); }}
      className={`rounded-[calc(var(--radius-btn)-4px)] px-3 py-3 text-center text-sm font-bold transition-colors ${mode === option.key ? "bg-white text-brand-navy shadow-sm ring-1 ring-brand-border" : "text-neutral-600 hover:bg-white/70"}`}>
      {option.label}
    </Link>)}
  </nav>;
}
