import assert from "node:assert/strict";
import { test } from "node:test";
import { restoreWizardStep, STEPS } from "../src/lib/wizard";

test("pickup times lead straight to price and price leads to publish", () => {
  assert.equal(STEPS[STEPS.indexOf("time-slots") + 1], "price");
  assert.equal(STEPS[STEPS.indexOf("price") + 1], "publish");
});

test("drafts from removed screens and the old price screen resume at price", () => {
  for (const stepIndex of [5, 6, 7]) assert.equal(STEPS[restoreWizardStep({ stepIndex })], "price");
  for (const step of ["location-details", "prohibited", "price"]) assert.equal(STEPS[restoreWizardStep({ step })], "price");
  assert.equal(STEPS[restoreWizardStep({ stepIndex: 8 })], "publish");
  assert.equal(STEPS[restoreWizardStep({ step: "publish", stepIndex: 5 })], "publish");
});

test("earlier draft progress is preserved and invalid progress starts at photos", () => {
  for (const stepIndex of [0, 1, 2, 3, 4]) assert.equal(restoreWizardStep({ stepIndex }), stepIndex);
  for (const stepIndex of [-1, 1.5, 9, Number.NaN, "7", null]) assert.equal(restoreWizardStep({ stepIndex }), 0);
  assert.equal(restoreWizardStep({ step: "missing" }), 0);
});
