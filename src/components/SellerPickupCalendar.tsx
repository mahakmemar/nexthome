import Link from "next/link";
import { PickupDay } from "@/components/PickupDay";
import { sellerCalendar, type SellerCalendarAd } from "@/lib/seller-calendar";
import { currentTime } from "@/lib/now";
import { dayLabel, hoursLabel, slotLabel } from "@/lib/slots";

const action = "inline-block min-h-11 rounded-[var(--radius-btn)] border border-brand-border px-3 py-3 text-sm font-semibold text-brand-navy underline underline-offset-2";

export function SellerPickupCalendar({ ads }: { ads: SellerCalendarAd[] }) {
  const now = currentTime();
  const { days, needsTimes, needsConfirmation } = sellerCalendar(ads, now);
  return <section id="pickup-calendar" aria-labelledby="seller-calendar-title" className="scroll-mt-24 rounded-[var(--radius-card)] border border-brand-border bg-white p-4">
    <h2 id="seller-calendar-title" className="text-lg font-bold text-brand-navy">Pickup schedule</h2>
    <p className="mt-1 text-xs leading-relaxed text-neutral-600">Bookings and available pickup times for items you posted, earliest first. All times are in Vancouver time.</p>
    {days.length === 0 && <p className="mt-4 text-sm text-neutral-600">You have no upcoming bookings or available pickup times.</p>}
    <div className="mt-4 space-y-3">
      {days.map(day => {
        const bookedCount = day.entries.filter(entry => entry.booked).length;
        const openCount = day.entries.length - bookedCount;
        return <PickupDay key={day.date} title={<div className="flex min-w-0 flex-1 items-center justify-between gap-2"><h3 className="font-bold text-brand-navy"><time dateTime={day.date}>{dayLabel(day.date, now)}</time></h3><span className="text-right text-xs font-normal text-neutral-600">{bookedCount} booked · {openCount} open {openCount === 1 ? "time" : "times"}</span></div>}>
        <ul className="space-y-2">
          {day.entries.map(({ ad, slot, booked }) => <li key={`${ad.id}:${slot}`} className="rounded-[var(--radius-btn)] border border-brand-border bg-background p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-neutral-800">{hoursLabel(slot)}</p>
              <span className={`rounded px-2 py-1 text-xs font-semibold ${booked ? "bg-brand-navy text-white" : "bg-white text-neutral-700"}`}>{booked ? "Booked" : "Available time"}</span>
            </div>
            <h4 className="mt-2 break-words font-semibold text-neutral-900">{ad.title}</h4>
            <p className="mt-1 text-sm text-neutral-600">{booked ? `Booked by ${ad.claimedBy?.name ?? "a buyer"}${ad.onTheWayAt ? " · Buyer is on the way" : ""}` : "Not booked yet"}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href={`/ads/${ad.id}`} className={action} aria-label={`${booked ? "View booking" : "View ad"}: ${ad.title}`}>{booked ? "View booking" : "View ad"}</Link>
              {!booked && <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href={`/ads/${ad.id}/edit?from=calendar`} className={action} aria-label={`Edit ad: ${ad.title}`}>Edit ad</Link>}
            </div>
            {booked && <p className="mt-2 text-xs text-neutral-600">The agreed details stay fixed while this booking is active.</p>}
          </li>)}
        </ul>
      </PickupDay>;
      })}
      {needsConfirmation.length > 0 && <div>
        <h3 className="mb-2 font-bold text-brand-navy">Bookings to review</h3>
        <ul className="space-y-2">{needsConfirmation.map(ad => <li key={ad.id} className="rounded-[var(--radius-btn)] border border-brand-border bg-background p-3">
          <h4 className="break-words font-semibold text-neutral-900">{ad.title}</h4>
          <p className="mt-1 text-sm text-neutral-600">{ad.claimedSlot ? slotLabel(ad.claimedSlot, now) : "Pickup time needs confirmation"} · Booked by {ad.claimedBy?.name ?? "a buyer"}</p>
          <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href={`/ads/${ad.id}`} className={`mt-3 ${action}`} aria-label={`View booking: ${ad.title}`}>View booking</Link>
        </li>)}</ul>
      </div>}
      {needsTimes.length > 0 && <div>
        <h3 className="mb-2 font-bold text-brand-navy">Add pickup times</h3>
        <p className="mb-2 text-sm text-neutral-600">These ads have no upcoming times. Add times so buyers can book.</p>
        <ul className="space-y-2">{needsTimes.map(ad => <li key={ad.id} className="rounded-[var(--radius-btn)] border border-brand-border bg-background p-3">
          <h4 className="break-words font-semibold text-neutral-900">{ad.title}</h4>
          <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href={`/ads/${ad.id}/edit?from=calendar`} className={`mt-3 ${action}`} aria-label={`Edit ad: ${ad.title}`}>Edit ad</Link>
        </li>)}</ul>
      </div>}
    </div>
    <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/my-ads" className="mt-4 inline-block py-2 text-sm font-semibold text-brand-blue underline">Manage all your ads, including paused ads</Link>
  </section>;
}
