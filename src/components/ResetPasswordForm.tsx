"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, FormEvent } from "react";
import { AuthShell } from "@/components/AuthShell";
import { PasswordField } from "@/components/PasswordField";
import { resetPasswordSchema } from "@/lib/validation";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [linkInvalid, setLinkInvalid] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const result = resetPasswordSchema.safeParse({ token, password, repeatPassword });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Check your details");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result.data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (body.code === "LINK_INVALID") setLinkInvalid(true);
        else setError(body.error ?? "Something went wrong");
        return;
      }
      router.push("/login?reset=1");
    } finally {
      setSubmitting(false);
    }
  }

  if (!token || linkInvalid) {
    return (
      <AuthShell title="This link doesn't work" subtitle="It has expired, or it was already used.">
        <Link data-observe="ResetPasswordForm" data-observe-target="ResetPasswordForm.navigate.1"
          href="/forgot-password"
          className="block w-full rounded-[var(--radius-btn)] bg-brand-pink py-4 text-center text-base font-bold text-on-cta"
        >
          Get a new link
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle="Use at least 8 characters.">
      <form data-observe="ResetPasswordForm" data-observe-target="ResetPasswordForm.handleSubmit.2" onSubmit={handleSubmit} className="space-y-5" noValidate>
        <PasswordField label="New password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="At least 8 characters" />
        <PasswordField label="Repeat new password" value={repeatPassword} onChange={setRepeatPassword} autoComplete="new-password" />
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <button data-observe="ResetPasswordForm" data-observe-target="ResetPasswordForm.click.3"
          type="submit"
          disabled={submitting}
          className="w-full rounded-[var(--radius-btn)] bg-brand-pink py-4 text-center text-base font-bold text-on-cta disabled:opacity-50"
        >
          {submitting ? "Saving..." : "Save new password"}
        </button>
      </form>
    </AuthShell>
  );
}
