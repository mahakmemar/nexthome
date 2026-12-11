"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { FixedBottomBar } from "@/components/FixedBottomBar";
import { categoryLabel } from "@/lib/types";
import { slotLabel, sortSlots } from "@/lib/slots";
import { formatPrice } from "@/lib/money";
import type { WizardData } from "@/lib/wizard";

export function PublishStep({
  data,
  submitting,
  onPublish,
  needsAuth = false,
  error = null,
}: {
  data: WizardData;
  submitting: boolean;
  onPublish: () => void;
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

  return (
    <div className="pb-28">
      {data.photos[0] && (
        <div className="relative h-64 w-full overflow-hidden bg-brand-tint">
          <Image src={data.photos[0]} alt={data.title || "Ad preview"} fill sizes="(min-width: 768px) 672px, 100vw" className="object-cover" />
        </div>
      )}
      <div className="border-b border-brand-border px-4 py-3 text-sm font-semibold text-brand-pink-dark">
        Drop-off
      </div>

      <Row label="Category" value={categoryLabel(data.category ?? "")} />
      <Row label="Public area" value={data.publicArea || "Approximate map area only"} />
      <Row label="Private pick-up address" value={data.address} />
      <p className="px-4 py-3 text-sm text-neutral-600">The exact address, floor and access details are visible only to you and the currently booked buyer.</p>
      <Row label="Photos" value={`${data.photos.length} photo${data.photos.length === 1 ? "" : "s"}`} />
      <Row label="Placement" value={data.placement} />
      <Row label="Floor" value={data.floor || "-"} />
      <Row label="Fits in the elevator" value={data.fitsInElevator ? "Yes" : "No"} />
      <Row label="Can help carry" value={data.canHelpCarry ? "Yes" : "No"} />
      <Row label="When can the pick-up happen?" value={timeSlotLabel} />

      <div className="border-t border-brand-border" />
      <Row label={data.priceMode === "pay" ? "I pay for pick-up" : "My price"} value={formatPrice(data.price)} bold />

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

      {needsAuth && (
        <div ref={authRef} role="alert" className="mx-4 mb-4 rounded-[var(--radius-card)] bg-amber-50 p-4 text-sm text-amber-900 desktop:mx-0">
          <p className="font-semibold">Log in or sign up to publish your ad.</p>
          <p className="mt-1">Your ad is saved. You&apos;ll come back here to publish it.</p>
          <Link data-observe="PublishStep" data-observe-target="PublishStep.navigate.4"
            href="/login?next=/post"
            className="mt-3 inline-block rounded-[var(--radius-btn)] bg-brand-navy px-4 py-2 font-bold text-white"
          >
            Log in or sign up
          </Link>
        </div>
      )}

      {error && (
        <div ref={authRef} role="alert" data-testid="publish-error" className="mx-4 mb-4 rounded-[var(--radius-card)] bg-red-50 p-4 text-sm text-red-900 desktop:mx-0">
          <p className="font-semibold">Your ad wasn&apos;t published.</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      <FixedBottomBar>
        <button data-observe="PublishStep" data-observe-target="PublishStep.onPublish.5"
          onClick={onPublish}
          disabled={!confirmed || submitting}
          className="w-full rounded-[var(--radius-btn)] bg-brand-pink py-4 text-center text-base font-bold text-on-cta shadow-lg disabled:opacity-40"
        >
          {submitting ? "PUBLISHING..." : "PUBLISH AD"}
        </button>
      </FixedBottomBar>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between border-b border-brand-border px-4 py-4">
      <span className="text-neutral-600">{label}</span>
      <span className={`text-right text-neutral-900 ${bold ? "font-bold" : ""}`}>{value}</span>
    </div>
  );
}
