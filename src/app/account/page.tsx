import Link from "next/link";
import { AccountMessages } from "@/components/AccountMessages";
import Image from "next/image";
import { getSessionUser } from "@/lib/session";
import { LogoutButton } from "@/components/LogoutButton";
import { ReputationLine } from "@/components/ReputationLine";
import { getBadgeStatus, getReputation } from "@/lib/ratings";
import { BadgePill } from "@/components/BadgePill";
import { badgeNotice } from "@/lib/rating-rules";
import { db } from "@/lib/db";
import { releaseMissedPickups } from "@/lib/auto-release";
import { currentMs, currentTime } from "@/lib/now";
import { getRules } from "@/lib/rules";
import { UserCircleIcon } from "@heroicons/react/24/solid";
import { ArrowRightIcon, BellIcon, CalendarDaysIcon, Cog6ToothIcon, Squares2X2Icon } from "@heroicons/react/24/outline";
import { APP_TIME_ZONE, isSlotInPast, parseDatedSlot, parseSlots, slotLabel } from "@/lib/slots";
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
    select: { id: true, title: true, photos: true, status: true, isPaused: true, timeSlots: true, claimedSlot: true, onTheWayAt: true, claimedBy: { select: { name: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });

  const [buyerAds, postedCount, draftCount] = await Promise.all([
    db.ad.findMany({
      where: { claimedById: user.id, status: "CLAIMED", posterId: { not: user.id } },
      select: { id: true, title: true, photos: true, claimedSlot: true, onTheWayAt: true, poster: { select: { name: true } } },
    }),
    db.ad.count({ where: { posterId: user.id, status: { not: "COMPLETED" } } }),
    db.adDraft.count({ where: { ownerId: user.id, publishedAdId: null } }),
  ]);
  const now = currentTime();
  const upcoming = [
    ...sellerAds.filter(ad => ad.status === "CLAIMED").map(ad => ({ ...ad, collecting: false, neighbour: ad.claimedBy?.name ?? "A neighbour" })),
    ...buyerAds.map(ad => ({ ...ad, collecting: true, neighbour: ad.poster.name })),
  ].filter(ad => ad.claimedSlot && parseDatedSlot(ad.claimedSlot) && !isSlotInPast(ad.claimedSlot, now))
    .sort((a, b) => a.claimedSlot!.localeCompare(b.claimedSlot!) || a.id.localeCompare(b.id));
  const nextPickup = upcoming[0];
  const cover = nextPickup ? parseSlots(nextPickup.photos)[0] : null;
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  const memberSince = user.createdAt.toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: APP_TIME_ZONE });

  const stats = [
    { label: "pick-ups", value: String(reputation.total) },
    { label: "on time", value: reputation.total > 0 ? `${Math.round((reputation.onTime / reputation.total) * 100)}%` : "-" },
    { label: "rating", value: reputation.averageStars !== null ? `${reputation.averageStars.toFixed(1)}★` : "-" },
    { label: reputation.noShows === 1 ? "no-show" : "no-shows", value: String(reputation.noShows), bad: reputation.noShows > 0 },
  ];
  const rowClass = "flex items-center justify-between border-t border-brand-border px-4 py-4 text-left text-sm font-semibold text-neutral-800 first:border-t-0";

  return (
    <div className="mx-auto max-w-xl bg-background px-4 pb-28 pt-4 desktop:my-6 desktop:rounded-[1.5rem] desktop:py-6">
      <div className="mb-4 flex items-center justify-between">
        <p className="font-display text-2xl font-bold text-brand-navy">Account</p>
        <AppSettingsButton ariaLabel="Open account settings" className="flex h-11 w-11 items-center justify-center rounded-xl border border-brand-border bg-white text-brand-navy">
          <Cog6ToothIcon aria-hidden="true" className="h-5 w-5" />
        </AppSettingsButton>
      </div>
      <div className="flex flex-col gap-4">
        <section aria-label="Your profile" className="rounded-[1.2rem] bg-brand-navy p-5 text-white">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-white/20 bg-brand-tint font-display text-xl font-bold text-brand-navy">{initials}</span>
            <div className="min-w-0">
              <h1 className="break-words font-display text-2xl font-bold">{user.name}</h1>
              {user.email && <p className="mt-1 break-all text-xs text-white/85">{user.email}</p>}
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-white p-0.5"><BadgePill badge={badge.badge} /></span>
            <p className="text-xs text-white/85">Neighbour since {memberSince}</p>
          </div>
        </section>

        <div className="rounded-[var(--radius-card)] border border-brand-border bg-white p-4">
          <dl className="grid grid-cols-4 divide-x divide-brand-border text-center">
            {stats.map((st) => (
              <div key={st.label}>
                <dd className={`font-display text-2xl font-extrabold ${st.bad ? "text-red-700" : "text-brand-navy"}`}>{st.value}</dd>
                <dt className="text-xs text-neutral-600">{st.label}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-3 border-t border-brand-border pt-3 text-center text-xs leading-relaxed">
            <span className="font-semibold text-neutral-800">Your pick-up record: </span>
            <ReputationLine reputation={reputation} />
          </p>
        </div>

        {notice && (
          <div role="status" data-testid="badge-notice" className={`rounded-[var(--radius-card)] p-3 text-sm ${notice.tone === "warning" ? "bg-amber-50 text-amber-900" : "bg-neutral-100 text-neutral-800"}`}>
            {notice.text}
          </div>
        )}
        {missed.map((m) => (
          <DismissibleNotice key={m.id} ratingId={m.id}>
            Your pick-up of &ldquo;{m.ad.title}&rdquo; was released because the time passed. It counts
            as a no-show unless the poster says you came.
          </DismissibleNotice>
        ))}

        <section aria-labelledby="next-pickup-title" className="overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white">
          <div className="flex items-center gap-2 border-b border-brand-border px-4 py-3 text-brand-navy">
            <CalendarDaysIcon aria-hidden="true" className="h-4 w-4" />
            <h2 id="next-pickup-title" className="text-xs font-bold tracking-widest uppercase">{nextPickup?.collecting ? "Your next pickup" : "Your next handoff"}</h2>
          </div>
          {nextPickup ? <div className="p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-tint">
                {cover ? <Image src={cover} alt="" width={80} height={80} className="h-full w-full object-cover" /> : <Squares2X2Icon aria-hidden="true" className="h-7 w-7 text-brand-navy" />}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-brand-green">{nextPickup.onTheWayAt ? "On the way" : "Booked"}</p>
                <h3 className="mt-1 break-words text-lg font-bold text-brand-navy">{nextPickup.title}</h3>
                <p className="mt-1 break-words text-xs text-neutral-600">{nextPickup.collecting ? `Collecting from ${nextPickup.neighbour}` : `${nextPickup.neighbour} is collecting`}</p>
              </div>
            </div>
            <p className="mt-4 text-sm font-semibold text-brand-navy">{slotLabel(nextPickup.claimedSlot!, now)}</p>
            <p className="mt-1 text-xs text-neutral-600">Vancouver time</p>
            <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href={`/ads/${nextPickup.id}`} className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-brand-navy px-4 py-3 text-sm font-bold text-white">View pickup <ArrowRightIcon aria-hidden="true" className="h-4 w-4" /></Link>
          </div> : <div className="p-5">
            <h3 className="text-lg font-bold text-brand-navy">You’re all caught up</h3>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600">Your next booked pickup will appear here.</p>
            <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/my-ads" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-brand-navy">See my ads <ArrowRightIcon aria-hidden="true" className="h-4 w-4" /></Link>
          </div>}
        </section>

        <AccountMessages userId={user.id} />

        <SellerPickupCalendar ads={sellerAds} />

        <div className="grid grid-cols-2 gap-3">
          <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/my-ads" className="rounded-[var(--radius-card)] border border-brand-border bg-white p-4 text-brand-navy">
            <Squares2X2Icon aria-hidden="true" className="mb-3 h-5 w-5" />
            <span className="block font-display text-base font-bold">My ads</span>
            <span className="mt-1 block text-xs text-neutral-600">{postedCount} posted · {draftCount} saved {draftCount === 1 ? "draft" : "drafts"}</span>
            <ArrowRightIcon aria-hidden="true" className="mt-3 h-4 w-4" />
          </Link>
          <AppSettingsButton className="rounded-[var(--radius-card)] border border-brand-border bg-white p-4 text-left text-brand-navy">
            <BellIcon aria-hidden="true" className="mb-3 h-5 w-5" />
            <span className="block font-display text-base font-bold">Notifications</span>
            <span className="mt-1 block text-xs text-neutral-600">Reminders &amp; messages</span>
            <ArrowRightIcon aria-hidden="true" className="mt-3 h-4 w-4" />
          </AppSettingsButton>
        </div>

        <div className="overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white">
          <div className="px-4 pb-2 pt-4 text-xs font-bold tracking-widest text-neutral-500 uppercase">Settings</div>
          {user.isAdmin && <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/admin" className={rowClass}>
            <span>Admin dashboard</span><span aria-hidden="true" className="text-neutral-500">›</span>
          </Link>}
          <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/account/password" className={rowClass} aria-label={user.passwordHash ? "Change password" : "Set a password"}>
            <span>{user.passwordHash ? "Change password" : "Set a password"}<span className="mt-1 block text-xs font-normal text-neutral-500">Optional for email sign-in</span></span>
            <span aria-hidden="true" className="text-neutral-500">›</span>
          </Link>
          <AppSettingsButton rowClassName={rowClass} />
        </div>
        <div className="flex items-center justify-center gap-6">
          <LogoutButton className="min-h-11 px-2 py-3 text-xs font-semibold text-red-700 disabled:opacity-50" />
          <Link data-observe="navigation" data-observe-target="navigation.navigate.9" href="/privacy" className="inline-flex min-h-11 items-center px-2 text-xs text-neutral-600 underline underline-offset-2">Privacy</Link>
        </div>
      </div>
    </div>
  );
}
