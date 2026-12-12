import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import { LogoutButton } from "@/components/LogoutButton";
import { ReputationLine } from "@/components/ReputationLine";
import { getBadgeStatus, getReputation } from "@/lib/ratings";
import { BadgeAvatar } from "@/components/BadgePill";
import { badgeLabel, badgeNotice } from "@/lib/rating-rules";
import { db } from "@/lib/db";
import { releaseMissedPickups } from "@/lib/auto-release";
import { currentMs } from "@/lib/now";
import { getRules } from "@/lib/rules";
import { UserCircleIcon } from "@heroicons/react/24/solid";
import { DismissibleNotice } from "@/components/DismissibleNotice";
import { AppSettingsButton } from "@/components/PwaProvider";
import { SellerPickupCalendar } from "@/components/SellerPickupCalendar";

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
      noticeDismissedAt: null,
      createdAt: { gte: new Date(currentMs() - getRules().undoWindowMs) },
    },
    include: { ad: true },
    orderBy: { createdAt: "desc" },
  });
  const sellerAds = await db.ad.findMany({
    where: { posterId: user.id, OR: [{ status: "CLAIMED" }, { status: "ACTIVE", isPaused: false }] },
    select: { id: true, title: true, status: true, isPaused: true, timeSlots: true, claimedSlot: true, onTheWayAt: true, claimedBy: { select: { name: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });

  const stats = [
    { label: "pick-ups", value: String(reputation.total) },
    { label: "on time", value: reputation.total > 0 ? `${Math.round((reputation.onTime / reputation.total) * 100)}%` : "-" },
    { label: "rating", value: reputation.averageStars !== null ? `${reputation.averageStars.toFixed(1)}★` : "-" },
    { label: reputation.noShows === 1 ? "no-show" : "no-shows", value: String(reputation.noShows), bad: reputation.noShows > 0 },
  ];
  const rowClass = "flex items-center justify-between border-t border-brand-border px-4 py-4 text-left text-sm font-semibold text-neutral-800 first:border-t-0";

  return (
    <div className="pb-28 desktop:mx-auto desktop:max-w-xl desktop:py-8 desktop:pb-8">
      <div className="bg-brand-navy px-5 pb-16 pt-8 text-center text-white desktop:rounded-t-[var(--radius-card)]">
        <BadgeAvatar badge={badge.badge} />
        <h1 className="mt-3 font-display text-2xl font-bold">{user.name}</h1>
        {user.email && <p className="mt-0.5 text-sm text-white/85">{user.email}</p>}
        <p className="mt-2 font-display text-base font-bold">{badgeLabel(badge.badge)}</p>
      </div>

      <div className="-mt-10 flex flex-col gap-3 px-4 desktop:px-0">
        <div className="rounded-[var(--radius-card)] border border-brand-border bg-white p-4 shadow-sm">
          <dl className="grid grid-cols-4 gap-1 text-center">
            {stats.map((st) => (
              <div key={st.label}>
                <dd className={`font-display text-2xl font-extrabold ${st.bad ? "text-red-700" : "text-brand-navy"}`}>{st.value}</dd>
                <dt className="text-xs text-neutral-600">{st.label}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-3 border-t border-brand-border pt-3 text-center text-sm">
            <span className="font-semibold text-neutral-800">Your pick-up record: </span>
            <ReputationLine reputation={reputation} />
          </p>
        </div>

        {notice && (
          <div
            role="status"
            data-testid="badge-notice"
            className={`rounded-[var(--radius-card)] p-3 text-sm ${
              notice.tone === "warning" ? "bg-amber-50 text-amber-900" : "bg-neutral-100 text-neutral-800"
            }`}
          >
            {notice.text}
          </div>
        )}
        {missed.map((m) => (
          <DismissibleNotice key={m.id} ratingId={m.id}>
            Your pick-up of &ldquo;{m.ad.title}&rdquo; was released because the time passed. It counts
            as a no-show unless the poster says you came.
          </DismissibleNotice>
        ))}

        <SellerPickupCalendar ads={sellerAds} />

        <div className="overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white">
          {user.isAdmin && <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/admin" className={rowClass}>
            <span>Admin dashboard</span><span aria-hidden="true" className="text-neutral-500">›</span>
          </Link>}
          <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/account/password" className={rowClass}>
            <span>{user.passwordHash ? "Change password" : "Set a password"}</span>
            <span aria-hidden="true" className="text-neutral-500">›</span>
          </Link>
          <AppSettingsButton rowClassName={rowClass} />
        </div>
        <LogoutButton />
        <Link
          data-observe="navigation"
          data-observe-target="navigation.navigate.9"
          href="/privacy"
          className="mt-2 text-center text-xs text-brand-blue underline underline-offset-2"
        >
          Privacy
        </Link>
      </div>
    </div>
  );
}
