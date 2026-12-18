"use client";

import { useId, useRef, useState } from "react";

export function FacebookShare({ title, description, adUrl }: { title: string; description: string; adUrl: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const descriptionId = useId();
  const facebookDescription = [description.trim(), `Book a pickup time that works for you: ${adUrl}\n\nI won’t respond to comments or DMs on Facebook.`].filter(Boolean).join("\n\n");
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const facebookUrl = "https://www.facebook.com/marketplace/create/item/";

  function open() {
    setCopied(false);
    setManual(false);
    dialog.current?.showModal();
  }

  async function copyDescription() {
    try {
      await navigator.clipboard.writeText(facebookDescription);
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
      <dialog ref={dialog} aria-labelledby={headingId}
        className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-[var(--radius-card)] border border-brand-border bg-white p-5 text-foreground shadow-xl backdrop:bg-black/50">
        <div className="flex items-center justify-between gap-3">
          <h2 id={headingId} className="text-xl font-bold">Share on Facebook</h2>
          <button data-observe="FacebookShare" data-observe-target="FacebookShare.close.5"
            type="button" onClick={() => dialog.current?.close()} aria-label="Close"
            className="rounded-[var(--radius-btn)] px-3 py-2 text-xl">×</button>
        </div>
        <p className="mt-2 font-semibold">{title}</p>
        <p className="mt-2 text-sm text-neutral-600">Copy this description into your Facebook Marketplace listing, then add your photos and item details.</p>
        <label htmlFor={descriptionId} className="mb-1 mt-5 block text-sm font-semibold">Facebook listing description</label>
        <textarea data-observe="FacebookShare" data-observe-target="FacebookShare.select.3"
          id={descriptionId} rows={7} readOnly value={facebookDescription} onClick={event => event.currentTarget.select()}
          className="w-full rounded-[var(--radius-btn)] border border-brand-border px-3 py-3 text-sm" />
        <button data-observe="FacebookShare" data-observe-target="FacebookShare.copy.2"
          type="button" onClick={() => void copyDescription()}
          className="mt-3 w-full rounded-[var(--radius-btn)] border border-brand-blue px-4 py-3 text-sm font-semibold text-brand-blue">
          Copy description
        </button>
        {copied && <p role="status" className="mt-2 text-sm text-brand-green">Description copied.</p>}
        {manual && <p role="status" className="mt-2 text-sm text-neutral-600">Select the description above and copy it, then paste it into Facebook Marketplace.</p>}
        <a data-observe="FacebookShare" data-observe-target="FacebookShare.facebook.4"
          href={facebookUrl} target="_blank" rel="noopener noreferrer"
          className="mt-5 block w-full rounded-[var(--radius-btn)] bg-brand-pink px-4 py-3 text-center text-sm font-bold text-on-cta">
          Open Facebook Marketplace<span className="sr-only"> (opens in a new tab)</span>
        </a>
        <p className="mt-3 text-xs text-neutral-600">Facebook will use your existing login or ask you to sign in. Review and publish your Marketplace listing there.</p>
      </dialog>
    </div>
  );
}
