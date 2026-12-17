"use client";

import { useState } from "react";

export function WelcomeLinkActions({ id, name, unavailable }: { id: string; name: string; unavailable?: string }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  async function copy() {
    setBusy(true); setError(""); setCopied(false);
    try {
      let link = url;
      if (!link) {
        const response = await fetch("/api/admin/welcome-invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "link", id }) });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        link = body.url; setUrl(link);
      }
      try { await navigator.clipboard.writeText(link); setCopied(true); }
      catch { setError("Select the link below to copy it, or press Copy link again."); }
    } catch (error) { setError(error instanceof Error ? error.message : "Couldn't get the welcome link. Try again."); }
    finally { setBusy(false); }
  }
  if (unavailable) return <p className="text-xs text-neutral-500">{unavailable} link</p>;
  return <div className="min-w-48 max-w-xs space-y-2">
    <button data-observe="WelcomeLinkActions" data-observe-target="WelcomeLinkActions.copy.1" type="button" disabled={busy} onClick={() => void copy()} className="rounded-lg border border-brand-border px-3 py-2 text-xs font-semibold text-brand-blue disabled:opacity-40">{busy ? "Getting link…" : copied ? "Copied!" : "Copy link"}</button>
    {url && <><input data-observe="WelcomeLinkActions" data-observe-target="WelcomeLinkActions.select.2" aria-label={`Welcome link for ${name}`} className="block w-full rounded-lg border border-brand-border px-2 py-2 text-xs" value={url} readOnly onFocus={event => event.target.select()} /><a data-observe="WelcomeLinkActions" data-observe-target="WelcomeLinkActions.open.3" href={url} target="_blank" rel="noopener noreferrer" className="inline-block text-xs font-semibold text-brand-blue underline">Open link</a></>}
    {copied && <span role="status" className="sr-only">Welcome link copied</span>}
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>;
}
