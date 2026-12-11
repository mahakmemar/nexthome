"use client";

import { AddressAutocomplete, type AddressValue } from "@/components/AddressAutocomplete";
import { Continue } from "@/components/wizard/Continue";

export function AddressStep({
  address,
  publicArea = "",
  latitude,
  longitude,
  onChange,
  onContinue,
}: AddressValue & {
  onChange: (next: AddressValue) => void;
  onContinue: () => void;
}) {
  return (
    <div className="px-4 py-6">
      <p className="mb-3 font-semibold text-neutral-800">Enter pick-up address:</p>
      <AddressAutocomplete
        address={address}
        latitude={latitude}
        longitude={longitude}
        onChange={onChange}
      />
      <label htmlFor="public-area" className="mb-2 mt-5 block text-sm font-semibold">Public area (neighborhood or city)</label>
      <input data-observe="AddressAutocomplete" data-observe-target="AddressAutocomplete.publicArea.4"
        id="public-area" value={publicArea} maxLength={120} onChange={event => onChange({ address, latitude, longitude, publicArea: event.target.value })}
        placeholder="e.g. Kitsilano, Vancouver" className="w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-4 py-3" />
      <p className="mt-2 text-sm text-neutral-600">This area is public. Leave out street numbers and unit details. Your exact address and access instructions are shared only with the buyer who books.</p>
      <Continue onClick={onContinue} disabled={address.trim().length < 3} />
    </div>
  );
}
