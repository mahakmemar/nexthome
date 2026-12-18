"use client";

import { useEffect, useRef, useState } from "react";
import { XMarkIcon } from "@heroicons/react/24/solid";
import { Continue } from "@/components/wizard/Continue";
import { currentTime } from "@/lib/now";
import {
  BOOKING_WINDOW_DAYS,
  FIRST_START_HOUR,
  LAST_START_HOUR,
  MAX_TIME_SLOTS,
  PICKUP_SLOT_HOURS,
  hoursLabel,
  addDays,
  isSlotInPast,
  localDateString,
  makeDatedSlot,
  parseDatedSlot,
  slotLabel,
  sortSlots,
} from "@/lib/slots";

const HOURS = Array.from(
  { length: Math.floor((LAST_START_HOUR - FIRST_START_HOUR) / PICKUP_SLOT_HOURS) + 1 },
  (_, i) => FIRST_START_HOUR + i * PICKUP_SLOT_HOURS,
);

/**
 * Pick a date, then one or more two-hour windows on it. Slots can be on different days, up
 * to MAX_TIME_SLOTS in total. Every ad needs at least one time.
 */
export function TimeSlotsStep({
  value,
  onChange,
  onContinue,
}: {
  value: string[];
  onChange: (slots: string[]) => void;
  onContinue?: () => void;
}) {
  const [now] = useState(() => currentTime());
  const today = localDateString(now);
  const days = Array.from({ length: BOOKING_WINDOW_DAYS }, (_, i) => addDays(today, i));

  const hasOpenHour = (day: string) =>
    HOURS.some((h) => !isSlotInPast(makeDatedSlot(day, h), now));
  // Open on a saved date so its selected hours are immediately visible.
  const [date, setDate] = useState(() => {
    for (const slot of sortSlots(value)) {
      const day = parseDatedSlot(slot)?.date;
      if (day && days.includes(day) && !isSlotInPast(slot, now)) return day;
    }
    return days.find(hasOpenHour) ?? days[0];
  });
  const dateStrip = useRef<HTMLDivElement>(null);
  const selectedDate = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const strip = dateStrip.current;
    const button = selectedDate.current;
    if (!strip || !button) return;
    // Scroll only the horizontal date strip, preserving the user's page position.
    strip.scrollLeft += button.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - button.clientWidth) / 2;
  }, [date]);

  const chosen = sortSlots(value);
  const atLimit = chosen.length >= MAX_TIME_SLOTS;

  function toggle(slot: string) {
    if (value.includes(slot)) {
      onChange(value.filter((s) => s !== slot));
    } else if (!atLimit) {
      onChange([...chosen, slot]);
    }
  }

  return (
    <div className="px-4 py-6">
      <p className="mb-2 text-center text-sm text-neutral-500">
        Offer up to {MAX_TIME_SLOTS} two-hour pickup windows. The helper picks one.
      </p>
      <p
        aria-live="polite"
        className={`mb-5 text-center text-sm font-medium ${atLimit ? "text-brand-pink-dark" : "text-neutral-700"}`}
      >
        {chosen.length}/{MAX_TIME_SLOTS} selected
      </p>

      {chosen.length > 0 && (
        <div role="group" aria-label="Selected pick-up times" className="mb-5">
          <p className="mb-2 text-sm font-semibold text-neutral-800">Your times</p>
          <p className="mb-2 text-xs text-neutral-600">These times are selected. Tap one to remove it, or choose a date and add more below.</p>
          <ul className="flex flex-wrap gap-2">
            {chosen.map((slot) => (
              <li key={slot}>
                <button data-observe="TimeSlotsStep" data-observe-target="TimeSlotsStep.toggle.3"
                  type="button"
                  onClick={() => toggle(slot)}
                  aria-label={`Remove ${slotLabel(slot, now)}`}
                  className="flex items-center gap-1 rounded-full bg-brand-navy py-1.5 pl-3 pr-2 text-xs font-semibold text-white"
                >
                  {slotLabel(slot, now)}
                  <XMarkIcon aria-hidden="true" className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mb-2 text-center font-medium text-neutral-700">Pick a date</p>
      <div
        ref={dateStrip}
        role="group"
        aria-label="Pick a date"
        className="mb-5 flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none]"
      >
        {days.map((day) => {
          const [y, m, d] = day.split("-").map(Number);
          const dt = new Date(y, m - 1, d, 12);
          const picked = chosen.filter((s) => s.startsWith(day)).length;
          const active = day === date;
          return (
            <button data-observe="TimeSlotsStep" data-observe-target="TimeSlotsStep.setDate.1"
              type="button"
              key={day}
              ref={active ? selectedDate : undefined}
              onClick={() => setDate(day)}
              aria-pressed={active}
              disabled={!hasOpenHour(day)}
              className={`relative flex w-16 flex-none flex-col items-center rounded-[var(--radius-btn)] border py-2 text-xs disabled:opacity-40 ${
                active
                  ? "border-brand-blue bg-brand-blue text-white"
                  : "border-brand-border bg-neutral-100 text-neutral-700"
              }`}
            >
              <span className="font-medium">
                {day === today ? "Today" : dt.toLocaleDateString("en-GB", { weekday: "short" })}
              </span>
              <span className="text-base font-bold">{d}</span>
              <span>{dt.toLocaleDateString("en-GB", { month: "short" })}</span>
              {picked > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-pink px-1 text-[11px] font-bold text-on-cta">
                  {picked}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className="mb-2 text-center font-medium text-neutral-700">Pick the times</p>
      <div className="grid grid-cols-3 gap-2">
        {HOURS.map((hour) => {
          const slot = makeDatedSlot(date, hour);
          const active = value.includes(slot);
          const unavailable = isSlotInPast(slot, now) || (atLimit && !active);
          return (
            <button data-observe="TimeSlotsStep" data-observe-target="TimeSlotsStep.toggle.2"
              type="button"
              key={slot}
              onClick={() => toggle(slot)}
              disabled={unavailable}
              aria-pressed={active}
              className={`rounded-[var(--radius-btn)] border py-3 text-center text-sm font-semibold disabled:opacity-40 ${
                active
                  ? "border-brand-blue bg-brand-blue text-white"
                  : "border-brand-border bg-neutral-100 text-neutral-600"
              }`}
            >
              {hoursLabel(slot)}
            </button>
          );
        })}
      </div>

      {atLimit && (
        <p className="mt-3 text-center text-xs text-neutral-500">
          You&apos;ve reached the limit. Remove a time to pick a different one.
        </p>
      )}

      {onContinue && <Continue onClick={onContinue} disabled={value.length === 0} />}
    </div>
  );
}
