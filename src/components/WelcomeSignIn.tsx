"use client";

import { useState } from "react";
import { OAuthButtons } from "@/components/OAuthButtons";

export function WelcomeSignIn({ account, onSignedIn, onBack, onOAuth, busy }: {
  account?: { name: string; email: string | null } | null;
  onSignedIn: () => Promise<void>; onBack: () => void; onOAuth: () => void; busy: boolean;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [signedOut, setSignedOut] = useState(false);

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
    </> : <OAuthButtons next="/welcome" onContinue={onOAuth} showEmailDivider={false} facebookOnly />}

    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button data-observe="WelcomeSignIn" data-observe-target="WelcomeSignIn.back.6" type="button" disabled={busy || working} onClick={onBack} className="text-sm text-brand-blue underline">Back to review</button>
  </section>;
}
