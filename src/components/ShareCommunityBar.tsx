"use client";

import { useRef, useState } from "react";
import { ShareIcon, XMarkIcon } from "@heroicons/react/24/outline";

const COMMUNITY_URL = "https://theswapcommunity.com/";
const SHARE_TEXT = "Sell or give away to people nearby on SwapCommunity.";

/** Installed-app invitation: always share the public homepage, never the current private URL. */
export function ShareCommunityBar() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(COMMUNITY_URL);
      setMessage("Link copied. Share it with your friends.");
      setCopyMessage("Link copied.");
      return true;
    } catch {
      setCopyMessage("Select the link above to copy it.");
      return false;
    }
  }

  async function share() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    setCopyMessage(null);
    try {
      if (navigator.share) {
        try {
          await navigator.share({ title: "SwapCommunity", text: SHARE_TEXT, url: COMMUNITY_URL });
          setMessage("Thanks for sharing SwapCommunity!");
          return;
        } catch (error) {
          if (error && typeof error === "object" && "name" in error && error.name === "AbortError") return;
        }
      }
      if (!await copyLink()) dialog.current?.showModal();
    } finally {
      setBusy(false);
    }
  }

  return <aside aria-label="Share SwapCommunity" className="hidden border-b border-brand-border bg-brand-tint app:block">
    <button data-observe="ShareCommunityBar" data-observe-target="ShareCommunityBar.share.1" type="button" onClick={() => void share()} disabled={busy} aria-busy={busy}
      className="flex min-h-14 w-full items-center gap-2 py-2 pl-4 pr-28 text-left text-xs font-semibold leading-relaxed text-brand-navy disabled:opacity-60">
      <ShareIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span className="underline underline-offset-4">Share SwapCommunity with your friends</span>
    </button>
    {message && <p role="status" className="px-4 pb-3 text-xs text-brand-navy">{message}</p>}
    <dialog ref={dialog} aria-labelledby="share-community-title" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-brand-border bg-white p-5 text-foreground shadow-xl backdrop:bg-black/50">
      <div className="flex items-center justify-between gap-3">
        <h2 id="share-community-title" className="text-xl font-bold">Share SwapCommunity</h2>
        <button data-observe="ShareCommunityBar" data-observe-target="ShareCommunityBar.close.2" type="button" onClick={() => dialog.current?.close()} aria-label="Close share dialog" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-brand-navy"><XMarkIcon aria-hidden="true" className="h-5 w-5" /></button>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-neutral-600">Send this link to your friends so they can sell, give away, and find items nearby.</p>
      <label htmlFor="community-share-link" className="mb-2 mt-5 block text-sm font-semibold">SwapCommunity link</label>
      <input data-observe="ShareCommunityBar" data-observe-target="ShareCommunityBar.select.3" id="community-share-link" type="url" readOnly value={COMMUNITY_URL} onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()} className="w-full rounded-xl border border-brand-border px-3 py-3 text-sm" />
      <button data-observe="ShareCommunityBar" data-observe-target="ShareCommunityBar.copy.4" type="button" onClick={() => void copyLink()} className="mt-3 min-h-11 w-full rounded-xl bg-brand-navy px-4 py-3 text-sm font-bold text-white">Copy link</button>
      {copyMessage && <p role="status" className="mt-3 text-sm text-neutral-600">{copyMessage}</p>}
    </dialog>
  </aside>;
}
