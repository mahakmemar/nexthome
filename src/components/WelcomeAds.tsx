"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { WelcomeSignIn } from "@/components/WelcomeSignIn";
import { TimeSlotsStep } from "@/components/wizard/TimeSlotsStep";
import type { WelcomeView } from "@/lib/welcome-schema";

async function publishReviewedAds(access: { token: string; browserSecret: string }, timeSlots: string[][], expectedVersion = 0) {
  const response = await fetch("/api/welcome/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...access, timeSlots, expectedVersion, confirmed: true }) });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body.ads as NonNullable<WelcomeView["ads"]>;
}

export function WelcomeAds() {
  const authSection = useRef<HTMLDivElement>(null);
  const access = useRef({ token: "", browserSecret: "" });
  const [view, setView] = useState<WelcomeView | null>(null);
  const [showAllAds, setShowAllAds] = useState(false);
  const [slots, setSlots] = useState<string[][]>([]);
  const [shared, setShared] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [published, setPublished] = useState<WelcomeView["ads"]>();
  const [copied, setCopied] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
    await Promise.resolve();
    if (!active) return;
    const fragment = window.location.hash.slice(1);
    const key = "swap-welcome-access";
    let saved: { token: string; browserSecret: string } | null = null;
    try { saved = JSON.parse(sessionStorage.getItem(key) || "null"); } catch { /* Private browsing can disable storage. */ }
    const token = /^[a-f0-9]{64}$/.test(fragment) ? fragment : saved?.token ?? "";
    const browserSecret = saved?.token === token && /^[a-f0-9]{64}$/.test(saved.browserSecret) ? saved.browserSecret : Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, "0")).join("");
    access.current = { token, browserSecret };
    try { sessionStorage.setItem(key, JSON.stringify(access.current)); } catch { /* The current page still works. */ }
    setOrigin(window.location.origin);
    const query = new URLSearchParams(window.location.search);
    const cleanQuery = new URLSearchParams(query);
    for (const key of ["welcomeSignedIn", "authError", "connectionError"]) cleanQuery.delete(key);
    window.history.replaceState(null, "", window.location.pathname + (cleanQuery.size ? `?${cleanQuery}` : "") + (token ? `#${token}` : ""));
    if (query.has("authError")) { setNeedsSignIn(true); setConfirmed(true); setError(query.get("authError") === "email_taken" ? "This sign-in matches an existing account. Connect Facebook from your account settings, then return here to publish." : "Sign-in wasn’t completed. Choose a login option below to try again."); }
    if (query.has("connectionError")) setError("We couldn't connect that login. It may already belong to another account. Try again with Facebook.");
    if (!token) { setError("Open the private welcome link you received to review your ads."); return; }
    fetch("/api/welcome", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(access.current) })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        if (active) {
          setView(body); setSlots(body.items.map(() => []));
          try {
            const selection = JSON.parse(sessionStorage.getItem("swap-welcome-times") || "null");
            if (selection?.token === token && Array.isArray(selection.slots) && selection.slots.length === body.items.length && selection.slots.every((times: unknown) => Array.isArray(times) && times.length <= 30 && times.every(time => typeof time === "string"))) {
              setSlots(selection.slots); setShared(selection.shared !== false);
              if (selection.reviewed && (selection.draftVersion ?? 0) === body.draftVersion) { setConfirmed(true); setNeedsSignIn(true); }
              if (selection.reviewed && (selection.draftVersion ?? 0) === body.draftVersion && query.get("welcomeSignedIn") === "1" && body.account && !body.ads) {
                setBusy(true);
                try {
                  const ads = await publishReviewedAds(access.current, selection.slots.map((times: string[]) => selection.shared !== false ? selection.slots[0] : times), body.draftVersion);
                  if (active) setPublished(ads);
                  sessionStorage.removeItem("swap-welcome-times");
                } catch (error) { if (active) setError(error instanceof Error ? error.message : "Couldn't publish. Review your pickup times and try again."); }
                finally { if (active) setBusy(false); }
              }
            }
          } catch { /* Missing or invalid browser state starts with no times selected. */ }
          if (body.ads && body.authenticated) setPublished(body.ads);
        }
      }).catch(error => { if (active) setError(error instanceof Error ? error.message : "We couldn't load your ads. Refresh to try again."); });
    }
    void load();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!view || published) return;
    try { sessionStorage.setItem("swap-welcome-times", JSON.stringify({ token: access.current.token, slots, shared, draftVersion: view.draftVersion, reviewed: confirmed && needsSignIn })); } catch { /* Optional convenience; publishing still works. */ }
  }, [view, slots, shared, published, confirmed, needsSignIn]);

  async function publish() {
    setBusy(true); setError(""); setNeedsSignIn(false);
    try {
      const ads = await publishReviewedAds(access.current, view?.ads ? [] : slots.map(item => shared ? slots[0] : item), view?.draftVersion ?? 0);
      setPublished(ads);
      try { sessionStorage.removeItem("swap-welcome-times"); } catch { /* Optional browser convenience. */ }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) { setError(error instanceof Error ? error.message : "Check your connection and try again. Your ads won't be duplicated."); }
    finally { setBusy(false); }
  }
  function rememberReview() {
    try { sessionStorage.setItem("swap-welcome-times", JSON.stringify({ token: access.current.token, slots, shared, draftVersion: view?.draftVersion ?? 0, reviewed: true })); } catch { /* Optional browser convenience. */ }
  }
  function chooseLogin() { rememberReview(); setError(""); setNeedsSignIn(true); }
  useEffect(() => { if (needsSignIn) authSection.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [needsSignIn]);

  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); setCopied(url); }
    catch { setError("Copy the ad link shown below its title."); }
  }
  const addressesComplete = view?.items.every(item => item.address.trim().length >= 3) ?? false;
  const complete = addressesComplete && slots.length > 0 && (shared ? slots[0].length > 0 : slots.every(times => times.length > 0));
  return <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 pb-32">
    {published ? <>
      <div className="rounded-3xl bg-brand-tint p-6"><p className="text-sm font-bold text-brand-blue">{published.length ? "YOU’RE LIVE" : "ADS REMOVED"}</p><h1 className="mt-2 text-3xl font-bold">{published.length ? `Your ${published.length === 1 ? "ad is" : "ads are"} published!` : "These ads have been removed"}</h1><p className="mt-2">{published.length ? `Here ${published.length === 1 ? "is the link to your ad" : "are the links to your ads"}. Share them with local people.` : "These ads are no longer available. You can manage your other items in My ads."}</p></div>
      {published.length > 0 && !!view?.removedCount && <p className="text-sm text-neutral-600">Some ads were removed and their links are no longer available.</p>}
      {published.map(ad => { const url = `${origin}/ads/${ad.id}`; return <section key={ad.id} className="rounded-2xl border border-brand-border bg-white p-5"><h2 className="text-lg font-bold">{ad.title}</h2><Link data-observe="WelcomeAds" data-observe-target="WelcomeAds.navigate.1" className="mt-2 block break-all text-sm text-brand-blue underline" href={`/ads/${ad.id}`}>{url}</Link><button data-observe="WelcomeAds" data-observe-target="WelcomeAds.copy.2" type="button" className="mt-3 text-sm font-semibold underline" onClick={() => copy(url)}>{copied === url ? "Copied!" : "Copy ad link"}</button></section>; })}
      <section className="space-y-4 rounded-2xl border border-brand-border bg-white p-5"><h2 className="text-xl font-bold">All your ads, one account</h2><p className="text-sm text-neutral-600">{published.length ? "Your ads are linked to the account you chose. You can manage them together in My ads." : "Your account remains available. Open My ads to manage your other items."}</p>
        <Link data-observe="WelcomeAds" data-observe-target="WelcomeAds.navigate.1" className="block text-center text-brand-blue underline" href="/my-ads">Go to My ads</Link>
      </section>
    </> : view ? <>
      <header className="rounded-3xl bg-brand-tint p-6"><p className="text-sm font-bold text-brand-blue">WELCOME TO SWAPCOMMUNITY</p><h1 className="mt-2 text-3xl font-bold">Welcome, {view.name}!</h1><p className="mt-3 text-lg">Your {view.items.length === 1 ? "ad is" : "ads are"} ready. Select pickup times, then publish.</p><p className="mt-2 text-sm text-neutral-600">Review your guest drafts below. Sign in with Facebook when you’re ready to publish.</p></header>
      <div id="welcome-ads" className="space-y-6">{view.items.slice(0, showAllAds ? view.items.length : 5).map((item, index) => <article key={index} className="overflow-hidden rounded-2xl border border-brand-border bg-white"><div className="flex gap-2 overflow-x-auto p-3">{item.photos.map(photo => <Image key={photo} src={photo} width={240} height={200} alt={item.title} className="h-48 w-60 flex-none rounded-xl object-cover" />)}</div><div className="space-y-3 p-5"><div className="flex items-start justify-between gap-3"><h2 className="text-2xl font-bold">{item.title}</h2>{!view.ads && <Link data-observe="WelcomeAds" data-observe-target="WelcomeAds.edit.7" prefetch={false} href={`/welcome/edit/${view.itemIds[index]}`} aria-label={`Edit ${item.title}`} aria-disabled={busy} onClick={event => { if (busy) event.preventDefault(); }} className="shrink-0 rounded-lg border border-brand-border px-3 py-2 text-sm font-semibold text-brand-blue">Edit</Link>}</div><p className="text-lg font-semibold">{item.price === 0 ? "Free" : `${item.priceMode === "pay" ? "Seller pays " : ""}$${item.price.toFixed(2)}`}</p><p className="whitespace-pre-wrap text-neutral-700">{item.description}</p><p className="text-sm text-neutral-600">Size: {item.size}</p><div className="rounded-xl bg-neutral-50 p-3 text-sm"><p className="font-semibold">Pickup location</p><p>{item.address || "Exact pickup address needed — choose Edit to add it before publishing."}</p>{item.publicArea && <p>Public area: {item.publicArea}</p>}<p className="mt-1 text-xs text-neutral-500">Your exact address is shared with the person who books pickup.</p></div></div></article>)}</div>
      {view.items.length > 5 && !showAllAds && <section aria-labelledby="welcome-more-ads" className="space-y-4 rounded-2xl border border-brand-border bg-white p-4">
        <div className="flex items-center justify-between gap-3"><h2 id="welcome-more-ads" className="font-bold">{view.items.length - 5} more ads</h2><button data-observe="WelcomeAds" data-observe-target="WelcomeAds.expand.8" type="button" aria-label={`Show all ${view.items.length} ads`} aria-controls="welcome-ads" onClick={() => setShowAllAds(true)} className="shrink-0 rounded-lg border border-brand-border px-4 py-2 text-sm font-semibold text-brand-blue">Show all</button></div>
        <div role="group" aria-label="Remaining ad thumbnails" tabIndex={0} className="grid max-h-56 grid-cols-6 gap-2 overflow-y-auto sm:grid-cols-10">{view.items.slice(5).map((item, index) => <div key={view.itemIds[index + 5]} className="relative aspect-square overflow-hidden rounded-lg bg-neutral-100"><Image src={item.photos[0]} alt={item.title} fill sizes="(max-width: 640px) 14vw, 72px" className="object-cover" /></div>)}</div>
      </section>}
      {view.ads ? <button data-observe="WelcomeAds" data-observe-target="WelcomeAds.publish.4" disabled={busy} onClick={publish} className="w-full rounded-xl bg-brand-pink px-5 py-4 font-bold text-on-cta disabled:opacity-40">{busy ? "Opening…" : "Continue to your published ads"}</button> : <>
        <section className="rounded-2xl border border-brand-border bg-white p-4"><h2 className="text-xl font-bold">Select pickup times</h2>{!addressesComplete && <p className="mt-2 text-sm text-amber-800">Choose Edit on each ad missing a pickup address and add your exact address before publishing. The city from Facebook is only an approximate location.</p>}
          {view.items.length > 1 && <label className="mt-4 flex items-center gap-3 text-sm font-semibold"><input data-observe="WelcomeAds" data-observe-target="WelcomeAds.change.5" type="checkbox" checked={shared} disabled={busy} onChange={e => { setShared(e.target.checked); setSlots(old => old.map((times, index) => index && !times.length ? [...old[0]] : times)); }} />Use the same times for all ads</label>}
          <fieldset disabled={busy} className="min-w-0 disabled:opacity-60">{(shared ? [view.items[0]] : view.items).map((item, index) => <div key={index}>{!shared && <h3 className="mt-6 font-bold">{item.title}</h3>}<TimeSlotsStep value={slots[index] ?? []} onChange={times => setSlots(old => old.map((value, position) => position === index ? times : value))} /></div>)}</fieldset>
        </section>
        <label className="flex items-start gap-3 text-sm"><input data-observe="WelcomeAds" data-observe-target="WelcomeAds.change.5" type="checkbox" className="mt-1 h-5 w-5 flex-none" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} /><span>I’ve reviewed these ads. I confirm these items match the photos and descriptions, contain nothing toxic or harmful, and will be available at the selected pickup times.</span></label>
        {!needsSignIn && <button data-observe="WelcomeAds" data-observe-target="WelcomeAds.publish.4" type="button" onClick={chooseLogin} disabled={!complete || !confirmed || busy} className="w-full rounded-xl bg-brand-pink px-5 py-4 text-lg font-bold text-on-cta disabled:opacity-40">{busy ? "Publishing…" : `Publish ${view.items.length === 1 ? "ad" : `${view.items.length} ads`}`}</button>}
        {needsSignIn && <div ref={authSection}><WelcomeSignIn account={view.account} onSignedIn={publish} onBack={() => { setNeedsSignIn(false); setError(""); try { sessionStorage.removeItem("swap-welcome-times"); } catch { /* Optional browser state. */ } }} onOAuth={rememberReview} busy={busy} /></div>}
      </>}
    </> : !error && <p role="status">Loading your prepared ads…</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>}

  </main>;
}
