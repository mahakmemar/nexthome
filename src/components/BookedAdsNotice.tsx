export function BookedAdsNotice() {
  return (
    <aside role="note" aria-labelledby="booked-ads-notice" className="mb-5 rounded-[var(--radius-card)] border border-brand-border bg-brand-tint p-4 text-sm text-foreground">
      <h2 id="booked-ads-notice" className="font-bold">Booked ads may become available again</h2>
      <p className="mt-1">Booked ads are reserved and awaiting pick-up. If the pick-up isn&apos;t confirmed within its time limit, the booking is released automatically. Check back to see if the item becomes available again.</p>
    </aside>
  );
}
