"use client";

import { useState } from "react";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";

export function PostPickupPasswordPrompt() {
  const [dismissed, setDismissed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  if (dismissed) return null;
  return <section aria-labelledby="pickup-password-title" className="mt-4 rounded-[var(--radius-card)] border border-brand-border bg-white p-4">
    <h2 id="pickup-password-title" className="font-bold text-neutral-900">{saved ? "Password saved" : "Set a password for next time?"}</h2>
    {saved ? <p role="status" className="mt-2 text-sm text-brand-green">Your password is saved. Your pickup stays confirmed.</p> : <>
      <p className="mt-2 text-sm text-neutral-600">Your pickup is confirmed. Add a password to sign in again on another device, or do this later in Account.</p>
      {editing ? <div className="mt-4"><ChangePasswordForm hasPassword={false} onSaved={() => setSaved(true)} /></div> : <button type="button" data-observe="PostPickupPasswordPrompt" data-observe-target="PostPickupPasswordPrompt.set.1" onClick={() => setEditing(true)} className="mt-4 rounded-[var(--radius-btn)] bg-brand-pink px-4 py-3 text-sm font-bold text-on-cta">Set a password</button>}
      <button type="button" data-observe="PostPickupPasswordPrompt" data-observe-target="PostPickupPasswordPrompt.dismiss.2" onClick={() => setDismissed(true)} className="ml-3 mt-3 rounded-[var(--radius-btn)] px-3 py-3 text-sm font-semibold text-brand-blue underline">Not now</button>
    </>}
  </section>;
}
