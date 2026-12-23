"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AddressAutocomplete, type AddressValue } from "@/components/AddressAutocomplete";
import { MAX_PHOTOS } from "@/lib/photos";
import type { PreparedAd } from "@/lib/welcome-schema";

type Invite = { id: string; name: string; email: string; expiresAt: string; status: string };
const field = "w-full rounded-xl border border-brand-border bg-white px-3 py-2 text-sm";
export function AdminWelcomeInvites({ invites }: { invites: Invite[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [location, setLocation] = useState<AddressValue>({ address: "", publicArea: "", latitude: null, longitude: null });
  const [items, setItems] = useState<PreparedAd[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [suggestions, setSuggestions] = useState<Record<string, "working" | "done" | "failed">>({});
  function edit(index: number, patch: Partial<PreparedAd>) { setItems(old => old.map((item, i) => i === index ? { ...item, ...patch } : item)); setUrl(""); }
  async function suggest(photos: string[]) {
    const key = photos[0];
    setSuggestions(old => ({ ...old, [key]: "working" }));
    try {
      const response = await fetch("/api/ads/describe", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photos }), signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error("Suggestion unavailable");
      const result = await response.json();
      if (typeof result.title !== "string" || !result.title.trim()
        || typeof result.description !== "string" || !result.description.trim()) throw new Error("Incomplete suggestion");
      setItems(old => old.map(item => item.photos[0] === key ? {
        ...item,
        title: item.title.trim() ? item.title : result.title.trim().slice(0, 25),
        description: item.description.trim() ? item.description : result.description.trim().slice(0, 1000),
      } : item));
      setSuggestions(old => ({ ...old, [key]: "done" }));
    } catch {
      setSuggestions(old => ({ ...old, [key]: "failed" }));
    }
  }
  async function retry(photos: string[]) {
    setBusy(true); setUrl("");
    try { await suggest(photos); }
    finally { setBusy(false); }
  }
  async function upload(files: FileList | null, index?: number) {
    if (!files?.length) return;
    setBusy(true); setError(""); setUrl("");
    try {
      if (index === undefined && items.length + files.length > 10) throw new Error("Prepare up to 10 ads at a time.");
      if (index !== undefined && items[index].photos.length + files.length > MAX_PHOTOS) throw new Error(`Use up to ${MAX_PHOTOS} photos per ad.`);
      for (const file of Array.from(files)) {
        const form = new FormData(); form.set("file", file);
        const response = await fetch("/api/uploads", { method: "POST", body: form });
        const body = await response.json(); if (!response.ok) throw new Error(body.error);
        if (index === undefined) {
          setItems(old => [...old, { title: "", description: "", photos: [body.url], ...location, publicArea: location.publicArea ?? "", size: "M", price: 0, priceMode: "charge" }]);
          await suggest([body.url]);
        } else setItems(old => old.map((item, i) => i === index ? { ...item, photos: [...item.photos, body.url] } : item));
      }
    } catch (error) { setError(error instanceof Error ? error.message : "Couldn't upload the photos. Try again."); }
    finally { setBusy(false); }
  }
  async function create(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setUrl(""); setCopied(false);
    try {
      const response = await fetch("/api/admin/welcome-invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email, items: items.map(item => ({ ...item, ...location })) }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error);
      setUrl(body.url); router.refresh();
    } catch (error) { setError(error instanceof Error ? error.message : "Couldn't create the link. Try again."); }
    finally { setBusy(false); }
  }
  async function revoke(id: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/welcome-invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "revoke", id }) });
      if (!response.ok) throw new Error("Couldn't revoke the link.");
      setUrl(""); router.refresh();
    } catch (error) { setError(error instanceof Error ? error.message : "Try again."); }
    finally { setBusy(false); }
  }
  return <div className="space-y-8">
    <form onSubmit={create} data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.create.1" className="space-y-5">
      <fieldset disabled={busy} className="space-y-5 disabled:opacity-60">
        <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">Guest name<input data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.edit.2" className={field} value={name} onChange={e => { setName(e.target.value); setUrl(""); }} required maxLength={100} /></label><label className="text-sm font-semibold">Guest email (optional)<input data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.edit.2" className={field} type="email" value={email} onChange={e => { setEmail(e.target.value); setUrl(""); }} /></label></div>
        <section className="rounded-2xl border border-brand-border bg-white p-4"><h2 className="mb-3 font-bold">Shared pickup location</h2><AddressAutocomplete {...location} onChange={value => { setLocation(value); setUrl(""); }} /></section>
        <label className="block rounded-xl border border-dashed border-brand-border p-4 text-sm font-semibold">Add items (one photo per item to start, up to 10 ads)<input data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.upload.3" className="mt-2 block w-full text-sm" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e => { void upload(e.target.files); e.target.value = ""; }} /></label>
        <p className="text-sm text-neutral-600">Upload a photo to automatically fill in the item’s title and description. Review and edit them before creating the welcome link.</p>
        {items.map((item, index) => <section key={index} className="space-y-3 rounded-2xl border border-brand-border bg-white p-4"><h2 className="font-bold">Ad {index + 1}</h2><div className="flex gap-2 overflow-x-auto">{item.photos.map(photo => <Image key={photo} src={photo} alt={`Item ${index + 1}`} width={120} height={100} className="h-24 w-28 rounded-xl object-cover" />)}</div>
          <div role="status" aria-live="polite" className="text-sm text-neutral-600">
            {suggestions[item.photos[0]] === "working" && "Filling in the title and description from your photo…"}
            {suggestions[item.photos[0]] === "done" && "Title and description filled in from your photo. You can edit both below."}
            {suggestions[item.photos[0]] === "failed" && <>We couldn’t fill in the details from this photo. Write them below or <button data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.suggest.7" type="button" className="min-h-11 px-2 font-semibold text-brand-navy underline" onClick={() => void retry(item.photos)}>Try again</button>.</>}
          </div>
          <label className="block text-sm">Title<input data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.edit.2" className={field} value={item.title} maxLength={25} required onChange={e => edit(index, { title: e.target.value })} /></label>
          <label className="block text-sm">Description<textarea data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.edit.2" className={field} value={item.description} maxLength={1000} rows={4} onChange={e => edit(index, { description: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-3"><label className="text-sm">Price (0 = free)<input data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.edit.2" className={field} type="number" min={0} max={1000000} step="0.01" value={item.price} onChange={e => edit(index, { price: Number(e.target.value) })} required /></label><label className="text-sm">Size<select data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.edit.2" className={field} value={item.size} onChange={e => edit(index, { size: e.target.value as PreparedAd["size"] })}>{["S", "M", "L", "XL"].map(size => <option key={size}>{size}</option>)}</select></label></div>
          <label className="block text-sm">More photos for this ad<input data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.upload.3" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e => { void upload(e.target.files, index); e.target.value = ""; }} /></label>
          <button data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.remove.4" type="button" className="text-sm text-red-700 underline" onClick={() => { setItems(old => old.filter((_, i) => i !== index)); setUrl(""); }}>Remove this ad</button>
        </section>)}
        <p className="text-sm text-neutral-600">Pickup times are chosen by the seller. Guest drafts remain private until they review, choose an account and publish. This creates a private link; it does not send an email.</p>
        <button data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.create.1" disabled={!items.length || !location.address.trim()} className="w-full rounded-xl bg-brand-navy px-5 py-3 font-bold text-white disabled:opacity-40">{busy ? "Working…" : "Create welcome link"}</button>
      </fieldset>
    </form>
    {url && <section className="space-y-3 rounded-2xl bg-brand-tint p-5"><h2 className="font-bold">Welcome link ready</h2><p className="text-sm">Copy this private link and send it to the seller. It expires in 7 days. Anyone with it can review and publish these ads.</p><input data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.copy.5" aria-label="Private welcome link" className={field} readOnly value={url} onFocus={e => e.target.select()} /><button data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.copy.5" type="button" className="font-semibold underline" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setError("Select and copy the welcome link above."); } }}>{copied ? "Copied!" : "Copy welcome link"}</button></section>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    <section className="space-y-3"><h2 className="text-xl font-bold">Recent invitations</h2>{invites.length === 0 && <p className="text-sm text-neutral-600">No invitations yet.</p>}{invites.map(invite => <div key={invite.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-border bg-white p-4"><div><p className="font-semibold">{invite.name}</p><p className="text-sm">{invite.email}</p><p className="text-xs text-neutral-500">{invite.status === "Pending" ? "Guest · Unpublished" : invite.status} · Expires {new Date(invite.expiresAt).toLocaleDateString()}</p></div>{invite.status === "Pending" && <button data-observe="AdminWelcomeInvites" data-observe-target="AdminWelcomeInvites.revoke.6" type="button" disabled={busy} onClick={() => revoke(invite.id)} className="text-sm text-red-700 underline">Revoke link</button>}</div>)}</section>
  </div>;
}
