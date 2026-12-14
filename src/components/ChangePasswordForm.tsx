"use client";

import { useState, FormEvent } from "react";
import { PasswordField } from "@/components/PasswordField";
import { changePasswordSchema } from "@/lib/validation";

export function ChangePasswordForm({ hasPassword, onSaved }: { hasPassword: boolean; onSaved?: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setDone(false);
    if (hasPassword && !currentPassword) {
      setError("Enter your current password");
      return;
    }
    const result = changePasswordSchema.safeParse({ currentPassword, password, repeatPassword });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Check your details");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error ?? "Something went wrong");
        return;
      }
      setCurrentPassword("");
      setPassword("");
      setRepeatPassword("");
      setDone(true);
      onSaved?.();
    } catch {
      setError("We couldn't save your password. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form data-observe="ChangePasswordForm" data-observe-target="ChangePasswordForm.handleSubmit.1" onSubmit={handleSubmit} className="w-full max-w-sm space-y-5 text-left" noValidate>
      {hasPassword && (
        <PasswordField label="Current password" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" />
      )}
      <PasswordField label="New password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 8 characters" />
      <PasswordField label="Repeat new password" value={repeatPassword} onChange={setRepeatPassword} autoComplete="new-password" />
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {done && (
        <p role="status" data-testid="password-changed" className="rounded-[var(--radius-btn)] bg-brand-tint px-4 py-3 text-sm font-semibold text-foreground">
          Your password has been changed.
        </p>
      )}
      <button data-observe="ChangePasswordForm" data-observe-target="ChangePasswordForm.click.2"
        type="submit"
        disabled={submitting}
        className="w-full rounded-[var(--radius-btn)] bg-brand-pink py-4 text-center text-base font-bold text-on-cta disabled:opacity-50"
      >
        {submitting ? "Saving..." : hasPassword ? "Change password" : "Set password"}
      </button>
    </form>
  );
}
