"use client";

import { useId, useState } from "react";
import { adPriceLabel } from "@/lib/money";

export function MarketplaceShare({ title, description, price, adUrl }: { title: string; description: string; price: number; adUrl: string }) {
  const manualId = useId();
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const details = `${title}\n\n${description}\n\n${adPriceLabel(price)}\n\nView photos and book a pick-up time on SwapCommunity:\n${adUrl}`;

  async function copyDetails() {
    try {
      await navigator.clipboard.writeText(details);
      setCopied(true);
      setManual(false);
    } catch {
      setCopied(false);
      setManual(true);
    }
  }

  return (
    <div data-testid="marketplace-share" className="mt-2 space-y-2 px-1 text-sm">
      <a data-observe="MarketplaceShare" data-observe-target="MarketplaceShare.open.1"
        href="https://www.facebook.com/marketplace/create/item" target="_blank" rel="noopener noreferrer"
        className="block font-semibold text-brand-blue underline underline-offset-2">
        Share to Facebook Marketplace <span aria-hidden="true">↗</span>
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <p className="text-xs text-neutral-600">Copy the details, then add photos and finish your listing on Facebook.</p>
      <button data-observe="MarketplaceShare" data-observe-target="MarketplaceShare.copy.2"
        type="button" onClick={() => void copyDetails()}
        className="rounded-[var(--radius-btn)] border border-brand-border px-3 py-2 text-xs font-semibold text-brand-blue">
        Copy ad details
      </button>
      {copied && <p role="status" className="text-xs text-brand-green">Ad details copied. Paste them into your Marketplace listing.</p>}
      {manual && (
        <div>
          <p role="status" className="mb-1 text-xs text-neutral-600">Copy the text below, then paste it into your Marketplace listing.</p>
          <label htmlFor={manualId} className="sr-only">Ad details to copy</label>
          <textarea data-observe="MarketplaceShare" data-observe-target="MarketplaceShare.manual.3"
            id={manualId} readOnly value={details} rows={6} onClick={event => event.currentTarget.select()}
            className="w-full rounded-[var(--radius-btn)] border border-brand-border p-2 text-xs" />
        </div>
      )}
    </div>
  );
}
