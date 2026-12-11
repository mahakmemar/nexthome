"use client";

import { Continue } from "@/components/wizard/Continue";
import { CURRENCY, isValidPriceAmount, type PriceMode } from "@/lib/money";

export function PriceStep({
  price,
  priceMode,
  onChange,
  onModeChange,
  onContinue,
}: {
  price: number;
  priceMode: PriceMode;
  onChange: (price: number) => void;
  onModeChange: (mode: PriceMode) => void;
  onContinue?: () => void;
}) {
  return (
    <div className="px-4 py-6">
      <fieldset className="mb-6 space-y-3">
        <legend className="mb-3 font-semibold text-neutral-800">Choose how payment works</legend>
        <label className={`flex cursor-pointer items-start gap-3 rounded-[var(--radius-btn)] border p-4 ${priceMode === "charge" ? "border-brand-blue bg-brand-tint" : "border-brand-border"}`}>
          <input data-observe="PriceStep" data-observe-target="PriceStep.mode.2"
            type="radio" name="price-mode" value="charge" aria-label="My price" checked={priceMode === "charge"} onChange={() => onModeChange("charge")}
            className="mt-1 h-4 w-4 accent-brand-blue" />
          <span><span className="block font-semibold">My price</span><span className="text-sm text-neutral-600">The person picking up pays you. Leave it at 0 to give it away for free.</span></span>
        </label>
        <label className={`flex cursor-pointer items-start gap-3 rounded-[var(--radius-btn)] border p-4 ${priceMode === "pay" ? "border-brand-blue bg-brand-tint" : "border-brand-border"}`}>
          <input data-observe="PriceStep" data-observe-target="PriceStep.mode.3"
            type="radio" name="price-mode" value="pay" aria-label="I pay for pick-up" checked={priceMode === "pay"} onChange={() => onModeChange("pay")}
            className="mt-1 h-4 w-4 accent-brand-blue" />
          <span><span className="block font-semibold">I pay for pick-up</span><span className="text-sm text-neutral-600">You pay the person who picks up your item.</span></span>
        </label>
      </fieldset>
      <label htmlFor="price" className="mb-2 block text-center font-semibold text-neutral-800">
        Amount ({CURRENCY})
      </label>
      <div className="relative mb-6">
        <input data-observe="PriceStep" data-observe-target="PriceStep.change.1"
          id="price"
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          value={price}
          onChange={(e) => onChange(Number(e.target.value) || 0)}
          className="w-full rounded-[var(--radius-btn)] border border-brand-border py-4 pl-4 pr-20 text-center text-3xl font-bold outline-none focus:border-brand-blue"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-neutral-500"
        >
          {CURRENCY}
        </span>
      </div>
      {(!isValidPriceAmount(price) || priceMode === "pay" && price <= 0) && (
        <p role="status" className="text-center text-sm text-neutral-600">
          {priceMode === "pay" && price === 0 ? "Enter how much you will pay for pick-up to continue." : "Enter an amount of 0 or more, with up to 2 decimal places."}
        </p>
      )}
      {onContinue && <Continue onClick={onContinue} disabled={!isValidPriceAmount(price) || priceMode === "pay" && price <= 0} />}
    </div>
  );
}
