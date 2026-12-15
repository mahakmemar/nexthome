"use client";

import { pickupAuthHeaders, pickupAuthToken, recordPickupAuthStage } from "@/lib/pickup-funnel-client";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, FormEvent } from "react";
import { AuthShell } from "@/components/AuthShell";
import { OAuthButtons } from "@/components/OAuthButtons";
import { authErrorMessage } from "@/lib/auth-errors";
import { pickupSignupContext } from "@/lib/pickup-signup-context";
import { isPostingSignupNext } from "@/lib/posting-signup-context";
import { forgotPasswordSchema } from "@/lib/validation";

// New pickup visitors and sellers create an account with email and continue immediately.
// Returning visitors verify an emailed link; passwords are never required here.
type Step = "email" | "verify-email";

const field =
  "w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-4 py-3.5 text-base outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-tint";
const primary =
  "w-full rounded-[var(--radius-btn)] bg-brand-pink py-4 text-center text-base font-bold text-on-cta disabled:opacity-50";

/** `next` is a same-site path to come back to afterwards (e.g. the ad being posted or booked). */
export function AuthForm({ next, error: urlError, passwordReset = false }: { next?: string; error?: string; passwordReset?: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<{ email?: string; form?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  const [pickupJourneyToken, setPickupJourneyToken] = useState<string>();
  const continuedEmail = useRef(false);
  useEffect(() => {
    let active = true;
    let armed = false;
    const timer = setTimeout(() => { armed = true; }, 0);
    continuedEmail.current = false;
    recordPickupAuthStage(next, "sign_in_opened");
    void pickupAuthToken(next, true).then(token => { if (active) setPickupJourneyToken(token); });
    const leave = () => { if (armed && !continuedEmail.current) recordPickupAuthStage(next, "email_left", true); };
    window.addEventListener("pagehide", leave);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("pagehide", leave);
      // Strict Mode discards its first effect before the timer arms it.
      leave();
    };
  }, [next]);

  const done = () => {
    router.push(next ?? "/");
    router.refresh();
  };

  async function checkEmail(e: FormEvent) {
    e.preventDefault();
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setErrors({ email: parsed.error.issues[0]?.message });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/check-email", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...await pickupAuthHeaders(next) },
        body: JSON.stringify(parsed.data),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors({ email: res.status >= 500 ? "We couldn't check your email right now. Please try again in a moment." : body.error ?? "We couldn't check your email. Please try again." });
        return;
      }
      continuedEmail.current = true;
      setEmail(parsed.data.email);
      const pickup = pickupSignupContext(next);
      if (!body.exists && pickup) {
        const created = await fetch("/api/auth/signup-pickup", {
          method: "POST", headers: { "Content-Type": "application/json", ...await pickupAuthHeaders(next) },
          body: JSON.stringify({ email: parsed.data.email, ...pickup }),
        });
        if (!created.ok) {
          const failure = await created.json().catch(() => ({}));
          setErrors({ email: failure.error ?? "We couldn't create your account. Please try again." });
          return;
        }
        done();
        return;
      }
      if (!body.exists && isPostingSignupNext(next)) {
        const created = await fetch("/api/auth/signup-post", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: parsed.data.email, next }),
        });
        if (!created.ok) {
          const failure = await created.json().catch(() => ({}));
          if (created.status === 409 && failure.code === "ACCOUNT_EXISTS") { await requestLink(parsed.data.email); return; }
          setErrors({ email: failure.error ?? "We couldn't create your account. Please try again." });
          return;
        }
        done();
        return;
      }
      await requestLink(parsed.data.email);
    } catch {
      setErrors({ email: "We couldn't connect to check your email. Check your internet connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  async function requestLink(address: string) {
    const response = await fetch("/api/auth/email-link", {
      method: "POST", headers: { "Content-Type": "application/json", ...await pickupAuthHeaders(next) },
      body: JSON.stringify({ email: address, next }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setErrors({ form: body.error ?? "We couldn't send your sign-in link. Please try again." });
      return;
    }
    setErrors({});
    setStep("verify-email");
  }

  async function resendLink() {
    setSubmitting(true);
    try { await requestLink(email); }
    catch { setErrors({ form: "We couldn't send your sign-in link. Check your connection and try again." }); }
    finally { setSubmitting(false); }
  }

  function changeEmail() {
    setStep("email");
    setErrors({});
  }

  return (
    <AuthShell title={step === "email" ? "Log in or sign up" : "Check your email"}
      subtitle={step === "email" ? "Enter your email to continue. No password needed." : "Click the verification link to sign in."}>
      {passwordReset && <p role="status" data-testid="password-reset-done" className="mb-5 rounded-[var(--radius-btn)] bg-brand-tint px-4 py-3 text-sm font-semibold text-foreground">Your password has been changed. You can still sign in with an email link.</p>}
      {urlError && <p role="alert" className="mb-5 rounded-[var(--radius-btn)] bg-red-50 px-4 py-3 text-sm text-red-700">{authErrorMessage(urlError)}</p>}
      {errors.form && <p role="alert" className="mb-5 text-sm text-red-600">{errors.form}</p>}
      {step === "email" ? <>
        <OAuthButtons next={next} pickupJourneyToken={pickupJourneyToken} />
        <form data-observe="AuthForm" data-observe-target="AuthForm.checkEmail.1" onSubmit={checkEmail} className="space-y-5" noValidate>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-foreground">Email</span>
            <input data-observe="AuthForm" data-observe-target="AuthForm.change.2" type="email" autoComplete="email"
              value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"
              aria-invalid={errors.email ? true : undefined} className={field} />
            {errors.email && <span role="alert" className="mt-1 block text-sm text-red-600">{errors.email}</span>}
          </label>
          <button data-observe="AuthForm" data-observe-target="AuthForm.click.3" type="submit" disabled={submitting} className={primary}>{submitting ? "Continuing..." : "Continue"}</button>
        </form>
      </> : <div className="space-y-5">
        <div className="flex items-center justify-between rounded-[var(--radius-btn)] bg-brand-tint/60 px-4 py-3 text-sm">
          <span data-testid="auth-email" className="truncate font-semibold text-foreground">{email}</span>
          <button data-observe="AuthForm" data-observe-target="AuthForm.changeEmail.5" type="button" onClick={changeEmail} className="ml-3 flex-none font-semibold text-brand-blue underline underline-offset-2">Change</button>
        </div>
        <p role="status" className="text-sm text-neutral-700">We sent a verification link to your email. Click it to return to the app and continue. No password needed.</p>
        <p className="text-sm text-neutral-500">The link expires in 15 minutes and works once.</p>
        <button data-observe="AuthForm" data-observe-target="AuthForm.resendLink.12" type="button" onClick={() => void resendLink()} disabled={submitting} className="w-full py-2 text-sm font-semibold text-brand-blue underline disabled:opacity-50">{submitting ? "Sending..." : "Send a new link"}</button>
        <p className="text-xs text-neutral-500">You can request another link after one minute.</p>
      </div>}
    </AuthShell>
  );
}
