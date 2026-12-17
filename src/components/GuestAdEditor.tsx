"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PhotosStep } from "@/components/wizard/PhotosStep";
import { PriceStep } from "@/components/wizard/PriceStep";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";
import { preparedAdSchema, type PreparedAd, type WelcomeView } from "@/lib/welcome-schema";

export function GuestAdEditor({ draftId }: { draftId: string }) {
  const router = useRouter();
  const access = useRef({ token: "", browserSecret: "" });
  const version = useRef(0);
  const [data, setData] = useState<PreparedAd | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  function update(patch: Partial<PreparedAd>) { setData(old => old ? { ...old, ...patch } : old); }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const saved = JSON.parse(sessionStorage.getItem("swap-welcome-access") || "null");
        if (!saved?.token || !saved?.browserSecret) throw new Error("Open your private welcome link first, then choose the ad to edit.");
        access.current = saved;
        const response = await fetch("/api/welcome", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(saved) });
        const body: WelcomeView & { error?: string } = await response.json();
        if (!response.ok) throw new Error(body.error || "Couldn't load your ad.");
        if (body.ads) throw new Error("These ads are already published. Sign in and edit them from My ads.");
        const index = body.itemIds.indexOf(draftId);
        if (index < 0) throw new Error("This ad is not part of your welcome link.");
        if (active) { version.current = body.draftVersion; setData(body.items[index]); }
      } catch (error) { if (active) setError(error instanceof Error ? error.message : "Couldn't load your ad. Try again."); }
    }
    void load();
    return () => { active = false; };
  }, [draftId]);

  async function save(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    setSaving(true); setError("");
    try {
      const response = await fetch("/api/welcome", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...access.current, draftId, expectedVersion: version.current, data }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Couldn't save your changes.");
      try {
        const selection = JSON.parse(sessionStorage.getItem("swap-welcome-times") || "null");
        if (selection?.token === access.current.token) sessionStorage.setItem("swap-welcome-times", JSON.stringify({ ...selection, reviewed: false, draftVersion: body.draftVersion }));
      } catch { /* Server-saved edits are available even if browser storage is unavailable. */ }
      router.push("/welcome"); router.refresh();
    } catch (error) { setError(error instanceof Error ? error.message : "Couldn't save. Your edits are still here; check your connection and try again."); }
    finally { setSaving(false); }
  }
  return <main className="mx-auto max-w-2xl space-y-6 px-4 py-6 pb-28">
    <Link data-observe="GuestAdEditor" data-observe-target="GuestAdEditor.back.1" href="/welcome" aria-disabled={saving || uploading} onClick={event => { if (saving || uploading) event.preventDefault(); }} className="text-sm font-semibold text-brand-blue underline">Back to your guest ads</Link>
    <header><h1 className="mt-3 text-2xl font-bold">Edit ad</h1><p className="mt-2 text-sm text-neutral-600">Save your changes and return to review. Your ad stays unpublished, and you don’t need to sign in yet.</p></header>
    {data ? <form data-observe="GuestAdEditor" data-observe-target="GuestAdEditor.save.2" onSubmit={event => void save(event)} className="space-y-6">
      <fieldset disabled={saving} className="min-w-0 space-y-6">
        <section aria-labelledby="guest-edit-photos"><h2 id="guest-edit-photos" className="text-lg font-bold">Photos</h2><PhotosStep value={data.photos} onChange={photos => update({ photos })} onBusyChange={setUploading} /></section>
        <div className="text-sm font-semibold"><label htmlFor="guest-ad-title">Title</label><input id="guest-ad-title" data-observe="GuestAdEditor" data-observe-target="GuestAdEditor.details.3" value={data.title} onChange={event => update({ title: event.target.value })} maxLength={25} required className="mt-2 w-full rounded-xl border border-brand-border bg-white px-4 py-3" /></div>
        <div className="text-sm font-semibold"><label htmlFor="guest-ad-description">Description</label><textarea id="guest-ad-description" data-observe="GuestAdEditor" data-observe-target="GuestAdEditor.details.3" value={data.description} onChange={event => update({ description: event.target.value })} maxLength={1000} rows={5} className="mt-2 w-full rounded-xl border border-brand-border bg-white px-4 py-3" /></div>
        <div className="text-sm font-semibold"><label htmlFor="guest-ad-size">Size</label><select id="guest-ad-size" data-observe="GuestAdEditor" data-observe-target="GuestAdEditor.details.3" value={data.size} onChange={event => update({ size: event.target.value as PreparedAd["size"] })} className="mt-2 w-full rounded-xl border border-brand-border bg-white px-4 py-3">{["S", "M", "L", "XL"].map(size => <option key={size}>{size}</option>)}</select></div>
        <section aria-labelledby="guest-edit-location" className="space-y-3"><h2 id="guest-edit-location" className="text-lg font-bold">Pickup location</h2><AddressAutocomplete {...data} onChange={location => update(location)} /><label className="block text-sm font-semibold">Public area (neighborhood or city)<input data-observe="GuestAdEditor" data-observe-target="GuestAdEditor.details.3" value={data.publicArea} onChange={event => update({ publicArea: event.target.value })} maxLength={120} className="mt-2 w-full rounded-xl border border-brand-border bg-white px-4 py-3" /></label></section>
        <section aria-labelledby="guest-edit-price"><h2 id="guest-edit-price" className="text-lg font-bold">Price</h2><PriceStep price={data.price} priceMode={data.priceMode} onChange={price => update({ price })} onModeChange={priceMode => update({ priceMode })} /></section>
        <p className="text-sm text-neutral-600">Choose or adjust pickup times when you return to the welcome review.</p>
      </fieldset>
      <div className="flex gap-3"><button data-observe="GuestAdEditor" data-observe-target="GuestAdEditor.save.2" disabled={saving || uploading || !preparedAdSchema.safeParse(data).success} className="flex-1 rounded-xl bg-brand-pink px-5 py-3 font-bold text-on-cta disabled:opacity-40">{saving ? "Saving…" : "Save changes"}</button><Link data-observe="GuestAdEditor" data-observe-target="GuestAdEditor.back.1" href="/welcome" aria-disabled={saving || uploading} onClick={event => { if (saving || uploading) event.preventDefault(); }} className="rounded-xl border border-brand-border px-5 py-3 font-semibold">Cancel</Link></div>
    </form> : !error && <p role="status">Loading your ad…</p>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
  </main>;
}
