import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import { LogoutButton } from "@/components/LogoutButton";
import { ReputationLine } from "@/components/ReputationLine";
import { getBadgeStatus, getReputation } from "@/lib/ratings";
import { BadgePill } from "@/components/BadgePill";
import { badgeNotice } from "@/lib/rating-rules";
import { db } from "@/lib/db";
import { releaseMissedPickups } from "@/lib/auto-release";
import { currentMs } from "@/lib/now";
import { getRules } from "@/lib/rules";
import { UserCircleIcon } from "@heroicons/react/24/solid";
import { AppSettingsButton } from "@/components/PwaProvider";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await getSessionUser();

  if (!user) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
        <UserCircleIcon className="h-20 w-20 text-neutral-300" />
        <h1 className="text-xl font-bold text-neutral-900">You&apos;re not logged in</h1>
        <p className="text-sm text-neutral-500">Log in or sign up to pick up ads.</p>
        <Link data-observe="navigation" data-observe-target="navigation.navigate.6"
          href="/login?next=/account"
          className="mt-4 block w-full max-w-xs rounded-[var(--radius-btn)] bg-brand-navy py-3 text-sm font-bold text-white"
        >
          Log in or sign up
        </Link>
        <AppSettingsButton />
        <Link data-observe="navigation" data-observe-target="navigation.navigate.7" href="/privacy" className="mt-6 text-sm text-brand-blue underline underline-offset-2">
          Privacy
        </Link>
      </div>
    );
  }

  await releaseMissedPickups();
  const reputation = await getReputation(user.id);
  const badge = await getBadgeStatus(user.id);
  const notice = badgeNotice(badge);
  // Bookings the system released because the pick-up time passed (still open to correction).
  const missed = await db.rating.findMany({
    where: {
      ratedUserId: user.id,
      source: "SYSTEM",
      correctedAt: null,
      createdAt: { gte: new Date(currentMs() - getRules().undoWindowMs) },
    },
    include: { ad: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <UserCircleIcon className="h-20 w-20 text-brand-navy" />
      <h1 className="text-xl font-bold text-neutral-900">{user.name}</h1>
      <BadgePill badge={badge.badge} size="lg" />
      {user.email && <p className="text-sm text-neutral-500">{user.email}</p>}
      {notice && (
        <div
          role="status"
          data-testid="badge-notice"
          className={`w-full max-w-sm rounded-[var(--radius-card)] p-3 text-sm ${
            notice.tone === "warning" ? "bg-amber-50 text-amber-900" : "bg-neutral-100 text-neutral-800"
          }`}
        >
          {notice.text}
        </div>
      )}
      {missed.map((m) => (
        <div
          key={m.id}
          role="status"
          className="w-full max-w-sm rounded-[var(--radius-card)] bg-red-50 p-3 text-sm text-red-700"
        >
          Your pick-up of &ldquo;{m.ad.title}&rdquo; was released because the time passed. It counts
          as a no-show unless the poster says you came.
        </div>
      ))}
      <p className="text-sm">
        <span className="font-semibold text-neutral-800">Your pick-up record: </span>
        <ReputationLine reputation={reputation} />
      </p>
      <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/account/password" className="mt-2 text-sm font-semibold text-brand-blue underline underline-offset-2">
        {user.passwordHash ? "Change password" : "Set a password"}
      </Link>
      <LogoutButton />
      <AppSettingsButton />
      <Link data-observe="navigation" data-observe-target="navigation.navigate.9" href="/privacy" className="mt-6 text-sm text-brand-blue underline underline-offset-2">
        Privacy
      </Link>
    </div>
  );
}
