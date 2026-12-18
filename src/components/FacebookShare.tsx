"use client";

import { MarketplaceAutofill } from "@/components/MarketplaceAutofill";
import { useId, useRef, useState } from "react";

export function FacebookShare({ title, adUrl }: { title: string; adUrl: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const linkId = useId();
  const [active, setActive] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const facebookUrl = "https://www.facebook.com/marketplace/create/item/";

  function open() {
    setCopied(false);
    setManual(false);
    setActive(true);
    dialog.current?.showModal();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(adUrl);
      setCopied(true);
      setManual(false);
    } catch {
      setCopied(false);
      setManual(true);
    }
  }

  return (
    <div className="mt-2">
      <button data-observe="FacebookShare" data-observe-target="FacebookShare.open.1"
        type="button" onClick={open}
        className="w-full rounded-[var(--radius-btn)] bg-brand-pink px-3 py-3 text-sm font-bold text-on-cta">
        Share on Facebook
      </button>
      <dialog ref={dialog} onClose={() => setActive(false)} aria-labelledby={headingId}
        className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-[var(--radius-card)] border border-brand-border bg-white p-5 text-foreground shadow-xl backdrop:bg-black/50">
        <div className="flex items-center justify-between gap-3">
          <h2 id={headingId} className="text-xl font-bold">Share on Facebook</h2>
          <button data-observe="FacebookShare" data-observe-target="FacebookShare.close.5"
            type="button" onClick={() => dialog.current?.close()} aria-label="Close"
            className="rounded-[var(--radius-btn)] px-3 py-2 text-xl">×</button>
        </div>
        <p className="mt-2 font-semibold">{title}</p>
        <p className="mt-2 text-sm text-neutral-600">The desktop helper fills your ad details, app link, pickup link and photos in Facebook. Review the listing there before publishing.</p>
        <label htmlFor={linkId} className="mb-1 mt-5 block text-sm font-semibold">Link to this ad</label>
        <input data-observe="FacebookShare" data-observe-target="FacebookShare.select.3"
          id={linkId} type="url" readOnly value={adUrl} onClick={event => event.currentTarget.select()}
          className="w-full rounded-[var(--radius-btn)] border border-brand-border px-3 py-3 text-sm" />
        <button data-observe="FacebookShare" data-observe-target="FacebookShare.copy.2"
          type="button" onClick={() => void copyLink()}
          className="mt-3 w-full rounded-[var(--radius-btn)] border border-brand-blue px-4 py-3 text-sm font-semibold text-brand-blue">
          Copy link
        </button>
        {copied && <p role="status" className="mt-2 text-sm text-brand-green">Link copied.</p>}
        {manual && <p role="status" className="mt-2 text-sm text-neutral-600">Select the link above and copy it, then paste it into your Marketplace description.</p>}
        <MarketplaceAutofill key={active ? "sharing" : "closed"} adUrl={adUrl} active={active} />
        <a data-observe="FacebookShare" data-observe-target="FacebookShare.facebook.4" href={facebookUrl} target="_blank" rel="noopener noreferrer" className="mt-3 block text-center text-xs font-semibold text-brand-blue underline underline-offset-2">Open Marketplace manually<span className="sr-only"> (opens in a new tab)</span></a>
        <p className="mt-3 text-xs text-neutral-600">Automatic filling requires the desktop extension and Facebook in English. Review currency, category, condition, location and photos before you publish. Mobile users can use the manual link.</p>
      </dialog>
    </div>
  );
}
