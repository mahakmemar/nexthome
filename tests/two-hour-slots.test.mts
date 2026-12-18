import assert from "node:assert/strict";
import { test } from "node:test";
import { makeDatedSlot, parseDatedSlot, slotEnd, isSlotInPast, bookingPhase, onTheWayWindow, validateOfferedSlots, zonedTime } from "../src/lib/slots";
import { releaseDueAt } from "../src/lib/auto-release";
import { getRules } from "../src/lib/rules";
import { datedSlot, slotEndsAt, futureSlots } from "../prisma/slot-fill";

test("new pickup choices last two hours, with legacy agreed times still understood", () => {
  assert.equal(makeDatedSlot("2026-12-18", 10), "2026-12-18@10-12");
  assert.equal(makeDatedSlot("2026-12-18", 21), "2026-12-18@21-23");
  assert.equal(datedSlot("2026-12-18", 10), "2026-12-18@10-12");
  assert.equal(parseDatedSlot("2026-12-18@10-12")?.durationHours, 2);
  assert.equal(parseDatedSlot("2026-12-18@10-11")?.durationHours, 1);
  for (const slot of ["2026-12-18@10-13", "2026-12-18@10-10", "2026-02-30@10-12", "2026-12-18@25-03"]) assert.equal(parseDatedSlot(slot), null);
  assert.equal(validateOfferedSlots(["2026-12-18@10-12"], zonedTime(2026,12,18,11,30)).ok, true);
});

test("expiry, on-the-way and automatic release honor the entire pickup window", () => {
  const slot="2026-12-18@10-12";
  const during=zonedTime(2026,12,18,11,30), end=zonedTime(2026,12,18,12);
  assert.equal(isSlotInPast(slot,during),false);
  assert.equal(bookingPhase(slot,during),"during");
  assert.equal(isSlotInPast(slot,end),true);
  assert.equal(bookingPhase(slot,end),"after");
  assert.equal(onTheWayWindow(slot,3600000)?.closes.getTime(),end.getTime());
  assert.equal(releaseDueAt({claimedSlot:slot,claimedAt:during},getRules())?.getTime(),end.getTime()+getRules().releaseAfterSlotEndsMs);
  assert.equal(releaseDueAt({claimedSlot:slot,claimedAt:during,onTheWayAt:during},getRules())?.getTime(),end.getTime()+getRules().releaseOnTheWayAfterSlotEndsMs);
  assert.equal(slotEnd("2026-12-18@10-11")?.getTime(),zonedTime(2026,12,18,11).getTime());
  assert.equal(slotEnd("2026-12-18@23-01")?.getTime(),zonedTime(2026,12,19,1).getTime());
  assert.equal(slotEndsAt("2026-12-18@23-01")?.getTime(),new Date(2026,11,19,1).getTime());
});

// Seed/maintenance offers must use the same non-overlapping two-hour cadence as the picker.
test("automatically generated pickup offers do not overlap on the same day", () => {
  for (let seed = 0; seed < 20; seed++) {
    const slots = futureSlots(20, seed, new Date(2026, 11, 5));
    assert.equal(slots.length, 20);
    const parsed = slots.map(slot => parseDatedSlot(slot)!).sort((a, b) => a.date.localeCompare(b.date) || a.startHour - b.startHour);
    for (let i = 1; i < parsed.length; i++) {
      if (parsed[i].date === parsed[i - 1].date) assert(parsed[i].startHour >= parsed[i - 1].endHour);
    }
  }
});
