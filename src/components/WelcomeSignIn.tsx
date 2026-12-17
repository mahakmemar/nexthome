"use client";

import { useState } from "react";
import { OAuthButtons } from "@/components/OAuthButtons";

export function WelcomeSignIn({ account, onSignedIn, onBack, onOAuth, busy }: {
  account?: { name: string; email: string | null } | null;
  onSignedIn: (account?: { name: string; email: string | null }) => Promise<void>; onBack: () => void; onOAuth: () => void; busy: boolean;
}) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [signedOut, setSignedOut] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setWorking(true); setError("");
    try {
      const response = await fetch(sent ? "/api/auth/email-code/verify" : "/api/auth/email-code", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sent ? { code } : { email }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      if (sent) await onSignedIn({ name: body.email?.split("@")[0] || "Your account", email: body.email ?? null }); else setSent(true);
    } catch (error) { setError(error instanceof Error ? error.message : "Couldn't sign in. Please try again."); }
    finally { setWorking(false); }
  }
  async function signOut() {
    setWorking(true); setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Couldn't sign out. Try again.");
      setSignedOut(true);
    } catch (error) { setError(error instanceof Error ? error.message : "Couldn't sign out."); }
    finally { setWorking(false); }
  }
  return <section aria-labelledby="welcome-signin-heading" className="space-y-4 rounded-2xl border border-brand-border bg-white p-5">
    <h2 id="welcome-signin-heading" className="text-2xl font-bold">Choose how to publish</h2>
    <p className="text-sm text-neutral-600">Your review and pickup times are saved. Continue with your account to publish these ads and manage them in one place.</p>
    {account && !signedOut ? <>
      <p className="text-sm">Signed in as <strong>{account.name}</strong>{account.email && <span className="block break-all text-neutral-600">{account.email}</span>}</p>
      <button data-observe="WelcomeSignIn" data-observe-target="WelcomeSignIn.publish.1" type="button" disabled={busy || working} onClick={() => void onSignedIn()} className="w-full rounded-xl bg-brand-pink px-4 py-3 font-bold text-on-cta disabled:opacity-40">{busy ? "Publishing…" : "Publish with this account"}</button>
      <button data-observe="WelcomeSignIn" data-observe-target="WelcomeSignIn.logout.2" type="button" disabled={busy || working} onClick={() => void signOut()} className="text-sm text-brand-blue underline">Use a different account</button>
    </> : <>
      <OAuthButtons next="/welcome" onContinue={onOAuth} />
      <form data-observe="WelcomeSignIn" data-observe-target="WelcomeSignIn.email.3" onSubmit={submit} className="space-y-3">
        {sent ? <><p role="status" className="text-sm">We sent a sign-in code to {email}. Enter it below to publish your reviewed ads.</p><label className="block text-sm font-semibold">Sign-in code<input data-observe="WelcomeSignIn" data-observe-target="WelcomeSignIn.code.4" className="mt-1 w-full rounded-xl border border-brand-border px-3 py-3" value={code} onChange={event => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label></> : <label className="block text-sm font-semibold">Email<input data-observe="WelcomeSignIn" data-observe-target="WelcomeSignIn.email.3" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} className="mt-1 w-full rounded-xl border border-brand-border px-3 py-3" /></label>}
        <button data-observe="WelcomeSignIn" data-observe-target="WelcomeSignIn.email.3" disabled={busy || working} className="w-full rounded-xl bg-brand-navy px-4 py-3 font-bold text-white disabled:opacity-40">{working || busy ? "Continuing…" : sent ? "Verify and publish" : "Continue with email"}</button>
        {sent && <button data-observe="WelcomeSignIn" data-observe-target="WelcomeSignIn.change.5" type="button" disabled={working || busy} onClick={() => { setSent(false); setCode(""); setError(""); }} className="text-sm text-brand-blue underline">Use another email or request a new code</button>}
      </form>
    </>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button data-observe="WelcomeSignIn" data-observe-target="WelcomeSignIn.back.6" type="button" disabled={busy || working} onClick={onBack} className="text-sm text-brand-blue underline">Back to review</button>
  </section>;
}
