"use client";
import { FixedBottomBar } from "@/components/FixedBottomBar";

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
    </FixedBottomBar>
  );
}
