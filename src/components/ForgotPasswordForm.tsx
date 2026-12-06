"use client";

import Link from "next/link";
import { useState, FormEvent } from "react";
import { AuthShell } from "@/components/AuthShell";
import { forgotPasswordSchema } from "@/lib/validation";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const result = forgotPasswordSchema.safeParse({ email });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Enter a valid email address");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error ?? "Something went wrong");
        return;
      }
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your email and we'll send you a link to choose a new one."
    >
      {sent ? (
        <div role="status" data-testid="reset-sent" className="rounded-[var(--radius-card)] bg-brand-tint p-4 text-sm text-foreground">
          <p className="font-semibold">Check your email</p>
          <p className="mt-1">
            If there is an account for {email.trim()}, we&apos;ve sent a link to reset the password. It works once and
            expires in 1 hour.
          </p>
        </div>
      ) : (
        <form data-observe="ForgotPasswordForm" data-observe-target="ForgotPasswordForm.handleSubmit.1" onSubmit={handleSubmit} className="space-y-5" noValidate>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-foreground">Email</span>
            <input data-observe="ForgotPasswordForm" data-observe-target="ForgotPasswordForm.change.2"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-4 py-3.5 text-base outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-tint"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <button data-observe="ForgotPasswordForm" data-observe-target="ForgotPasswordForm.click.3"
            type="submit"
            disabled={submitting}
            className="w-full rounded-[var(--radius-btn)] bg-brand-pink py-4 text-center text-base font-bold text-on-cta disabled:opacity-50"
          >
            {submitting ? "Sending..." : "Send reset link"}
          </button>
        </form>
      )}
      <p className="mt-6 text-sm">
        <Link data-observe="ForgotPasswordForm" data-observe-target="ForgotPasswordForm.navigate.4" href="/login" className="font-semibold text-brand-blue underline underline-offset-2">
          Back to log in
        </Link>
      </p>
    </AuthShell>
  );
}
