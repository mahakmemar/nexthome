"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TimeSlotsStep } from "@/components/wizard/TimeSlotsStep";
import { PickupDay } from "@/components/PickupDay";
import { groupSlotsByDay, isSlotInPast, slotLabel } from "@/lib/slots";

export function SellerTimesSection({ adId, timeSlots, contentVersion, booked = false, bookedSlot = null }: { adId: string; timeSlots: string[]; contentVersion: number; booked?: boolean; bookedSlot?: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [draftVersion, setDraftVersion] = useState(contentVersion);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function edit() {
    if (booked) return;
    setDraft(timeSlots.filter(slot => !isSlotInPast(slot)));
    setDraftVersion(contentVersion);
    setError(null);
    setSaved(false);
    setEditing(true);
  }

  async function save() {
    if (booked) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/ads/${adId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timeSlots: draft, expectedVersion: draftVersion }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(response.status >= 500 ? "We couldn't save your times right now. Please try again." : body.error ?? "We couldn't save your times. Please try again.");
        return;
      }
      setEditing(false);
      setSaved(true);
      router.refresh();
    } catch {
      setError("We couldn't connect to save your times. Check your connection and try again. Your changes are still here.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="seller-times" className="mt-6">
      <h2 id="seller-times" className="text-base font-bold text-neutral-900">Pick-up times</h2>
      {booked ? <>
        <div data-testid="seller-booked-time" className="my-3 rounded-[var(--radius-btn)] border border-brand-blue bg-brand-tint p-4">
          <h3 className="font-bold text-brand-navy">Booked pickup time</h3>
          <p className="mt-1 font-semibold text-brand-navy">{bookedSlot ? slotLabel(bookedSlot) : "A pickup time was not recorded for this booking."}</p>
        </div>
        <p className="mb-3 text-sm text-neutral-600">These times are view only. You can’t change pickup times while this ad is booked.</p>
      </> : <p className="mb-3 text-sm text-neutral-500">This is your ad. Manage the times you can offer for pick-up.</p>}
      {editing && !booked ? (
        <>
          <fieldset disabled={saving} aria-label="Edit pick-up times" className="min-w-0">
            <TimeSlotsStep value={draft} onChange={setDraft} />
          </fieldset>
          {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
          <div className="flex gap-3">
            <button data-observe="SellerTimesSection" data-observe-target="SellerTimesSection.save.2"
              type="button" onClick={() => void save()} disabled={saving || draft.length === 0}
              className="flex-1 rounded-[var(--radius-btn)] bg-brand-blue px-4 py-3 text-sm font-bold text-white disabled:opacity-40">
              {saving ? "Saving…" : "Save times"}
            </button>
            <button data-observe="SellerTimesSection" data-observe-target="SellerTimesSection.cancel.3"
              type="button" onClick={() => setEditing(false)} disabled={saving}
              className="rounded-[var(--radius-btn)] border border-brand-border px-4 py-3 text-sm font-semibold disabled:opacity-40">
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          {!booked && timeSlots.length === 0 && <p className="mb-3 text-sm text-neutral-600">Your pick-up times have passed. Add new times so someone can book this item.</p>}
          <div className="space-y-3">
            {groupSlotsByDay(booked && bookedSlot ? [...new Set([...timeSlots, bookedSlot])] : timeSlots).map(day => (
              <PickupDay key={day.key} title={day.title} initiallyOpen={booked && day.items.some(item => item.slot === bookedSlot)}>
                <ul className="grid grid-cols-2 gap-2">
                  {day.items.map(item => <li key={item.slot} data-testid={booked && item.slot === bookedSlot ? "seller-booked-slot" : undefined} className={`rounded-[var(--radius-btn)] border py-3 text-center text-sm font-semibold ${booked && item.slot === bookedSlot ? "border-brand-blue bg-brand-tint text-brand-navy" : "border-brand-border"}`}>{item.label}{booked && <span className="mt-1 block text-xs font-normal">{item.slot === bookedSlot ? "Booked time" : "Other offered time"}</span>}</li>)}
                </ul>
              </PickupDay>
            ))}
          </div>
          {saved && !booked && <p role="status" className="mt-3 text-sm text-brand-green">Pick-up times saved.</p>}
          {!booked && <button data-observe="SellerTimesSection" data-observe-target="SellerTimesSection.edit.1"
            type="button" onClick={edit}
            className="mt-3 w-full rounded-[var(--radius-btn)] border border-brand-blue px-4 py-3 text-sm font-semibold text-brand-blue">
            Edit times
          </button>}
        </>
      )}
    </section>
  );
}
