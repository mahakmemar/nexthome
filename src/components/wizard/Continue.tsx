"use client";
import { FixedBottomBar } from "@/components/FixedBottomBar";

export function Continue({
  onClick,
  disabled,
  label = "CONTINUE",
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <FixedBottomBar>
      <button
        onClick={onClick}
        disabled={disabled}
        className="w-full whitespace-nowrap rounded-[var(--radius-btn)] bg-brand-blue py-4 text-center text-base font-bold text-white shadow-lg disabled:opacity-40"
      >
        {label}
      </button>
    </FixedBottomBar>
  );
}
