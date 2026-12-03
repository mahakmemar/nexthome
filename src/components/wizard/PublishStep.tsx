"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { categoryLabel } from "@/lib/types";
import { slotLabel, sortSlots } from "@/lib/slots";
import { formatPrice } from "@/lib/money";
import type { WizardData } from "@/lib/wizard";

export function PublishStep({
  data,
  submitting,
  onPublish,
  needsAuth = false,
}: {
  data: WizardData;
  submitting: boolean;
  onPublish: () => void;
  /** Publishing was refused because nobody is logged in. */
  needsAuth?: boolean;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const authRef = useRef<HTMLDivElement>(null);
  // Make sure the message is on screen, above the fixed publish bar.
  useEffect(() => {
    if (needsAuth) authRef.current?.scrollIntoView({ block: "center" });
  }, [needsAuth]);

  const timeSlotLabel =
    data.timeSlots.length === 0
      ? "Not set"
      : data.timeSlots.length === 1
        ? slotLabel(data.timeSlots[0])
        : `${data.timeSlots.length} options: ${sortSlots(data.timeSlots).map((s) => slotLabel(s)).join(", ")}`;

  return (
    <div className="pb-28">
      <div className="border-b border-brand-border px-4 py-3 text-sm font-semibold text-brand-pink-dark">
        Drop-off
      </div>

      <Row label="Category" value={categoryLabel(data.category ?? "")} />
      <Row label="Sub-type" value={data.subCategory ?? "-"} />
      <Row label="Address" value={data.address} />
      <Row label="Photos" value={`${data.photos.length} photo${data.photos.length === 1 ? "" : "s"}`} />
      <Row label="Placement" value={data.placement} />
      <Row label="Floor" value={data.floor || "-"} />
      <Row label="Fits in the elevator" value={data.fitsInElevator ? "Yes" : "No"} />
      <Row label="Can help carry" value={data.canHelpCarry ? "Yes" : "No"} />
      <Row label="When can the pick-up happen?" value={timeSlotLabel} />

      <div className="border-t border-brand-border" />
      <Row label="Price" value={formatPrice(data.price)} bold />

      <label className="flex items-start gap-3 px-4 py-5 text-sm text-neutral-600">
        <input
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
          <p className="font-semibold">Create an account or log in to publish your ad.</p>
          <p className="mt-1">Your ad is saved. You&apos;ll come back here to publish it.</p>
          <div className="mt-3 flex gap-2">
            <Link
              href="/login?next=/post"
              className="rounded-[var(--radius-btn)] border border-brand-navy px-4 py-2 font-bold text-brand-navy"
            >
              Log in
            </Link>
            <Link
              href="/signup?next=/post"
              className="rounded-[var(--radius-btn)] bg-brand-navy px-4 py-2 font-bold text-white"
            >
              Create an account
            </Link>
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-[56px] mx-auto max-w-[480px] px-4 pb-3 desktop:static desktop:mt-6 desktop:w-full desktop:max-w-none desktop:px-0 desktop:pb-0">
        <button
          onClick={onPublish}
          disabled={!confirmed || submitting}
          className="w-full rounded-[var(--radius-btn)] bg-brand-pink py-4 text-center text-base font-bold text-on-cta shadow-lg disabled:opacity-40"
        >
          {submitting ? "PUBLISHING..." : "PUBLISH AD"}
        </button>
      </div>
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
