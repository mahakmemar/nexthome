"use client";

import { useId } from "react";

/** A labelled password box, styled like the other sign-in fields. */
export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  error?: string | null;
}) {
  const errorId = useId();
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-foreground">{label}</span>
      <input data-observe="PasswordField" data-observe-target="PasswordField.change.1"
        type="password"
        autoComplete={autoComplete}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-4 py-3.5 text-base outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-tint"
      />
      {error && <span id={errorId} role="alert" data-observe="PasswordField" className="mt-1 block text-sm text-red-600">{error}</span>}
    </label>
  );
}
