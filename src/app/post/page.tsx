"use client";

import { sortSlots, slotLabel } from "@/lib/slots";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StepHeader } from "@/components/wizard/StepHeader";
import { INITIAL_WIZARD_DATA, POST_DRAFT_KEY, SAVED_POST_DRAFT_KEY, STEPS, WizardData, restoreWizardStep } from "@/lib/wizard";
import { CategoryStep } from "@/components/wizard/CategoryStep";
import { TimeSlotsStep } from "@/components/wizard/TimeSlotsStep";
import { AddressStep } from "@/components/wizard/AddressStep";
import { DetailsStep } from "@/components/wizard/DetailsStep";
import { PhotosStep } from "@/components/wizard/PhotosStep";
import { PriceStep } from "@/components/wizard/PriceStep";
import { PublishStep } from "@/components/wizard/PublishStep";
import { SELECTABLE_CATEGORIES } from "@/lib/types";
import { observeWizardStep } from "@/lib/browser-observability";

const TITLES: Record<(typeof STEPS)[number], string> = {
  category: "What are you posting?",
  "time-slots": "Select time slot(s) for pick-up",
  address: "Address",
  details: "Name & description",
  photos: "Add photos",
  price: "My price",
  publish: "Publish ad",
};

// SwapCommunity is for giving things away, so there is one category. With only one choice there
// is nothing to ask: the category is already set.
const ONLY_CATEGORY = SELECTABLE_CATEGORIES.length === 1 ? SELECTABLE_CATEGORIES[0].key : null;
// An ad filled in while logged out is kept here for the trip to log in or sign up.
const DRAFT_KEY = POST_DRAFT_KEY;

const FIRST_STEP_INDEX = 0;
// With only one category there is nothing to ask, so that step is skipped in both directions.
const skipsStep = (i: number) => Boolean(ONLY_CATEGORY) && STEPS[i] === "category";

export default function PostWizardPage() {
  const router = useRouter();
  const [stepIndex, setStepIndex] = useState(FIRST_STEP_INDEX);
  const [data, setData] = useState<WizardData>({ ...INITIAL_WIZARD_DATA, category: ONLY_CATEGORY });
  const [submitting, setSubmitting] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(false);
  // Why the last publish attempt failed, shown above the button.
  const [publishError, setPublishError] = useState<string | null>(null);
  const [savedForLater, setSavedForLater] = useState(false);

  // The ad is kept in this browser tab as it is filled in, so nothing is lost on the way to log
  // in or sign up (or on a reload). Coming back to this page puts it back exactly where it was.
  const [draftChecked, setDraftChecked] = useState(false);
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(DRAFT_KEY) || window.localStorage.getItem(SAVED_POST_DRAFT_KEY);
      if (saved) {
        const draft = JSON.parse(saved) as { data?: Partial<WizardData>; step?: unknown; stepIndex?: unknown };
        // sessionStorage only exists in the browser, so this can't be read while rendering.
        /* eslint-disable react-hooks/set-state-in-effect */
        if (draft.data) setData({ ...INITIAL_WIZARD_DATA, category: ONLY_CATEGORY, ...draft.data });
        const restored = restoreWizardStep(draft);
        setStepIndex(skipsStep(restored) ? restored + 1 : restored);
        /* eslint-enable react-hooks/set-state-in-effect */
      }
    } catch {
      // A draft that can't be read is simply dropped.
    }
    setDraftChecked(true);
  }, []);

  // Only start saving once the old draft has been read, or the empty form would overwrite it.
  useEffect(() => {
    if (!draftChecked) return;
    try {
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ data, step: STEPS[stepIndex] }));
    } catch {
      // Storage full or blocked: the form still works, it just can't be kept.
    }
  }, [data, stepIndex, draftChecked]);

  const step = STEPS[stepIndex];
  useEffect(() => { observeWizardStep(step); }, [step]);

  function update(patch: Partial<WizardData>) {
    setSavedForLater(false);
    setPublishError(null); // an old failure no longer applies once something is changed
    setData((prev) => ({ ...prev, ...patch }));
  }

  function goNext() {
    setPublishError(null);
    setStepIndex((i) => {
      const next = Math.min(i + 1, STEPS.length - 1);
      return skipsStep(next) ? next + 1 : next;
    });
  }

  function goBack() {
    setPublishError(null);
    if (stepIndex === FIRST_STEP_INDEX) {
      router.push("/");
      return;
    }
    setStepIndex((i) => {
      const prev = Math.max(i - 1, FIRST_STEP_INDEX);
      return skipsStep(prev) ? prev - 1 : prev;
    });
  }

  function saveLater() {
    try {
      const draft = JSON.stringify({ data, step: STEPS[stepIndex] });
      window.localStorage.setItem(SAVED_POST_DRAFT_KEY, draft);
      setPublishError(null);
      setSavedForLater(true);
    } catch {
      setPublishError("We couldn't save your draft on this browser. Your ad is still here. Please try again.");
    }
  }

  function discard() {
    try {
      window.localStorage.removeItem(SAVED_POST_DRAFT_KEY);
      window.sessionStorage.removeItem(DRAFT_KEY);
      router.push("/");
    } catch {
      setPublishError("We couldn't clear your draft on this browser. Please try again.");
    }
  }

  async function publish() {
    setSubmitting(true);
    setPublishError(null);
    try {
      const res = await fetch("/api/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.status === 401) {
        // Not logged in: the ad is already kept (see above); ask them to log in or sign up.
        setNeedsAuth(true);
        setSubmitting(false);
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const passed: string[] = Array.isArray(body?.passedSlots) ? body.passedSlots : [];
        if (passed.length > 0) {
          // Some of the chosen times are already over: take them off and say which, so the ad
          // can be published with the rest (or with new times, if none are left).
          const kept = data.timeSlots.filter((s) => !passed.includes(s));
          const removed = sortSlots(passed).map((s) => slotLabel(s)).join(", ");
          setData((prev) => ({ ...prev, timeSlots: kept }));
          if (kept.length === 0) {
            setStepIndex(STEPS.indexOf("time-slots"));
            setPublishError(`These times had already passed and were removed: ${removed}. Pick a new time to continue.`);
          } else {
            setPublishError(`These times had already passed and were removed: ${removed}. Your other times are kept. Press Publish ad again.`);
          }
          setSubmitting(false);
          return;
        }
        setPublishError(
          typeof body?.error === "string"
            ? body.error
            : "Something went wrong on our side. Your ad is saved, please try again.",
        );
        setSubmitting(false);
        return;
      }
      const ad = await res.json();
      // Storage failures must not turn a successful publish into a retry.
      try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* unavailable storage */ }
      try { window.localStorage.removeItem(SAVED_POST_DRAFT_KEY); } catch { /* unavailable storage */ }
      router.push(`/ads/${ad.id}`);
    } catch (e) {
      console.error(e);
      setPublishError("We couldn't reach the server. Check your connection and try again. Your ad is saved.");
      setSubmitting(false);
    }
  }

  return (
    <div className="pb-28 desktop:mx-auto desktop:max-w-2xl desktop:pb-10">
      <StepHeader
        title={TITLES[step]}
        onBack={stepIndex > FIRST_STEP_INDEX ? goBack : undefined}
        onClose={() => router.push("/")}
      />

      {step === "category" && (
        <CategoryStep
          value={data.category}
          onSelect={(category) => {
            update({ category, subCategory: null });
            goNext();
          }}
        />
      )}

      {step === "time-slots" && publishError && (
        <p role="alert" data-testid="publish-error" className="mx-4 mt-4 rounded-[var(--radius-card)] bg-red-50 p-4 text-sm text-red-900">
          {publishError}
        </p>
      )}

      {step === "time-slots" && (
        <TimeSlotsStep
          value={data.timeSlots}
          onChange={(timeSlots) => update({ timeSlots })}
          onContinue={goNext}
        />
      )}

      {step === "address" && (
        <AddressStep
          address={data.address}
          publicArea={data.publicArea}
          latitude={data.latitude}
          longitude={data.longitude}
          onChange={update}
          onContinue={goNext}
        />
      )}

      {step === "details" && (
        <DetailsStep
          photos={data.photos}
          title={data.title}
          description={data.description}
          size={data.size}
          onChange={update}
          onContinue={goNext}
        />
      )}

      {step === "photos" && (
        <PhotosStep
          value={data.photos}
          onChange={(photos) => update({ photos })}
          onContinue={goNext}
        />
      )}

      {step === "price" && (
        <PriceStep price={data.price} priceMode={data.priceMode} onChange={(price) => update({ price })} onModeChange={(priceMode) => update({ priceMode })} onContinue={goNext} />
      )}

      {step === "publish" && (
        <PublishStep data={data} submitting={submitting} onPublish={publish} onSaveLater={saveLater} onDiscard={discard} savedForLater={savedForLater} needsAuth={needsAuth} error={publishError} />
      )}
    </div>
  );
}
