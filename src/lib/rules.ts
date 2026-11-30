// Business rules that simulate mode can override (booking limit, auto-release timing).
// Server-only: it reads the simulate state file. Outside simulate mode it returns the defaults.

import { isSimulate, readState } from "@/lib/sim/state";

const HOUR = 60 * 60 * 1000;

export const DEFAULT_RULES = {
  /** The most ads one person can have booked at the same time. */
  maxActiveBookings: 5,
  /** The buyer is asked "If you're on the way, notify the seller" this long before a dated slot starts. */
  remindBuyerBeforeSlotMs: 1 * HOUR,
  /** A dated booking whose buyer never said "I'm on the way" is released this long after the slot ends. */
  releaseAfterSlotEndsMs: 0,
  /** A dated booking whose buyer said "I'm on the way", but the poster never rated, is released this long after the slot ends. */
  releaseOnTheWayAfterSlotEndsMs: 1 * HOUR,
  /** Old bookings with no dated time slot are released this long after booking. */
  releaseUndatedAfterMs: 72 * HOUR,
  /** How long a poster can correct an automatic no-show ("they actually came"). */
  undoWindowMs: 48 * HOUR,
};

export type Rules = typeof DEFAULT_RULES;

export function getRules(): Rules {
  if (!isSimulate()) return DEFAULT_RULES;
  return { ...DEFAULT_RULES, ...readState().rules };
}
