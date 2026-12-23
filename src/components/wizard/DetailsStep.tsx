"use client";

import { useEffect, useRef, useState } from "react";
import { SparklesIcon } from "@heroicons/react/24/solid";
import { Continue } from "@/components/wizard/Continue";
import { SIZES, SizeKey } from "@/lib/types";
import type { WizardData } from "@/lib/wizard";

export function DetailsStep({
  photos,
  title,
  description,
  size,
  onChange,
  onContinue,
}: {
  /** The photos from the first step. A name and description are suggested from them. */
  photos: string[];
  title: string;
  description: string;
  size: SizeKey;
  onChange: (patch: Partial<WizardData>) => void;
  onContinue: () => void;
}) {
  const [status, setStatus] = useState<"idle" | "working" | "done" | "failed">("idle");
  const asked = useRef(false);
  // What is in the boxes right now, so a suggestion that arrives late never overwrites typing.
  const typed = useRef({ title, description });
  useEffect(() => {
    typed.current = { title, description };
  });

  async function suggest() {
    setStatus("working");
    try {
      const res = await fetch("/api/ads/describe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photos }),
      });
      if (!res.ok) throw new Error("no suggestion");
      const suggestion = await res.json();
      if (typeof suggestion.title !== "string" || !suggestion.title.trim()
        || typeof suggestion.description !== "string" || !suggestion.description.trim()) {
        throw new Error("incomplete suggestion");
      }
      const patch: Partial<WizardData> = {};
      if (!typed.current.title.trim()) patch.title = suggestion.title.trim().slice(0, 25);
      if (!typed.current.description.trim()) patch.description = suggestion.description.trim().slice(0, 1000);
      onChange(patch);
      setStatus("done");
    } catch {
      setStatus("failed");
    }
  }

  // Fill either missing field, including a partly completed saved draft.
  // Anything the person has already typed (or coming back to this step) is left alone.
  useEffect(() => {
    if (asked.current || photos.length === 0 || (title.trim() && description.trim())) return;
    asked.current = true;
    void suggest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="px-4 py-6">
      {photos.length > 0 && status !== "idle" && (
        <div aria-live="polite" data-testid="suggestion-status" className="mb-5 flex items-center gap-2 rounded-[var(--radius-btn)] bg-brand-tint px-3 py-2 text-sm text-foreground">
          <SparklesIcon className="h-4 w-4 flex-none text-brand-navy" />
          <span className="flex-1">
            {status === "working" && "Filling in your title and description from your photo..."}
            {status === "done" && "Suggested from your photo. Change anything you like."}
            {status === "failed" && "We couldn't fill in the details from your photo. Try again or write them yourself."}
          </span>
          {status === "failed" && (!title.trim() || !description.trim()) && (
            <button data-observe="DetailsStep" data-observe-target="DetailsStep.click.1" type="button" onClick={() => void suggest()} className="min-h-11 shrink-0 px-2 font-semibold text-brand-navy underline underline-offset-2">
              Try again
            </button>
          )}
        </div>
      )}

      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-sm font-semibold text-neutral-800">Describe the item</span>
        <span className="text-xs text-neutral-400">{title.length}/25</span>
      </div>
      <input data-observe="DetailsStep" data-observe-target="DetailsStep.change.1"
        value={title}
        maxLength={25}
        onChange={(e) => {
          typed.current.title = e.target.value;
          onChange({ title: e.target.value });
        }}
        placeholder="E.g. cardboards, empty bottles, broken chair, etc."
        className="mb-5 w-full rounded-[var(--radius-btn)] border border-brand-border px-4 py-3 outline-none focus:border-brand-blue"
      />

      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-sm font-semibold text-neutral-800">Description</span>
        <span className="text-xs text-neutral-400">{description.length}/1000</span>
      </div>
      <textarea data-observe="DetailsStep" data-observe-target="DetailsStep.change.2"
        value={description}
        maxLength={1000}
        onChange={(e) => {
          typed.current.description = e.target.value;
          onChange({ description: e.target.value });
        }}
        placeholder="Add important information, e.g. measurements, weight, and whether it fits in a regular car or if a van or trailer is needed."
        rows={4}
        className="mb-6 w-full rounded-[var(--radius-btn)] border border-brand-border px-4 py-3 outline-none focus:border-brand-blue"
      />

      <p className="mb-3 text-sm font-semibold text-neutral-800">How big is the collection?</p>
      <div className="mb-6 grid grid-cols-4 gap-2">
        {SIZES.map((s) => (
          <button data-observe="DetailsStep" data-observe-target="DetailsStep.onChange.3"
            key={s.key}
            onClick={() => onChange({ size: s.key })}
            className={`rounded-[var(--radius-btn)] border p-3 text-center text-sm font-semibold ${
              size === s.key ? "border-brand-navy bg-brand-navy text-white" : "border-brand-border text-neutral-500"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <Continue onClick={onContinue} disabled={title.trim().length === 0} />
    </div>
  );
}
