"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";

export function EmailLinkSignIn() {
  const router = useRouter();
  const started = useRef(false);
  const token = useRef("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(true);

  async function verify(confirmed = false) {
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/email-link/verify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.current, confirmed }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setError(result.error ?? "We couldn't verify your sign-in link. Please request a new one."); return; }
      if (result.needsConfirmation) { setEmail(result.email); return; }
      router.replace(result.next ?? "/");
      router.refresh();
    } catch { setError("We couldn't connect to sign you in. Please try again."); }
    finally { setSubmitting(false); }
  }

  useEffect(() => {
    // Keep the token out of URLs observed by the app and avoid double consumption in Strict Mode.
    if (started.current) return;
    started.current = true;
    token.current = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    window.history.replaceState(null, "", window.location.pathname);
    if (!token.current) { setError("This sign-in link is missing or was already opened. Please request a new one."); setSubmitting(false); return; }
    void verify();
    // This effect runs once for this visit; the token is held only in this component's ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <AuthShell title={error ? "Sign-in link unavailable" : email ? "Confirm your sign-in" : "Signing you in"} subtitle="No password needed.">
    {error ? <div className="space-y-4">
      <p role="alert" className="text-sm text-red-700">{error}</p>
      <Link data-observe="EmailLinkSignIn" data-observe-target="EmailLinkSignIn.login.2" href="/login" className="block rounded-[var(--radius-btn)] bg-brand-pink px-4 py-4 text-center font-bold text-on-cta">Request a new link</Link>
    </div> : email ? <div className="space-y-4">
      <p className="text-sm text-neutral-700">This link was opened in a different browser. Continue to sign in as <strong className="break-all">{email}</strong>.</p>
      <button data-observe="EmailLinkSignIn" data-observe-target="EmailLinkSignIn.confirm.1" type="button" disabled={submitting} onClick={() => void verify(true)} className="w-full rounded-[var(--radius-btn)] bg-brand-pink px-4 py-4 font-bold text-on-cta disabled:opacity-50">{submitting ? "Signing in..." : "Continue to SwapCommunity"}</button>
    </div> : <p role="status" className="text-sm text-neutral-700">Verifying your email and returning you to the app...</p>}
  </AuthShell>;
}
