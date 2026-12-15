"use client";

import { PostingSignInNotice } from "@/components/PostingSignInNotice";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { FixedBottomBar } from "@/components/FixedBottomBar";
import { categoryLabel, SIZES } from "@/lib/types";
import { slotLabel, sortSlots } from "@/lib/slots";
import { formatPrice, isValidPriceAmount } from "@/lib/money";
import type { Step, WizardData } from "@/lib/wizard";

export function PublishStep({
  data,
  submitting,
  onPublish,
  onSaveLater,
  onDiscard,
  onEdit,
  savedForLater = false,
  needsAuth = false,
  error = null,
  loginNext = "/post",
}: {
  data: WizardData;
  loginNext?: string;
  submitting: boolean;
  onPublish: () => void;
  onSaveLater: () => void;
  onDiscard: () => void;
  onEdit?: (step: Step) => void;
  savedForLater?: boolean;
  /** Publishing was refused because nobody is logged in. */
  needsAuth?: boolean;
  /** Why the last attempt failed, if it did. */
  error?: string | null;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const authRef = useRef<HTMLDivElement>(null);
  // Make sure the message is on screen, above the fixed publish bar.
  useEffect(() => {
    if (needsAuth || error) authRef.current?.scrollIntoView({ block: "center" });
  }, [needsAuth, error]);

  const timeSlotLabel =
    data.timeSlots.length === 0
      ? "Not set"
      : data.timeSlots.length === 1
        ? slotLabel(data.timeSlots[0])
        : `${data.timeSlots.length} options: ${sortSlots(data.timeSlots).map((s) => slotLabel(s)).join(", ")}`;

  const complete = data.title.trim().length > 0 && data.photos.length > 0 && data.timeSlots.length > 0 && data.address.trim().length >= 3 && isValidPriceAmount(data.price) && (data.priceMode !== "pay" || data.price > 0);
  const size = SIZES.find(size => size.key === data.size);

  return (
    <div className="pb-60 desktop:pb-0">
      {data.photos[0] && (
        <div className="relative h-64 w-full overflow-hidden bg-brand-tint">
          <Image src={data.photos[0]} alt={data.title || "Ad preview"} fill sizes="(min-width: 768px) 672px, 100vw" className="object-cover" />
        </div>
      )}
      {onEdit && <div className="border-b border-brand-border px-4 pb-4">
        <EditDraftButton label="Edit photos" onClick={() => onEdit("photos")} disabled={submitting} />
      </div>}
      <div className="border-b border-brand-border px-4 py-3 text-sm font-semibold text-brand-pink-dark">
        Drop-off
      </div>

      <section aria-label="Item summary" className="border-b border-brand-border px-4 py-4">
        <h2 className="text-xl font-bold text-foreground">{data.title || "Untitled ad"}</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm text-neutral-700">{data.description || "No description added."}</p>
        <p className="mt-3 text-sm text-neutral-600">Size: {size ? `${size.label} · ${size.hint}` : data.size}</p>
        {onEdit && <EditDraftButton label="Edit item details" onClick={() => onEdit("details")} disabled={submitting} />}
      </section>
      {!complete && <p role="alert" className="mx-4 mt-3 rounded-[var(--radius-btn)] bg-amber-50 p-3 text-sm text-amber-900">Complete the item title, photos, pickup address, times and price before publishing.</p>}
      <Row label="Category" value={categoryLabel(data.category ?? "")} />
      <Row label="Public area" value={data.publicArea || "Approximate map area only"} />
      <Row label="Private pick-up address" value={data.address}>
        {onEdit && <EditDraftButton label="Edit pickup address" onClick={() => onEdit("address")} disabled={submitting} />}
      </Row>
      <p className="px-4 py-3 text-sm text-neutral-600">Your exact pickup details are visible only to you and the currently booked buyer.</p>
      <Row label="Photos" value={`${data.photos.length} photo${data.photos.length === 1 ? "" : "s"}`} />
      {data.placement && <Row label="Placement" value={data.placement} />}
      {data.floor && <Row label="Floor" value={data.floor} />}
      {data.fitsInElevator && <Row label="Fits in the elevator" value="Yes" />}
      {data.canHelpCarry && <Row label="Can help carry" value="Yes" />}
      <Row label="When can the pick-up happen?" value={timeSlotLabel}>
        {onEdit && <EditDraftButton label="Edit pickup times" onClick={() => onEdit("time-slots")} disabled={submitting} />}
      </Row>

      <div className="border-t border-brand-border" />
      <Row label={data.priceMode === "pay" ? "I pay for pick-up" : "My price"} value={formatPrice(data.price)} bold>
        {onEdit && <EditDraftButton label="Edit price" onClick={() => onEdit("price")} disabled={submitting} />}
      </Row>

      <label className="flex items-start gap-3 px-4 py-5 text-sm text-neutral-600">
        <input data-observe="PublishStep" data-observe-target="PublishStep.change.2"
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-1 h-5 w-5"
        />
        <span>
          I confirm that what is being picked up:
          <br />- matches the photos and description in the ad
          <br />- does not contain anything toxic or harmful
          <br />- will be available at the time for pick-up
        </span>
      </label>


      {error && (
        <div ref={authRef} role="alert" data-testid="publish-error" className="mx-4 mb-4 rounded-[var(--radius-card)] bg-red-50 p-4 text-sm text-red-900 desktop:mx-0">
          <p className="font-semibold">Your ad wasn&apos;t published.</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      <FixedBottomBar>
        {needsAuth && <PostingSignInNotice next={loginNext} />}
        {savedForLater && (
          <p role="status" className="mb-3 rounded-[var(--radius-card)] border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900 shadow-sm">
            This ad is saved for later. You can find it in My ads.
          </p>
        )}
        <button data-observe="PublishStep" data-observe-target="PublishStep.onPublish.5"
          onClick={onPublish}
          disabled={needsAuth || !complete || !confirmed || submitting}
          className="w-full rounded-[var(--radius-btn)] bg-brand-pink py-4 text-center text-base font-bold text-on-cta shadow-lg disabled:opacity-40"
        >
          {submitting ? "PUBLISHING..." : "PUBLISH AD"}
        </button>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button data-observe="PublishStep" data-observe-target="PublishStep.saveLater.6"
            type="button"
            onClick={onSaveLater}
            disabled={needsAuth || submitting}
            className="rounded-[var(--radius-btn)] border border-brand-border bg-white px-3 py-2.5 text-sm font-semibold text-brand-navy disabled:opacity-40"
          >
            Save for later
          </button>
          <button data-observe="PublishStep" data-observe-target="PublishStep.discard.7"
            type="button"
            onClick={onDiscard}
            disabled={submitting}
            className="rounded-[var(--radius-btn)] border border-brand-border bg-white px-3 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-40"
          >
            Discard ad
          </button>
        </div>
      </FixedBottomBar>
    </div>
  );
}

function EditDraftButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled: boolean }) {
  return <button data-observe="PublishStep" data-observe-target="PublishStep.editDraft.8" type="button" disabled={disabled} onClick={onClick}
    className="mt-3 rounded-[var(--radius-btn)] border border-brand-border px-3 py-2 text-sm font-semibold text-brand-blue disabled:opacity-40">{label}</button>;
}

function Row({ label, value, bold, children }: { label: string; value: string; bold?: boolean; children?: React.ReactNode }) {
  return (
    <div className="border-b border-brand-border px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-neutral-600">{label}</span>
        <span className={`text-right text-neutral-900 ${bold ? "font-bold" : ""}`}>{value}</span>
      </div>
      {children}
    </div>
  );
}
