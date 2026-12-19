"use client";

import { facebookShareUrl } from "@/lib/facebook-share";
import { trackFacebookShare } from "@/lib/facebook-share-tracking";

export function FacebookShareLink({ adUrl, secondary = false }: { adUrl: string; secondary?: boolean }) {
  return <a data-observe="FacebookShare" data-observe-target="FacebookShare.facebook.4"
    href={facebookShareUrl(adUrl)} target="_blank" rel="noopener noreferrer" onClick={() => trackFacebookShare(adUrl)}
    className={`flex min-h-12 items-center justify-center rounded-[var(--radius-btn)] px-3 py-3 text-center text-sm font-semibold ${secondary ? "border border-brand-blue text-brand-blue" : "bg-brand-pink font-bold text-on-cta"}`}>
    {secondary ? "Open Facebook post" : "Share on Facebook"}<span className="sr-only"> (opens in a new tab)</span>
  </a>;
}
