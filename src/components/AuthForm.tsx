"use client";

import { pickupAuthHeaders, pickupAuthToken, recordPickupAuthStage } from "@/lib/pickup-funnel-client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, FormEvent } from "react";
import { AuthShell } from "@/components/AuthShell";
import { OAuthButtons } from "@/components/OAuthButtons";
import { PasswordField } from "@/components/PasswordField";
import { authErrorMessage } from "@/lib/auth-errors";
import { pickupSignupContext } from "@/lib/pickup-signup-context";
import { forgotPasswordSchema, loginSchema, signupSchema } from "@/lib/validation";

// New pickup visitors create an account with email, then confirm their selected time.
// Other destinations keep email-code signup or the existing password fallback.
type Step = "email" | "login" | "signup" | "no-password" | "verify-email";

const field =
  "w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-4 py-3.5 text-base outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-tint";
const primary =
  "w-full rounded-[var(--radius-btn)] bg-brand-pink py-4 text-center text-base font-bold text-on-cta disabled:opacity-50";

/** `next` is a same-site path to come back to afterwards (e.g. the ad being posted or booked). */
export function AuthForm({ next, error: urlError, passwordReset = false }: { next?: string; error?: string; passwordReset?: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; repeatPassword?: string; code?: string; form?: string }>({});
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
      if (body.emailCodeAvailable && (!body.exists || !body.hasPassword)) {
        const sent = await requestCode(parsed.data.email);
        if (sent) setStep("verify-email");
        return;
      }
      setStep(!body.exists ? "signup" : body.hasPassword ? "login" : "no-password");
    } catch {
      setErrors({ email: "We couldn't connect to check your email. Check your internet connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  async function requestCode(address: string) {
    const response = await fetch("/api/auth/email-code", {
      method: "POST", headers: { "Content-Type": "application/json", ...await pickupAuthHeaders(next) }, body: JSON.stringify({ email: address }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setErrors({ form: body.error ?? "We couldn't send your sign-in code. Please try again." });
      return false;
    }
    setCode("");
    setErrors({});
    return true;
  }

  async function resendCode() {
    setSubmitting(true);
    try { await requestCode(email); }
    catch { setErrors({ form: "We couldn't send your sign-in code. Check your connection and try again." }); }
    finally { setSubmitting(false); }
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) { setErrors({ code: "Enter the six-digit code from your email." }); return; }
    setErrors({});
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/email-code/verify", {
        method: "POST", headers: { "Content-Type": "application/json", ...await pickupAuthHeaders(next) }, body: JSON.stringify({ code }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setErrors({ code: body.error ?? "We couldn't verify that code. Please try again." });
        return;
      }
      done();
    } catch { setErrors({ form: "We couldn't verify your code. Check your connection and try again." }); }
    finally { setSubmitting(false); }
  }

  async function logIn(e: FormEvent) {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors({ password: parsed.error.issues[0]?.message });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...await pickupAuthHeaders(next) },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (res.status === 401) {
          setErrors({ password: "Incorrect email or password. Check the email above and try again, or choose Forgot password? to reset it." });
        } else {
          setErrors({ form: res.status >= 500 ? "We couldn't log you in because the service is temporarily unavailable. Please try again in a moment." : body.error ?? "We couldn't log you in. Please try again." });
        }
        return;
      }
      done();
    } catch {
      setErrors({ form: "We couldn't connect to log you in. Check your internet connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  async function signUp(e: FormEvent) {
    e.preventDefault();
    const parsed = signupSchema.safeParse({ email, password, repeatPassword });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrors({ password: flat.password?.[0], repeatPassword: flat.repeatPassword?.[0] });
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...await pickupAuthHeaders(next) },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const passwordError = body.fieldErrors?.password?.[0];
        const repeatPasswordError = body.fieldErrors?.repeatPassword?.[0];
        setErrors({
          password: passwordError,
          repeatPassword: repeatPasswordError,
          form: res.status >= 500
            ? "Sign-up couldn't be completed right now. Please try again. If your account was created, choose Change and enter your email to log in."
            : res.status === 409
              ? "An account with this email already exists. Choose Change, then continue with this email to log in."
              : body.fieldErrors?.email?.[0] ?? (passwordError || repeatPasswordError ? undefined : "We couldn't create your account. Check your details and try again."),
        });
        return;
      }
      // Signing up also logs you in, and you go straight back to what you were doing.
      done();
    } catch {
      setErrors({ form: "We couldn't connect to finish signing you up. Check your internet connection and try again. If your email is already registered, choose Change to log in." });
    } finally {
      setSubmitting(false);
    }
  }

  function changeEmail() {
    setStep("email");
    setPassword("");
    setRepeatPassword("");
    setCode("");
    setErrors({});
  }

  const title = step === "email" ? "Log in or sign up" : step === "verify-email" ? "Check your email" : step === "signup" ? "Create your account" : "Welcome back";
  const subtitle =
    step === "email"
      ? "Enter your email to continue."
      : step === "verify-email"
        ? "Enter your sign-in code. No password needed."
      : step === "signup"
        ? "There's no account for this email yet. Choose a password to sign up."
        : step === "login"
          ? "Enter your password to log in."
          : "";

  return (
    <AuthShell title={title} subtitle={subtitle}>
      {passwordReset && (
        <p role="status" data-testid="password-reset-done" className="mb-5 rounded-[var(--radius-btn)] bg-brand-tint px-4 py-3 text-sm font-semibold text-foreground">
          Your password has been changed. Log in with the new one.
        </p>
      )}
      {urlError && (
        <p role="alert" className="mb-5 rounded-[var(--radius-btn)] bg-red-50 px-4 py-3 text-sm text-red-700">
          {authErrorMessage(urlError)}
        </p>
      )}
      {errors.form && <p role="alert" className="mb-5 text-sm text-red-600">{errors.form}</p>}

      {step === "email" ? (
        <>
          <OAuthButtons next={next} pickupJourneyToken={pickupJourneyToken} />
          <form data-observe="AuthForm" data-observe-target="AuthForm.checkEmail.1" onSubmit={checkEmail} className="space-y-5" noValidate>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-foreground">Email</span>
              <input data-observe="AuthForm" data-observe-target="AuthForm.change.2"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                aria-invalid={errors.email ? true : undefined}
                className={field}
              />
              {errors.email && <span role="alert" className="mt-1 block text-sm text-red-600">{errors.email}</span>}
            </label>
            <button data-observe="AuthForm" data-observe-target="AuthForm.click.3" type="submit" disabled={submitting} className={primary}>
              {submitting ? "Checking..." : "Continue"}
            </button>
          </form>
        </>
      ) : (
        <form data-observe="AuthForm" data-observe-target="AuthForm.submit.4" onSubmit={step === "verify-email" ? verifyCode : step === "login" ? logIn : signUp} className="space-y-5" noValidate>
          <div className="flex items-center justify-between rounded-[var(--radius-btn)] bg-brand-tint/60 px-4 py-3 text-sm">
            <span data-testid="auth-email" className="truncate font-semibold text-foreground">
              {email}
            </span>
            <button data-observe="AuthForm" data-observe-target="AuthForm.changeEmail.5" type="button" onClick={changeEmail} className="ml-3 flex-none font-semibold text-brand-blue underline underline-offset-2">
              Change
            </button>
          </div>

          {step === "verify-email" ? (
            <>
              <p className="text-sm text-neutral-700">We sent a six-digit code to your email. It expires in 10 minutes. Verifying it creates your account automatically if you&apos;re new.</p>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-foreground">Verification code</span>
                <input data-observe="AuthForm" data-observe-target="AuthForm.code.9"
                  type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                  value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))}
                  aria-describedby={errors.code ? "email-code-error" : undefined}
                  aria-invalid={errors.code ? true : undefined} className={field} />
              </label>
              {errors.code && <p id="email-code-error" role="alert" className="text-sm text-red-600">{errors.code}</p>}
              <button data-observe="AuthForm" data-observe-target="AuthForm.verifyCode.10" type="submit" disabled={submitting} className={primary}>
                {submitting ? "Verifying..." : "Verify and continue"}
              </button>
              <button data-observe="AuthForm" data-observe-target="AuthForm.resendCode.11" type="button" onClick={() => void resendCode()} disabled={submitting}
                className="w-full py-2 text-sm font-semibold text-brand-blue underline disabled:opacity-50">Send a new code</button>
              <p className="text-xs text-neutral-500">You can request another code after one minute.</p>
            </>
          ) : step === "no-password" ? (
            <div className="space-y-4 text-sm text-neutral-700">
              <p>
                This account has no password. Use your linked Google or Facebook sign-in, or set a password by email.
              </p>
              <Link data-observe="AuthForm" data-observe-target="AuthForm.navigate.6"
                href="/forgot-password"
                className="block w-full rounded-[var(--radius-btn)] bg-brand-pink py-4 text-center text-base font-bold text-on-cta"
              >
                Set a password
              </Link>
            </div>
          ) : (
            <>
              <PasswordField
                label="Password"
                value={password}
                onChange={setPassword}
                autoComplete={step === "login" ? "current-password" : "new-password"}
                placeholder={step === "signup" ? "At least 8 characters" : undefined}
                error={errors.password}
              />
              {step === "signup" && (
                <PasswordField label="Repeat password" value={repeatPassword} onChange={setRepeatPassword} autoComplete="new-password" error={errors.repeatPassword} />
              )}
              {step === "login" && (
                <p className="-mt-2 text-sm">
                  <Link data-observe="AuthForm" data-observe-target="AuthForm.navigate.7" href="/forgot-password" className="font-semibold text-brand-blue underline underline-offset-2">
                    Forgot password?
                  </Link>
                </p>
              )}
              <button data-observe="AuthForm" data-observe-target="AuthForm.click.8" type="submit" disabled={submitting} className={primary}>
                {submitting ? (step === "login" ? "Logging in..." : "Creating account...") : step === "login" ? "Log in" : "Sign up"}
              </button>
            </>
          )}
        </form>
      )}
    </AuthShell>
  );
}
