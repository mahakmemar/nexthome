"use client";

import { sortSlots, slotLabel } from "@/lib/slots";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PostModeSwitcher } from "@/components/PostModeSwitcher";
import { DiscardAdContext } from "@/components/wizard/Continue";
import { StepHeader } from "@/components/wizard/StepHeader";
import { INITIAL_WIZARD_DATA, POST_AUTH_DRAFT_KEY, POST_DRAFT_KEY, SAVED_POST_DRAFT_KEY, STEPS, WizardData, restoreWizardStep, type PreviousPickupLocation, withPreviousPickupLocation, removeOwnedPostingDraft } from "@/lib/wizard";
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

export function PostWizard({ initialData, draftId, signedIn, accountId = null, previousLocation }: { initialData?: WizardData; draftId?: string; signedIn: boolean; accountId?: string | null; previousLocation?: PreviousPickupLocation | null }) {
  const draftKey = draftId ? `${DRAFT_KEY}:${draftId}` : DRAFT_KEY;
  const router = useRouter();
  const generation = useRef(0);
  const [creationVersion, setCreationVersion] = useState(0);
  const [discarding, setDiscarding] = useState(false);
  const [discardError, setDiscardError] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(initialData ? STEPS.indexOf("publish") : FIRST_STEP_INDEX);
  const [data, setData] = useState<WizardData>(initialData ?? withPreviousPickupLocation({ ...INITIAL_WIZARD_DATA, category: ONLY_CATEGORY }, previousLocation));
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(!signedIn);
  // Why the last publish attempt failed, shown above the button.
  const [publishError, setPublishError] = useState<string | null>(null);
  const [savedForLater, setSavedForLater] = useState(false);

  // The ad is kept in this browser tab as it is filled in, so nothing is lost on the way to log
  // in or sign up (or on a reload). Single-item posts resume their saved step; account drafts
  // always open at the final review while keeping unfinished edits.
  const [draftChecked, setDraftChecked] = useState(false);
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(draftKey) || (!draftId ? window.localStorage.getItem(POST_AUTH_DRAFT_KEY) || window.localStorage.getItem(SAVED_POST_DRAFT_KEY) : null);
      if (saved) {
        const draft = JSON.parse(saved) as { data?: Partial<WizardData>; step?: unknown; stepIndex?: unknown; ownerId?: string | null };
        if (!draft.ownerId || draft.ownerId === accountId) {
          // sessionStorage only exists in the browser, so this can't be read while rendering.
          /* eslint-disable react-hooks/set-state-in-effect */
          if (draft.data) {
            const restoredData = { ...INITIAL_WIZARD_DATA, category: ONLY_CATEGORY, ...draft.data };
            setData(draftId ? restoredData : withPreviousPickupLocation(restoredData, previousLocation));
          }
          const restored = draftId ? STEPS.indexOf("publish") : restoreWizardStep(draft);
          setStepIndex(skipsStep(restored) ? restored + 1 : restored);
          /* eslint-enable react-hooks/set-state-in-effect */
        }
      }
    } catch {
      // A draft that can't be read is simply dropped.
    }
    setDraftChecked(true);
  }, [draftId, draftKey, accountId, previousLocation]);

  // Only start saving once the old draft has been read, or the empty form would overwrite it.
  useEffect(() => {
    if (!draftChecked) return;
    try {
      const draft = JSON.stringify({ data, step: STEPS[stepIndex], ownerId: accountId });
      window.sessionStorage.setItem(draftKey, draft);
      if (!draftId) {
        if (needsAuth) window.localStorage.setItem(POST_AUTH_DRAFT_KEY, draft);
        else window.localStorage.removeItem(POST_AUTH_DRAFT_KEY);
      }
    } catch {
      // Storage full or blocked: the form still works, it just can't be kept.
    }
  }, [data, stepIndex, draftChecked, draftKey, draftId, needsAuth, accountId]);

  const step = STEPS[stepIndex];
  useEffect(() => { observeWizardStep(step); }, [step]);

  function update(patch: Partial<WizardData>) {
    if (creationVersion !== generation.current) return;
    setDiscardError(null);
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

  async function saveLater() {
    if (needsAuth) return;
    if (draftId) {
      try {
        const res = await fetch(`/api/ad-drafts/${draftId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
        if (!res.ok) throw new Error("Save failed");
        setSavedForLater(true);
        setPublishError(null);
      } catch { setPublishError("We couldn't save your changes. Please try again."); }
      return;
    }
    try {
      const draft = JSON.stringify({ data, step: STEPS[stepIndex], ownerId: accountId });
      window.localStorage.setItem(SAVED_POST_DRAFT_KEY, draft);
      setPublishError(null);
      setSavedForLater(true);
    } catch {
      setPublishError("We couldn't save your draft on this browser. Your ad is still here. Please try again.");
    }
  }

  async function discardAndRestart() {
    if (discarding || uploadingPhotos || submitting) return;
    setDiscarding(true);
    setDiscardError(null);
    try {
      for (const key of new Set([draftKey, DRAFT_KEY])) removeOwnedPostingDraft(window.sessionStorage, key, accountId);
      removeOwnedPostingDraft(window.localStorage, SAVED_POST_DRAFT_KEY, accountId);
      removeOwnedPostingDraft(window.localStorage, POST_AUTH_DRAFT_KEY, accountId);
      if (draftId) {
        const res = await fetch(`/api/ad-drafts/${draftId}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Discard failed");
      }
      generation.current += 1;
      setData(withPreviousPickupLocation({ ...INITIAL_WIZARD_DATA, category: ONLY_CATEGORY }, previousLocation));
      setStepIndex(FIRST_STEP_INDEX);
      setCreationVersion(generation.current);
      setSavedForLater(false);
      setPublishError(null);
      if (draftId) { setDraftChecked(false); router.replace("/post"); router.refresh(); }
      window.scrollTo({ top: 0 });
    } catch {
      setDiscardError("We couldn't discard this ad. Please try again.");
      setData(previous => ({ ...previous }));
    } finally { setDiscarding(false); }
  }

  async function discard() {
    if (draftId) {
      try {
        const res = await fetch(`/api/ad-drafts/${draftId}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Discard failed");
        try { window.sessionStorage.removeItem(draftKey); } catch { /* unavailable storage */ }
        router.push("/my-ads");
        router.refresh();
      } catch { setPublishError("We couldn't discard this ad. Please try again."); }
      return;
    }
    try {
      window.localStorage.removeItem(SAVED_POST_DRAFT_KEY);
      window.localStorage.removeItem(POST_AUTH_DRAFT_KEY);
      window.sessionStorage.removeItem(draftKey);
      router.push("/");
    } catch {
      setPublishError("We couldn't clear your draft on this browser. Please try again.");
    }
  }

  async function publish() {
    if (needsAuth) return;
    setSubmitting(true);
    setPublishError(null);
    try {
      const res = await fetch("/api/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, ...(draftId ? { draftId } : {}) }),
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
      try { window.sessionStorage.removeItem(draftKey); } catch { /* unavailable storage */ }
      try { if (!draftId) { window.localStorage.removeItem(SAVED_POST_DRAFT_KEY); window.localStorage.removeItem(POST_AUTH_DRAFT_KEY); } } catch { /* unavailable storage */ }
      router.push(`/ads/${ad.id}`);
    } catch (e) {
      console.error(e);
      setPublishError("We couldn't reach the server. Check your connection and try again. Your ad is saved.");
      setSubmitting(false);
    }
  }

  return (
    <DiscardAdContext.Provider value={{ onDiscard: () => void discardAndRestart(), disabled: discarding || uploadingPhotos || submitting, error: discardError }}>
    <div key={creationVersion} className="pb-36 desktop:mx-auto desktop:max-w-2xl desktop:pb-10">
      {draftId && <p role="status" className="mx-4 mt-4 rounded-[var(--radius-btn)] bg-brand-tint p-3 text-sm">Unpublished draft. Review the suggested details, size, pickup times and price before publishing.</p>}
      <StepHeader
        title={TITLES[step]}
        onBack={stepIndex > FIRST_STEP_INDEX ? goBack : undefined}
        onClose={() => router.push(draftId ? "/my-ads" : "/")}
      />

      {!draftId && step === "photos" && <PostModeSwitcher mode="single" disabled={uploadingPhotos} />}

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
        <>
        {previousLocation && data.address === previousLocation.address && <p className="mx-4 mt-4 text-sm text-neutral-600">Your previous pickup address is filled in. You can change it below.</p>}
        <AddressStep
          address={data.address}
          publicArea={data.publicArea}
          latitude={data.latitude}
          longitude={data.longitude}
          onChange={update}
          onContinue={goNext}
        />
        </>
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
          onBusyChange={setUploadingPhotos}
          onChange={(photos) => update({ photos })}
          onContinue={goNext}
        />
      )}

      {step === "price" && (
        <PriceStep price={data.price} priceMode={data.priceMode} onChange={(price) => update({ price })} onModeChange={(priceMode) => update({ priceMode })} onContinue={goNext} />
      )}

      {step === "publish" && (
        <PublishStep
          onEdit={draftId ? (step) => { setPublishError(null); setSavedForLater(false); setStepIndex(STEPS.indexOf(step)); window.scrollTo({ top: 0 }); } : undefined}
          loginNext={draftId ? `/post/drafts/${draftId}` : "/post"} data={data} submitting={submitting} onPublish={publish} onSaveLater={saveLater} onDiscard={discard} savedForLater={savedForLater} needsAuth={needsAuth} error={publishError} />
      )}
    </div>
    </DiscardAdContext.Provider>
  );
}
