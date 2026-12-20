"use client";

import { useId, useState } from "react";
import { facebookShareUrl } from "@/lib/facebook-share";
import { trackFacebookShare } from "@/lib/facebook-share-tracking";

export function FacebookShareLink({ adUrl, post, secondary = false, textLink = false }: { adUrl: string; post: string; secondary?: boolean; textLink?: boolean }) {
  const id = useId();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  async function copyPost() {
    try { await navigator.clipboard.writeText(post); setCopyState("copied"); }
    catch { setCopyState("manual"); }
  }
  return <div className="min-w-0">
    <a data-observe="FacebookShare" data-observe-target="FacebookShare.facebook.4"
      href={facebookShareUrl(adUrl)} target="_blank" rel="noopener noreferrer"
      onClick={() => { trackFacebookShare(adUrl); void copyPost(); }}
      className={textLink ? "flex min-h-11 items-center justify-center px-2 py-2 text-center text-xs font-medium text-brand-blue underline underline-offset-4" : `flex min-h-12 items-center justify-center rounded-[var(--radius-btn)] px-3 py-3 text-center text-sm font-semibold ${secondary ? "border border-brand-blue text-brand-blue" : "bg-brand-pink font-bold text-on-cta"}`}>
      {textLink ? "Share a Facebook post instead" : secondary ? "Open Facebook post" : "Share on Facebook"}<span className="sr-only"> (opens in a new tab)</span>
    </a>
    {!secondary && !textLink && copyState === "idle" && <p className="mt-2 text-xs text-neutral-600">Copies the item details and pickup link for you to paste into Facebook.</p>}
    {copyState === "copied" && <p role="status" className="mt-2 text-sm text-brand-green">Post copied. Paste it into your Facebook post.</p>}
    {copyState === "manual" && (secondary
      ? <p role="status" className="mt-2 text-sm text-neutral-600">Copying was blocked. Copy the post above and paste it into Facebook.</p>
      : <div className="mt-2">
      <p role="status" className="text-sm text-neutral-600">Copying was blocked. Copy the post below and paste it into Facebook.</p>
      <label htmlFor={`${id}-post`} className="mb-1 mt-2 block text-sm font-semibold">Facebook post to copy</label>
      <textarea data-observe="FacebookShare" data-observe-target="FacebookShare.select.3" id={`${id}-post`} readOnly rows={6} value={post}
        onClick={event => event.currentTarget.select()} className="w-full rounded-[var(--radius-btn)] border border-brand-border px-3 py-3 text-sm" />
      <button data-observe="FacebookShare" data-observe-target="FacebookShare.copy.2" type="button" onClick={() => void copyPost()}
        className="min-h-11 px-2 text-sm font-semibold text-brand-blue underline underline-offset-4">Copy again</button>
    </div>)}
  </div>;
}
