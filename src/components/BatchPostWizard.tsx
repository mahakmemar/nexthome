"use client";

import Image from "next/image";
import { PostingSignInNotice } from "@/components/PostingSignInNotice";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PhotosStep } from "@/components/wizard/PhotosStep";
import { AddressStep } from "@/components/wizard/AddressStep";
import { TimeSlotsStep } from "@/components/wizard/TimeSlotsStep";
import { PostModeSwitcher } from "@/components/PostModeSwitcher";
import { StepHeader } from "@/components/wizard/StepHeader";
import { Continue, DiscardAdContext } from "@/components/wizard/Continue";
import { INITIAL_WIZARD_DATA, type WizardData, type PreviousPickupLocation, withPreviousPickupLocation, removeOwnedPostingDraft } from "@/lib/wizard";
import { MAX_BATCH_ITEMS } from "@/lib/ad-drafts";
import { slotLabel, sortSlots } from "@/lib/slots";

const STORAGE_KEY = "swapcommunity-batch-post-draft";
type Item = { id: string; photo: string; title: string; description: string; size: WizardData["size"]; times: string[] | null; suggestionFailed: boolean };
type Batch = {
  step: "photos" | "address" | "times";
  photos: string[];
  items: Item[];
  shared: WizardData;
  sameTimes: boolean;
};
const INITIAL: Batch = { step: "photos", photos: [], items: [], shared: { ...INITIAL_WIZARD_DATA, category: "GIVE_AWAY" }, sameTimes: true };
const buttonClass = "rounded-[var(--radius-btn)] border border-brand-border px-4 py-3 text-sm font-semibold";

export function BatchPostWizard({ signedIn, accountId = null, previousLocation }: { signedIn: boolean; accountId?: string | null; previousLocation?: PreviousPickupLocation | null }) {
  const router = useRouter();
  const [batch, setBatch] = useState<Batch>(() => ({ ...INITIAL, shared: withPreviousPickupLocation(INITIAL.shared, previousLocation) }));
  const generation = useRef(0);
  const [creationVersion, setCreationVersion] = useState(0);
  const [discardError, setDiscardError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(!signedIn);
  const [editing, setEditing] = useState(0);
  const [storageAvailable, setStorageAvailable] = useState(true);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && (!saved.ownerId || saved.ownerId === accountId) && Array.isArray(saved.photos) && Array.isArray(saved.items) && saved.shared && ["photos", "address", "times"].includes(saved.step)) {
        // Restore the unfinished batch even when an email link opens a new tab.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setBatch({ ...saved, shared: withPreviousPickupLocation({ ...INITIAL.shared, ...saved.shared }, previousLocation) });
      }
    } catch { /* Start a fresh batch if old storage is unavailable. */ }
    setReady(true);
  }, [accountId, previousLocation]);
  useEffect(() => {
    if (!ready) return;
    try {
      const saved = JSON.stringify({ ...batch, ownerId: accountId });
      localStorage.setItem(STORAGE_KEY, saved);
      sessionStorage.setItem(STORAGE_KEY, saved);
    }
    catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStorageAvailable(false);
    }
  }, [batch, ready, accountId]);

  function update(patch: Partial<Batch>) {
    if (creationVersion !== generation.current) return;
    setDiscardError(null);
    setError(null);
    setBatch(previous => ({ ...previous, ...patch }));
  }

  function discardAndRestart() {
    if (busy || uploadingPhotos) return;
    setDiscardError(null);
    try {
      removeOwnedPostingDraft(sessionStorage, STORAGE_KEY, accountId);
      removeOwnedPostingDraft(localStorage, STORAGE_KEY, accountId);
      setBatch({ ...INITIAL, shared: withPreviousPickupLocation({ ...INITIAL.shared }, previousLocation) });
      generation.current += 1;
      setCreationVersion(generation.current);
      setEditing(0);
      setError(null);
      setProgress("");
      window.scrollTo({ top: 0 });
    } catch { setDiscardError("We couldn't discard these ads. Please try again."); }
  }

  async function prepare() {
    setBusy(true);
    setError(null);
    const items: Item[] = [];
    for (const [index, photo] of batch.photos.entries()) {
      const previous = batch.items.find(item => item.photo === photo);
      if (previous) { items.push(previous); continue; }
      setProgress(`Preparing item ${index + 1} of ${batch.photos.length}…`);
      let title = "", description = "", suggestionFailed = false;
      let size: WizardData["size"] = "M";
      try {
        const response = await fetch("/api/ads/describe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ photos: [photo] }) });
        if (!response.ok) throw new Error("Suggestion unavailable");
        const result = await response.json();
        title = String(result.title || "").slice(0, 25);
        description = String(result.description || "").slice(0, 1000);
        if (["S", "M", "L", "XL"].includes(result.size)) size = result.size;
        suggestionFailed = !title;
      } catch { suggestionFailed = true; }
      items.push({ id: crypto.randomUUID(), photo, title, description, size, times: null, suggestionFailed });
      // Keep each completed suggestion if the page is reloaded mid-batch.
      setBatch(previous => ({ ...previous, items: [...items] }));
    }
    setBatch(previous => ({ ...previous, items, step: "address" }));
    setProgress("");
    setBusy(false);
  }

  const timesFor = (item: Item) => batch.sameTimes ? batch.shared.timeSlots : item.times ?? batch.shared.timeSlots;
  async function save() {
    if (busy || needsAuth) return;
    setBusy(true);
    setError(null);
    setNeedsAuth(false);
    try {
      const response = await fetch("/api/ad-drafts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        items: batch.items.map(item => ({ id: item.id, data: { ...batch.shared, photos: [item.photo], title: item.title, description: item.description, size: item.size, timeSlots: timesFor(item) } })),
      }) });
      if (response.status === 401) { setNeedsAuth(true); return; }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't save your drafts. Please try again.");
      try { localStorage.removeItem(STORAGE_KEY); sessionStorage.removeItem(STORAGE_KEY); } catch { /* Saving to the account already succeeded. */ }
      router.push("/my-ads");
      router.refresh();
    } catch (failure) { setError(failure instanceof Error ? failure.message : "We couldn't save your drafts. Please try again."); }
    finally { setBusy(false); }
  }

  if (!ready) return <p role="status" className="p-4">Loading your items…</p>;
  return <DiscardAdContext.Provider value={{ onDiscard: discardAndRestart, disabled: busy || uploadingPhotos, label: "Discard these ads", error: discardError }}>
  <div key={creationVersion} className="pb-40 desktop:mx-auto desktop:max-w-2xl">
    <StepHeader title={batch.step === "photos" ? "Post several items" : batch.step === "address" ? "Shared pickup address" : "Pickup times for your items"}
      onBack={busy ? undefined : batch.step === "photos" ? undefined : () => update({ step: batch.step === "times" ? "address" : "photos" })}
      onClose={busy ? undefined : () => router.push("/my-ads")} />
    {!busy && batch.step === "photos" && <PostModeSwitcher mode="several" disabled={uploadingPhotos} />}
    <p className="mx-4 mt-4 rounded-[var(--radius-btn)] bg-brand-tint p-3 text-sm">One photo = one item = one ad. We’ll suggest the details and save drafts. You review and publish each ad yourself.</p>
    {!storageAvailable && <p role="alert" className="mx-4 mt-3 text-sm text-red-800">Your browser cannot keep this unfinished batch after you leave. Keep this page open until your drafts are saved.</p>}
    {error && <p role="alert" className="mx-4 mt-3 rounded-[var(--radius-btn)] bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    {busy && <p role="status" className="p-4 text-center font-semibold">{progress || "Saving your unpublished drafts…"}</p>}
    {!busy && batch.step === "photos" && <PhotosStep value={batch.photos} maxPhotos={MAX_BATCH_ITEMS} oneItemPerPhoto onBusyChange={setUploadingPhotos}
      onChange={photos => update({ photos })} onContinue={prepare} />}
    {!busy && batch.step === "address" && <>
      <p className="mx-4 mt-4 text-sm text-neutral-600">{batch.items.length} items prepared. All ads start as free. Review the suggested details, size and price individually before publishing.</p>
      {batch.items.some(item => item.suggestionFailed) && <p role="status" className="mx-4 mt-3 text-sm text-amber-900">Some photo suggestions were unavailable. Those drafts will need a title and description during review.</p>}
      {previousLocation && batch.shared.address === previousLocation.address && <p className="mx-4 mt-4 text-sm text-neutral-600">Your previous pickup address is filled in. You can change it below.</p>}
      <AddressStep address={batch.shared.address} publicArea={batch.shared.publicArea} latitude={batch.shared.latitude} longitude={batch.shared.longitude}
        onChange={patch => update({ shared: { ...batch.shared, ...patch } })} onContinue={() => update({ step: "times" })} />
    </>}
    {!busy && batch.step === "times" && <>
      <fieldset className="mx-4 mt-5 space-y-3">
        <legend className="mb-2 font-semibold">How do you want to offer pickup times?</legend>
        <label className="flex items-center gap-3"><input data-observe="BatchPostWizard" data-observe-target="BatchPostWizard.sharedTimes.1" type="radio" name="pickup-times" checked={batch.sameTimes} onChange={() => update({ sameTimes: true })} />Same pickup times for all ads</label>
        <label className="flex items-center gap-3"><input data-observe="BatchPostWizard" data-observe-target="BatchPostWizard.individualTimes.2" type="radio" name="pickup-times" checked={!batch.sameTimes} onChange={() => { setEditing(0); update({ sameTimes: false }); }} />Different pickup times for each ad</label>
      </fieldset>
      {batch.sameTimes ? <TimeSlotsStep value={batch.shared.timeSlots} onChange={timeSlots => update({ shared: { ...batch.shared, timeSlots } })} /> : <div className="mt-4">
        <div className="mx-4 flex flex-wrap gap-2" role="group" aria-label="Choose an item to edit pickup times">
          {batch.items.map((item, index) => <button data-observe="BatchPostWizard" data-observe-target="BatchPostWizard.chooseItem.3" type="button" key={item.id} aria-pressed={editing === index} className={`${buttonClass} ${editing === index ? "bg-brand-navy text-white" : "bg-white"}`} onClick={() => setEditing(index)}>Item {index + 1}</button>)}
        </div>
        <p className="mx-4 mt-3 font-semibold">Pickup times for item {editing + 1}: {batch.items[editing]?.title || "Untitled item"}</p>
        {batch.items[editing] && <TimeSlotsStep key={batch.items[editing].id} value={timesFor(batch.items[editing])} onChange={times => update({ items: batch.items.map((item, index) => index === editing ? { ...item, times } : item) })} />}
      </div>}
      <section aria-labelledby="batch-items-heading" className="mx-4 mb-4">
        <h2 id="batch-items-heading" className="mb-3 text-lg font-bold">Your unpublished items</h2>
        <ul className="space-y-3">{batch.items.map((item, index) => <li key={item.id} className="flex gap-3 rounded-[var(--radius-card)] border border-brand-border p-3">
          <Image src={item.photo} width={72} height={72} className="h-18 w-18 rounded-lg object-cover" alt={`Item ${index + 1}`} />
          <div className="min-w-0"><p className="font-semibold">Item {index + 1}: {item.title || "Add a title during review"}</p><p className="mt-1 text-sm text-neutral-600">{timesFor(item).length ? sortSlots(timesFor(item)).map(time => slotLabel(time)).join(", ") : "Choose pickup times for this item"}</p>
            <button data-observe="BatchPostWizard" data-observe-target="BatchPostWizard.editTimes.4" type="button" className="mt-2 text-sm font-semibold text-brand-blue underline" onClick={() => { setEditing(index); update({ sameTimes: false }); }}>Edit times for item {index + 1}</button>
          </div>
        </li>)}</ul>
        <p className="mt-3 text-sm text-neutral-600">These ads will be saved in My ads. Nothing is published or available for booking yet.</p>
      </section>
      <Continue onClick={save} disabled={needsAuth || busy || !batch.items.length || batch.items.some(item => timesFor(item).length === 0)}
        feedback={needsAuth ? <PostingSignInNotice next="/post/several" /> : undefined}
        label={`Create ${batch.items.length} drafts — don’t publish`} />
    </>}
  </div>
  </DiscardAdContext.Provider>;
}
