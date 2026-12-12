"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PhotosStep } from "@/components/wizard/PhotosStep";
import { PriceStep } from "@/components/wizard/PriceStep";
import { TimeSlotsStep } from "@/components/wizard/TimeSlotsStep";
import { isValidPriceAmount, type PriceMode } from "@/lib/money";

export function AdEditor({ ad, relist, requestId, fromCalendar = false }: {
  ad: { id: string; title: string; description: string; publicArea: string | null; price: number; photos: string[]; timeSlots: string[]; hadExpiredTimes: boolean; contentVersion: number; isPaused: boolean };
  relist: boolean;
  requestId: string;
  fromCalendar?: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(ad.title);
  const [description, setDescription] = useState(ad.description);
  const [publicArea, setPublicArea] = useState(ad.publicArea ?? "");
  const [photos, setPhotos] = useState(ad.photos);
  const [slots, setSlots] = useState(relist ? [] : ad.timeSlots);
  const [price, setPrice] = useState(Math.abs(ad.price));
  const [priceMode, setPriceMode] = useState<PriceMode>(ad.price < 0 ? "pay" : "charge");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(null);
    try {
      const response = await fetch(`/api/ads/${ad.id}${relist ? "/relist" : ""}`, {
        method: relist ? "POST" : "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "edit", title, description, publicArea, photos, timeSlots: slots, price, priceMode, expectedVersion: ad.contentVersion, requestId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { setError(body.error ?? "We couldn't save your ad. Please try again."); return; }
      router.push(fromCalendar ? "/account#pickup-calendar" : `/ads/${body.id}`); router.refresh();
    } catch { setError("We couldn't connect. Your edits are still here. Check your connection and try again."); }
    finally { setSaving(false); }
  }
  const valid = title.trim().length > 0 && photos.length > 0 && slots.length > 0 && isValidPriceAmount(price) && (priceMode !== "pay" || price > 0);
  return <form data-observe="AdEditor" data-observe-target="AdEditor.save.1" onSubmit={event => void save(event)} className="space-y-6">
    <p className="text-sm text-neutral-600">{relist ? "Publish a new ad using these details. Choose new pick-up times. The completed ad and its pickup history will stay unchanged." : ad.isPaused ? "Your ad stays paused when you save. Resume it when you're ready for bookings." : "Update your ad's details. Your changes become visible when you save."}</p>
    <fieldset disabled={saving} className="min-w-0 space-y-6">
      <div><label htmlFor="edit-public-area" className="mb-2 block text-sm font-semibold">Public area (neighborhood or city)</label>
        <input data-observe="AdEditor" data-observe-target="AdEditor.publicArea.6" id="edit-public-area" value={publicArea} onChange={event => setPublicArea(event.target.value)} maxLength={120} placeholder="e.g. Kitsilano, Vancouver" className="w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-4 py-3" />
        <p className="mt-2 text-sm text-neutral-600">Only this area and an approximate map are public. Do not include your street address or access instructions here.</p></div>
      <div><label htmlFor="ad-title" className="mb-2 block text-sm font-semibold">Title</label>
        <input data-observe="AdEditor" data-observe-target="AdEditor.title.2" id="ad-title" value={title} onChange={event => setTitle(event.target.value)} required maxLength={100} className="w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-4 py-3" /></div>
      <div><label htmlFor="ad-description" className="mb-2 block text-sm font-semibold">Description</label>
        <textarea data-observe="AdEditor" data-observe-target="AdEditor.description.3" id="ad-description" value={description} onChange={event => setDescription(event.target.value)} maxLength={1000} rows={4} className="w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-4 py-3" /></div>
      <section aria-labelledby="edit-photos"><h2 id="edit-photos" className="text-lg font-bold">Photos</h2>
        <PhotosStep value={photos} onChange={setPhotos} onBusyChange={setUploading} /></section>
      <section aria-labelledby="edit-price"><h2 id="edit-price" className="text-lg font-bold">Price</h2>
        <PriceStep price={price} priceMode={priceMode} onChange={setPrice} onModeChange={setPriceMode} /></section>
      <section aria-labelledby="edit-times"><h2 id="edit-times" className="text-lg font-bold">Pick-up times</h2>
        {!relist && (ad.hadExpiredTimes || ad.timeSlots.length === 0) && <p role="status" className="mt-3 rounded-[var(--radius-btn)] bg-neutral-100 p-3 text-sm text-neutral-700">
          {ad.hadExpiredTimes ? "Expired pick-up times are excluded. Keep your selected future times or choose new ones below." : "Add new pick-up times so buyers can book this ad."}
        </p>}
        <TimeSlotsStep value={slots} onChange={setSlots} /></section>
    </fieldset>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap gap-3">
      <button data-observe="AdEditor" data-observe-target="AdEditor.submit.4" type="submit" disabled={saving || uploading || !valid} className="flex-1 rounded-[var(--radius-btn)] bg-brand-pink px-5 py-3 font-bold text-on-cta disabled:opacity-40">
        {saving ? "Saving…" : relist ? "Publish again" : "Save changes"}
      </button>
      <Link data-observe="AdEditor" data-observe-target="AdEditor.cancel.5" href={fromCalendar ? "/account#pickup-calendar" : `/ads/${ad.id}`} aria-disabled={saving} onClick={event => { if (saving) event.preventDefault(); }} className="rounded-[var(--radius-btn)] border border-brand-border px-5 py-3 font-semibold aria-disabled:opacity-40">Cancel</Link>
    </div>
  </form>;
}
