import type { adForViewer } from "@/lib/pickup-privacy";

export function PickupLocation({ ad, isPoster }: { ad: ReturnType<typeof adForViewer>; isPoster: boolean }) {
  const point = ad.approximateLocation;
  return <section aria-labelledby="pickup-location" className="mt-6 space-y-2 rounded-[var(--radius-card)] bg-background p-4 text-sm text-neutral-700">
    <h2 id="pickup-location" className="font-bold text-neutral-900">Pick-up location</h2>
    {ad.publicArea && <p><span className="font-semibold">Public area: </span>{ad.publicArea}</p>}
    {ad.pickupDetailsVisible ? <>
      <p><span className="font-semibold">Address: </span>{ad.address}</p>
      {ad.floor && <p><span className="font-semibold">Floor: </span>{ad.floor}</p>}
      {ad.placement && <p><span className="font-semibold">Placement: </span>{ad.placement}</p>}
      {ad.doorCode && <p><span className="font-semibold">Door code: </span>{ad.doorCode}</p>}
      <p>Elevator: {ad.fitsInElevator ? "Yes" : "No"} · Seller can help carry: {ad.canHelpCarry ? "Yes" : "No"}</p>
      <p className="text-xs text-neutral-600">{isPoster ? "Only you and the buyer with the current booking can see these exact pickup details." : "These exact pickup details are shared with you while your booking is active."}</p>
      {point && <a data-observe="navigation" data-observe-target="navigation.navigate.1" href={`https://www.openstreetmap.org/?mlat=${ad.latitude}&mlon=${ad.longitude}#map=18/${ad.latitude}/${ad.longitude}`} target="_blank" rel="noopener noreferrer" className="inline-block py-2 font-semibold text-brand-blue underline">Open pick-up map<span className="sr-only"> (opens in a new tab)</span></a>}
    </> : <>
      {!ad.publicArea && <p>{point ? "Approximate pick-up area" : "The seller has not specified a public area yet."}</p>}
      <p>The exact address and access instructions are shared after you book a pick-up time.</p>
      {point && <a data-observe="navigation" data-observe-target="navigation.navigate.1" href={`https://www.openstreetmap.org/#map=13/${point.latitude}/${point.longitude}`} target="_blank" rel="noopener noreferrer" className="inline-block py-2 font-semibold text-brand-blue underline">View approximate area<span className="sr-only"> (opens in a new tab)</span></a>}
      <p className="text-xs text-neutral-600">The public map shows a general area, not the pickup address.</p>
    </>}
  </section>;
}
