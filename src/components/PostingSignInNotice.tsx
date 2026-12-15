import Link from "next/link";

export function PostingSignInNotice({ next }: { next: string }) {
  return <div role="alert" data-testid="posting-sign-in-notice" className="mb-4 rounded-[var(--radius-card)] border-2 border-amber-400 bg-amber-50 p-5 text-amber-950 shadow-md">
    <h2 className="text-xl font-bold leading-tight">Sign in to post ads or save drafts</h2>
    <p className="mt-2 text-base leading-relaxed">Your unfinished ads stay in this browser. Sign in or create an account to continue.</p>
    <Link data-observe="PostingSignInNotice" data-observe-target="PostingSignInNotice.signIn.1" href={`/login?next=${encodeURIComponent(next)}`}
      className="mt-4 block rounded-[var(--radius-btn)] bg-brand-navy px-4 py-3 text-center text-base font-bold text-white">
      Log in or sign up
    </Link>
  </div>;
}
