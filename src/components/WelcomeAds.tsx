"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { TimeSlotsStep } from "@/components/wizard/TimeSlotsStep";
import type { WelcomeView } from "@/lib/welcome-schema";

export function WelcomeAds() {
  const access = useRef({ token: "", browserSecret: "" });
  const [view, setView] = useState<WelcomeView | null>(null);
  const [slots, setSlots] = useState<string[][]>([]);
  const [shared, setShared] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [published, setPublished] = useState<WelcomeView["ads"]>();
  const [copied, setCopied] = useState("");
  const [connected, setConnected] = useState("");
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
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setOrigin(window.location.origin);
    const query = new URLSearchParams(window.location.search);
    setConnected(query.get("connected") === "google" ? "Google" : query.get("connected") === "facebook" ? "Facebook" : "");
    if (query.has("connectionError")) setError("We couldn't connect that login. It may already belong to another account. You can try again or use email sign-in.");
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
    try { sessionStorage.setItem("swap-welcome-times", JSON.stringify({ token: access.current.token, slots, shared })); } catch { /* Optional convenience; publishing still works. */ }
  }, [view, slots, shared, published]);

  async function publish() {
    setBusy(true); setError(""); setNeedsSignIn(false);
    try {
      const response = await fetch("/api/welcome/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...access.current, timeSlots: view?.ads ? [] : slots.map(item => shared ? slots[0] : item), confirmed: true }) });
      const body = await response.json();
      if (!response.ok) { setNeedsSignIn(response.status === 401 || response.status === 409); throw new Error(body.error); }
      setPublished(body.ads);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) { setError(error instanceof Error ? error.message : "Check your connection and try again. Your ads won't be duplicated."); }
    finally { setBusy(false); }
  }
  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); setCopied(url); }
    catch { setError("Copy the ad link shown below its title."); }
  }
  const complete = slots.length > 0 && (shared ? slots[0].length > 0 : slots.every(times => times.length > 0));
  return <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 pb-32">
    {published ? <>
      <div className="rounded-3xl bg-brand-tint p-6"><p className="text-sm font-bold text-brand-blue">YOU’RE LIVE</p><h1 className="mt-2 text-3xl font-bold">Your {published.length === 1 ? "ad is" : "ads are"} published!</h1><p className="mt-2">Here {published.length === 1 ? "is the link to your ad" : "are the links to your ads"}. Share them with local people.</p></div>
      {published.map(ad => { const url = `${origin}/ads/${ad.id}`; return <section key={ad.id} className="rounded-2xl border border-brand-border bg-white p-5"><h2 className="text-lg font-bold">{ad.title}</h2><Link data-observe="WelcomeAds" data-observe-target="WelcomeAds.navigate.1" className="mt-2 block break-all text-sm text-brand-blue underline" href={`/ads/${ad.id}`}>{url}</Link><button data-observe="WelcomeAds" data-observe-target="WelcomeAds.copy.2" type="button" className="mt-3 text-sm font-semibold underline" onClick={() => copy(url)}>{copied === url ? "Copied!" : "Copy ad link"}</button></section>; })}
      <section className="space-y-4 rounded-2xl border border-brand-border bg-white p-5"><h2 className="text-xl font-bold">Make your next visit easy</h2><p className="text-sm text-neutral-600">Your account is ready. Set a password or connect a login below. You can also keep signing in with an email verification link.</p>
        {connected && <p role="status" className="font-semibold">{connected} connected.</p>}
        <Link data-observe="WelcomeAds" data-observe-target="WelcomeAds.navigate.1" className="block rounded-xl bg-brand-navy px-4 py-3 text-center font-bold text-white" href="/account/password">Set a password</Link>
        {(["google", "facebook"] as const).map(provider => <form key={provider} action={`/api/auth/${provider}/connect`} method="post" data-observe="WelcomeAds" data-observe-target="WelcomeAds.connect.3"><button data-observe="WelcomeAds" data-observe-target="WelcomeAds.connect.3" className="w-full rounded-xl border border-brand-border px-4 py-3 font-semibold">Connect {provider === "google" ? "Google" : "Facebook"}</button></form>)}
        <Link data-observe="WelcomeAds" data-observe-target="WelcomeAds.navigate.1" className="block text-center text-brand-blue underline" href="/my-ads">Go to My ads</Link>
      </section>
    </> : view ? <>
      <header className="rounded-3xl bg-brand-tint p-6"><p className="text-sm font-bold text-brand-blue">WELCOME TO SWAPCOMMUNITY</p><h1 className="mt-2 text-3xl font-bold">Welcome, {view.name}!</h1><p className="mt-3 text-lg">Your {view.items.length === 1 ? "ad is" : "ads are"} ready. Select pickup times, then publish.</p><p className="mt-2 text-sm text-neutral-600">Review everything below. You don’t need a password to get started.</p></header>
      {view.items.map((item, index) => <article key={index} className="overflow-hidden rounded-2xl border border-brand-border bg-white"><div className="flex gap-2 overflow-x-auto p-3">{item.photos.map(photo => <Image key={photo} src={photo} width={240} height={200} alt={item.title} className="h-48 w-60 flex-none rounded-xl object-cover" />)}</div><div className="space-y-3 p-5"><h2 className="text-2xl font-bold">{item.title}</h2><p className="text-lg font-semibold">{item.price === 0 ? "Free" : `${item.priceMode === "pay" ? "Seller pays " : ""}$${item.price.toFixed(2)}`}</p><p className="whitespace-pre-wrap text-neutral-700">{item.description}</p><p className="text-sm text-neutral-600">Size: {item.size}</p><div className="rounded-xl bg-neutral-50 p-3 text-sm"><p className="font-semibold">Pickup location</p><p>{item.address}</p>{item.publicArea && <p>Public area: {item.publicArea}</p>}<p className="mt-1 text-xs text-neutral-500">Your exact address is shared with the person who books pickup.</p></div></div></article>)}
      {view.ads ? <button data-observe="WelcomeAds" data-observe-target="WelcomeAds.publish.4" disabled={busy} onClick={publish} className="w-full rounded-xl bg-brand-pink px-5 py-4 font-bold text-on-cta disabled:opacity-40">{busy ? "Opening…" : "Continue to your published ads"}</button> : <>
        <section className="rounded-2xl border border-brand-border bg-white p-4"><h2 className="text-xl font-bold">Select pickup times</h2>
          {view.items.length > 1 && <label className="mt-4 flex items-center gap-3 text-sm font-semibold"><input data-observe="WelcomeAds" data-observe-target="WelcomeAds.change.5" type="checkbox" checked={shared} disabled={busy} onChange={e => { setShared(e.target.checked); setSlots(old => old.map((times, index) => index && !times.length ? [...old[0]] : times)); }} />Use the same times for all ads</label>}
          <fieldset disabled={busy} className="min-w-0 disabled:opacity-60">{(shared ? [view.items[0]] : view.items).map((item, index) => <div key={index}>{!shared && <h3 className="mt-6 font-bold">{item.title}</h3>}<TimeSlotsStep value={slots[index] ?? []} onChange={times => setSlots(old => old.map((value, position) => position === index ? times : value))} /></div>)}</fieldset>
        </section>
        <label className="flex items-start gap-3 text-sm"><input data-observe="WelcomeAds" data-observe-target="WelcomeAds.change.5" type="checkbox" className="mt-1 h-5 w-5 flex-none" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} /><span>I confirm these items match the photos and descriptions, contain nothing toxic or harmful, and will be available at the selected pickup times.</span></label>
        <button data-observe="WelcomeAds" data-observe-target="WelcomeAds.publish.4" type="button" onClick={publish} disabled={!complete || !confirmed || busy} className="w-full rounded-xl bg-brand-pink px-5 py-4 text-lg font-bold text-on-cta disabled:opacity-40">{busy ? "Publishing…" : `Publish ${view.items.length === 1 ? "ad" : `${view.items.length} ads`}`}</button>
      </>}
    </> : !error && <p role="status">Loading your prepared ads…</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>}
    {needsSignIn && <div className="flex gap-4"><Link data-observe="WelcomeAds" data-observe-target="WelcomeAds.navigate.1" href="/login?next=/welcome" className="text-brand-blue underline">Sign in to continue</Link><form action="/api/auth/logout" method="post" data-observe="WelcomeAds" data-observe-target="WelcomeAds.logout.6"><button data-observe="WelcomeAds" data-observe-target="WelcomeAds.logout.6" type="button" className="text-brand-blue underline" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.reload(); }}>Sign out of this account</button></form></div>}
  </main>;
}
