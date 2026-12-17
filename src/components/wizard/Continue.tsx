"use client";
import { createContext, useContext } from "react";
import { FixedBottomBar } from "@/components/FixedBottomBar";

export const DiscardAdContext = createContext<{ onDiscard: () => void; disabled?: boolean; label?: string; error?: string | null } | null>(null);

export function Continue({
  onClick,
  disabled,
  label = "CONTINUE",
  feedback,
}: {
  onClick: () => void;
  feedback?: React.ReactNode;
  disabled?: boolean;
  label?: string;
}) {
  const discard = useContext(DiscardAdContext);
  return (
    <FixedBottomBar>
      {feedback}
      <button data-observe="Continue" data-observe-target="Continue.onClick.2"
        onClick={onClick}
        disabled={disabled}
        className="w-full whitespace-nowrap rounded-[var(--radius-btn)] bg-brand-blue py-4 text-center text-base font-bold text-white shadow-lg disabled:bg-neutral-200 disabled:text-neutral-500 disabled:shadow-none"
      >
        {label}
      </button>
      {discard && <div className="mt-1 text-center">
        <button data-observe="Continue" data-observe-target="Continue.discard.3" type="button" onClick={discard.onDiscard} disabled={discard.disabled} className="min-h-8 px-3 py-1 text-[11px] text-neutral-500 underline underline-offset-2 hover:text-red-700 disabled:opacity-50">{discard.label ?? "Discard this ad"}</button>
        {discard.error && <p role="alert" className="mt-1 text-xs text-red-700">{discard.error}</p>}
      </div>}
    </FixedBottomBar>
  );
}
