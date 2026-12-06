"use client";

import { ChevronLeftIcon, XMarkIcon } from "@heroicons/react/24/outline";

export function StepHeader({
  title,
  onBack,
  onClose,
}: {
  title: string;
  onBack?: () => void;
  onClose?: () => void;
}) {
  // Left-aligned title. The close button sits left of the theme dots, which float at the top right.
  return (
    <div className="flex items-center gap-3 border-b border-brand-border px-4 py-4 pr-28 min-[430px]:pr-4 desktop:pr-4">
      {onBack && (
        <button data-observe="StepHeader" data-observe-target="StepHeader.onBack.1" onClick={onBack} aria-label="Back" className="flex-none">
          <ChevronLeftIcon className="h-6 w-6 text-neutral-700" />
        </button>
      )}
      <h1 className="flex-1 text-left text-xl font-bold text-foreground">{title}</h1>
      {onClose && (
        <button data-observe="StepHeader" data-observe-target="StepHeader.onClose.2" onClick={onClose} aria-label="Close" className="flex-none">
          <XMarkIcon className="h-6 w-6 text-neutral-700" />
        </button>
      )}
    </div>
  );
}
