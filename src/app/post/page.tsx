"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StepHeader } from "@/components/wizard/StepHeader";
import { INITIAL_WIZARD_DATA, STEPS, WizardData } from "@/lib/wizard";
import { CategoryStep } from "@/components/wizard/CategoryStep";
import { SubCategoryStep } from "@/components/wizard/SubCategoryStep";
import { TimeSlotsStep } from "@/components/wizard/TimeSlotsStep";
import { AddressStep } from "@/components/wizard/AddressStep";
import { LocationDetailsStep } from "@/components/wizard/LocationDetailsStep";
import { DetailsStep } from "@/components/wizard/DetailsStep";
import { PhotosStep } from "@/components/wizard/PhotosStep";
import { ProhibitedStep } from "@/components/wizard/ProhibitedStep";
import { PriceStep } from "@/components/wizard/PriceStep";
import { PublishStep } from "@/components/wizard/PublishStep";
import { SELECTABLE_CATEGORIES } from "@/lib/types";

const TITLES: Record<(typeof STEPS)[number], string> = {
  category: "What are you posting?",
  subCategory: "What kind of item is it?",
  "time-slots": "Select time slot(s) for pick-up",
  address: "Address",
  "location-details": "Floor and door code",
  details: "Title & description",
  photos: "Add photos",
  prohibited: "",
  price: "Price",
  publish: "Publish ad",
};

// SwapCommunity is for giving things away, so there is one category. With only one choice there
// is nothing to ask: posting starts at "What kind of item is it?" with that category already set.
const ONLY_CATEGORY = SELECTABLE_CATEGORIES.length === 1 ? SELECTABLE_CATEGORIES[0].key : null;
// An ad filled in while logged out is kept here for the trip to log in or sign up.
const DRAFT_KEY = "swapcommunity-post-draft";

const FIRST_STEP_INDEX = ONLY_CATEGORY ? STEPS.indexOf("subCategory") : 0;

export default function PostWizardPage() {
  const router = useRouter();
  const [stepIndex, setStepIndex] = useState(FIRST_STEP_INDEX);
  const [data, setData] = useState<WizardData>({ ...INITIAL_WIZARD_DATA, category: ONLY_CATEGORY });
  const [submitting, setSubmitting] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(false);

  // Back from logging in or signing up: put the ad back as it was, ready to publish.
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(DRAFT_KEY);
      if (!saved) return;
      window.sessionStorage.removeItem(DRAFT_KEY);
      // sessionStorage only exists in the browser, so this can't be read while rendering.
      /* eslint-disable react-hooks/set-state-in-effect */
      setData({ ...INITIAL_WIZARD_DATA, ...JSON.parse(saved) });
      setStepIndex(STEPS.indexOf("publish"));
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {
      // A draft that can't be read is simply dropped.
    }
  }, []);

  const step = STEPS[stepIndex];

  function update(patch: Partial<WizardData>) {
    setData((prev) => ({ ...prev, ...patch }));
  }

  function goNext() {
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  }

  function goBack() {
    if (stepIndex === FIRST_STEP_INDEX) {
      router.push("/");
      return;
    }
    setStepIndex((i) => Math.max(i - 1, FIRST_STEP_INDEX));
  }

  async function publish() {
    setSubmitting(true);
    try {
      const res = await fetch("/api/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.status === 401) {
        // Not logged in: keep the ad, and ask them to log in or create an account.
        window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(data));
        setNeedsAuth(true);
        setSubmitting(false);
        return;
      }
      if (!res.ok) throw new Error("Failed to publish ad");
      const ad = await res.json();
      router.push(`/ads/${ad.id}`);
    } catch (e) {
      console.error(e);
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

      {step === "subCategory" && data.category && (
        <SubCategoryStep
          category={data.category}
          value={data.subCategory}
          onSelect={(subCategory) => {
            update({ subCategory });
            goNext();
          }}
        />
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
          latitude={data.latitude}
          longitude={data.longitude}
          onChange={update}
          onContinue={goNext}
        />
      )}

      {step === "location-details" && (
        <LocationDetailsStep
          floor={data.floor}
          doorCode={data.doorCode}
          fitsInElevator={data.fitsInElevator}
          canHelpCarry={data.canHelpCarry}
          placement={data.placement}
          onChange={update}
          onContinue={goNext}
        />
      )}

      {step === "details" && (
        <DetailsStep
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

      {step === "prohibited" && <ProhibitedStep onContinue={goNext} />}

      {step === "price" && (
        <PriceStep price={data.price} onChange={(price) => update({ price })} onContinue={goNext} />
      )}

      {step === "publish" && (
        <PublishStep data={data} submitting={submitting} onPublish={publish} needsAuth={needsAuth} />
      )}
    </div>
  );
}
