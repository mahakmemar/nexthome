import assert from "node:assert/strict";
import { test } from "node:test";
import { sellerCalendar, type SellerCalendarAd } from "../src/lib/seller-calendar";
import { zonedTime } from "../src/lib/slots";

const now = zonedTime(2026, 12, 5, 9, 30);
function ad(id: string, patch: Partial<SellerCalendarAd> = {}): SellerCalendarAd {
  return { id, title: id, status: "ACTIVE", isPaused: false, timeSlots: "[]", claimedSlot: null, onTheWayAt: null, claimedBy: null, ...patch };
}

test("seller calendar interleaves ads in date/time order and shows only the agreed time for bookings", () => {
  const result = sellerCalendar([
    ad("available", { timeSlots: JSON.stringify(["2026-12-06@14-15", "2026-12-05@14-15", "2026-12-05@09-10", "2026-12-05@09-10", "2026-12-05@08-09"]) }),
    ad("booked", { status: "CLAIMED", claimedSlot: "2026-12-05@10-11", timeSlots: '["2026-12-06@10-11"]', claimedBy: { name: "Buyer" } }),
    ad("paused", { isPaused: true, timeSlots: '["2026-12-05@11-12"]' }),
    ad("completed", { status: "COMPLETED", claimedSlot: "2026-12-05@12-13" }),
  ], now);
  assert.deepEqual(result.days.map(day => [day.date, day.entries.map(entry => [entry.ad.id, entry.slot, entry.booked])]), [
    ["2026-12-05", [["available", "2026-12-05@09-10", false], ["booked", "2026-12-05@10-11", true], ["available", "2026-12-05@14-15", false]]],
    ["2026-12-06", [["available", "2026-12-06@14-15", false]]],
  ]);
  assert.deepEqual(result.needsTimes, []);
  assert.deepEqual(result.needsConfirmation, []);
});

test("expired offers need new times but active bookings with elapsed or legacy times stay available for review", () => {
  const result = sellerCalendar([
    ad("expired", { timeSlots: '["2026-12-05@08-09"]' }),
    ad("malformed", { timeSlots: 'not JSON' }),
    ad("late-booking", { status: "CLAIMED", claimedSlot: "2026-12-05@08-09", onTheWayAt: now }),
    ad("legacy-booking", { status: "CLAIMED", claimedSlot: "21-22", timeSlots: '["2026-12-06@10-11"]' }),
    ad("missing-time", { status: "CLAIMED" }),
  ], now);
  assert.deepEqual(result.days, []);
  assert.deepEqual(result.needsTimes.map(ad => ad.id), ["expired", "malformed"]);
  assert.deepEqual(result.needsConfirmation.map(ad => ad.id), ["late-booking", "legacy-booking", "missing-time"]);
});

test("pickup slots expire at Vancouver midnight rather than the server's UTC date boundary", () => {
  const ads = [ad("midnight", { timeSlots: '["2026-12-05@23-00"]' })];
  const lateEvening = zonedTime(2026, 12, 5, 23, 30);
  assert.equal(lateEvening.getUTCDate(), 6);
  const during = sellerCalendar(ads, lateEvening);
  assert.equal(during.days[0]?.date, "2026-12-05");
  const after = sellerCalendar(ads, zonedTime(2026, 12, 6, 0));
  assert.deepEqual(after.days, []);
  assert.equal(after.needsTimes[0]?.id, "midnight");
});
