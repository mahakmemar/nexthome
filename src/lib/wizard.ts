import { CategoryKey, SizeKey } from "@/lib/types";
import type { PriceMode } from "@/lib/money";

export type WizardData = {
  category: CategoryKey | null;
  subCategory: string | null;
  timeSlots: string[];
  address: string;
  publicArea: string;
  latitude: number | null;
  longitude: number | null;
  placement: string;
  floor: string;
  doorCode: string;
  fitsInElevator: boolean;
  canHelpCarry: boolean;
  title: string;
  description: string;
  size: SizeKey;
  photos: string[]; // URLs of photos the person uploaded
  price: number;
  priceMode: PriceMode;
};

export const INITIAL_WIZARD_DATA: WizardData = {
  category: null,
  subCategory: null,
  timeSlots: [],
  address: "",
  publicArea: "",
  latitude: null,
  longitude: null,
  placement: "",
  floor: "",
  doorCode: "",
  fitsInElevator: false,
  canHelpCarry: false,
  title: "",
  description: "",
  size: "M",
  photos: [],
  price: 0,
  priceMode: "charge",
};

// The order people go through: photo first (so a description can be suggested from it), then
// where it is, then what it is called, then the details of the pick-up.
export const STEPS = [
  "photos",
  "address",
  "details",
  "category",
  "time-slots",
  "price",
  "publish",
] as const;

export type Step = (typeof STEPS)[number];

export const POST_AUTH_DRAFT_KEY = "swapcommunity-post-auth-draft";
export const POST_DRAFT_KEY = "swapcommunity-post-draft";
export const SAVED_POST_DRAFT_KEY = "swapcommunity-saved-post-draft";

/** Resume old numeric drafts without landing on a different step after removal. */
export function restoreWizardStep(draft: { step?: unknown; stepIndex?: unknown }) {
  const legacySteps = ["photos", "address", "details", "category", "time-slots", "location-details", "prohibited", "price", "publish"];
  const saved = typeof draft.step === "string" ? draft.step
    : typeof draft.stepIndex === "number" && Number.isInteger(draft.stepIndex) ? legacySteps[draft.stepIndex] : undefined;
  const step = saved === "location-details" || saved === "prohibited" ? "price" : saved;
  return Math.max(0, STEPS.findIndex(candidate => candidate === step));
}

export type PreviousPickupLocation = Pick<WizardData, "address" | "publicArea" | "latitude" | "longitude">;

/** A typed or saved draft address takes precedence over the seller's last pickup location. */
export function withPreviousPickupLocation(data: WizardData, previous?: PreviousPickupLocation | null): WizardData {
  return previous && !data.address.trim() ? { ...data, ...previous } : data;
}

/** Never clear a different signed-in account's browser draft on a shared device. */
export function removeOwnedPostingDraft(storage: Storage, key: string, accountId: string | null) {
  const saved = storage.getItem(key);
  if (saved) {
    try {
      const draft = JSON.parse(saved);
      if (draft?.ownerId && draft.ownerId !== accountId) return;
    } catch { /* Unreadable drafts can be removed. */ }
  }
  storage.removeItem(key);
}
