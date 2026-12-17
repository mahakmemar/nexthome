// Ready-made starting points for simulate mode. Loading one wipes the simulate database,
// creates the same four people every time, builds the scenario's ads, and sets a frozen clock
// (Saturday 5 Dec 2026, 09:00 Vancouver time) so a test always begins from the same moment.
// Every ad offers 3 to 5 dated time slots; there is no "as soon as possible" or "anytime".

import bcrypt from "bcryptjs";
import { zonedTime } from "@/lib/slots";
import { db } from "@/lib/db";
import { writeState } from "@/lib/sim/state";
import { readUpload, saveUpload } from "@/lib/uploads";
import sharp from "sharp";

// Scenario photos are stored like normal uploads, so pages never wait on an outside image site.
const SIM_PHOTO = "00000000-0000-4000-8000-00000000510a.webp";
const SIM_PHOTO_URL = `/uploads/${SIM_PHOTO}`;
async function ensureSimPhoto() {
  if (await readUpload(SIM_PHOTO)) return;
  const image = await sharp({ create: { width: 900, height: 700, channels: 3, background: "#8b5a2b" } }).webp().toBuffer();
  await saveUpload(SIM_PHOTO, image).catch(() => {}); // another request may have just written it
}

export const PERSONAS = {
  poster: { name: "Pat Poster", email: "poster@sim.test" },
  buyer: { name: "Bea Buyer", email: "buyer@sim.test" },
  buyer2: { name: "Ben Second", email: "buyer2@sim.test" },
  flaky: { name: "Fay Flaky", email: "flaky@sim.test" },
} as const;

export type Persona = keyof typeof PERSONAS;

/** Everyone can also log in the normal way with this password. */
export const SIM_PASSWORD = "simulate123";

export const SCENARIO_NAMES = ["empty", "booked-ads", "buyer-at-limit", "flaky-buyer", "seller-and-buyer", "admin-dashboard"] as const;

export const SCENARIO_DESCRIPTIONS: Record<(typeof SCENARIO_NAMES)[number], string> = {
  empty: "Just the four people, no ads.",
  "admin-dashboard": "Pat is an administrator. Three ads by two users, with available, booked and completed examples.",
  "booked-ads": "Bea booked today 10:00-11:00, Ben booked tomorrow 10:00-11:00 and Monday 10:00-11:00, plus one open ad.",
  "buyer-at-limit": "Bea already has 5 bookings (the limit). One more open ad.",
  "flaky-buyer": "Fay has 2 on time, 1 late and 3 no-shows, and one booking for 10:00-11:00.",
  "seller-and-buyer": "Only two accounts, both with password 123: Pat Poster (seller) has 5 open ads with different times. Bea Buyer (buyer) has none. Nothing is booked.",
};
export type ScenarioName = (typeof SCENARIO_NAMES)[number];

/** Every scenario starts here: Saturday 5 Dec 2026, 09:00 Vancouver time. */
export const START = zonedTime(2026, 12, 5, 9, 0);
export const SLOT_TODAY_10 = "2026-12-05@10-11";
export const SLOT_TODAY_14 = "2026-12-05@14-15";
export const SLOT_TOMORROW_10 = "2026-12-06@10-11";
export const SLOT_TODAY_16 = "2026-12-05@16-17";
export const SLOT_TOMORROW_14 = "2026-12-06@14-15";
export const SLOT_MONDAY_10 = "2026-12-07@10-11";

/** What an ad offers unless a scenario says otherwise: three slots. */
const DEFAULT_SLOTS = [SLOT_TODAY_10, SLOT_TODAY_14, SLOT_TOMORROW_10];
/** An open ad: three slots with different hours, so a test can pick one by its time alone. */
const OPEN_SLOTS = [SLOT_TODAY_14, SLOT_TOMORROW_10, "2026-12-07@16-17"];
/** Five slots, the most an ad can offer. */
const FIVE_SLOTS = [SLOT_TODAY_10, SLOT_TODAY_14, SLOT_TODAY_16, SLOT_TOMORROW_10, SLOT_TOMORROW_14];

/** The "seller-and-buyer" scenario: five open ads, each with its own set of 3 to 5 time slots. */
const SELLER_ADS: { title: string; slots: string[] }[] = [
  { title: "Free bookshelf", slots: ["2026-12-05@10-11", "2026-12-05@14-15", "2026-12-06@10-11"] },
  { title: "Free lamp", slots: ["2026-12-05@16-17", "2026-12-06@09-10", "2026-12-06@15-16", "2026-12-07@11-12"] },
  { title: "Free armchair", slots: ["2026-12-06@13-14", "2026-12-07@10-11", "2026-12-07@17-18", "2026-12-08@09-10", "2026-12-08@14-15"] },
  { title: "Free desk", slots: ["2026-12-05@12-13", "2026-12-08@11-12", "2026-12-09@16-17"] },
  { title: "Free mirror", slots: ["2026-12-07@14-15", "2026-12-09@10-11", "2026-12-10@13-14", "2026-12-11@15-16"] },
];

type AdOverrides = Partial<{
  title: string;
  createdAt: Date;
  timeSlots: string[];
  status: "ACTIVE" | "CLAIMED" | "COMPLETED";
  claimedById: string;
  claimedSlot: string;
}>;

function adData(posterId: string, over: AdOverrides = {}) {
  const claimed = over.claimedById ? { claimedById: over.claimedById, claimedAt: START, claimedSlot: over.claimedSlot ?? null } : {};
  return {
    title: over.title ?? "Free bookshelf",
    description: "Solid wood bookshelf, you carry it away.",
    category: "GIVE_AWAY" as const,
    subCategory: "Furniture",
    size: "M" as const,
    photos: JSON.stringify([SIM_PHOTO_URL]),
    address: "800 Robson St, Vancouver, BC",
    latitude: 49.2827,
    longitude: -123.1207,
    timeSlots: JSON.stringify(over.timeSlots ?? DEFAULT_SLOTS),
    price: 0,
    serviceFee: 0,
    total: 0,
    posterId,
    status: over.status ?? (over.claimedById ? ("CLAIMED" as const) : ("ACTIVE" as const)),
    createdAt: over.createdAt ?? START,
    ...claimed,
  };
}

async function wipe() {
  await db.emailSignIn.deleteMany();
  await db.emailSignInLink.deleteMany();
  await db.message.deleteMany();
  await db.rating.deleteMany();
  await db.welcomeInvite.deleteMany();
  await db.adDraft.deleteMany();
  await db.ad.deleteMany();
  await db.oAuthAccount.deleteMany();
  await db.user.deleteMany();
}

export async function loadScenario(name: ScenarioName) {
  writeState({ clock: { anchorReal: Date.now(), anchorSim: START.getTime(), speed: 0 }, rules: {} });
  await ensureSimPhoto();
  await wipe();

  // "seller-and-buyer" is the hands-on scenario: just a seller and a buyer, both with password 123.
  const handsOn = name === "seller-and-buyer";
  const passwordHash = await bcrypt.hash(handsOn ? "123" : SIM_PASSWORD, 4);
  const users: Record<string, string> = {};
  for (const [key, p] of Object.entries(PERSONAS)) {
    if (handsOn && key !== "poster" && key !== "buyer") continue;
    users[key] = (await db.user.create({ data: { ...p, passwordHash, createdAt: START, isAdmin: name === "admin-dashboard" && key === "poster" } })).id;
  }
  const ads: Record<string, string> = {};
  const add = async (key: string, over?: AdOverrides) => {
    ads[key] = (await db.ad.create({ data: adData(users.poster, over) })).id;
  };
  const rate = (adKey: string, outcome: "ON_TIME" | "LATE" | "NO_SHOW", stars: number | null) =>
    db.rating.create({
      data: { adId: ads[adKey], raterId: users.poster, ratedUserId: users.flaky, outcome, stars, createdAt: START },
    });

  if (name === "admin-dashboard") {
    await add("open", { title: "Admin sample desk", timeSlots: OPEN_SLOTS });
    await add("booked", { title: "Admin sample bookshelf", claimedById: users.buyer, claimedSlot: SLOT_TODAY_10 });
    ads.completed = (await db.ad.create({ data: adData(users.buyer, { title: "Buyer sample lamp", status: "COMPLETED" }) })).id;
  }

  if (name === "booked-ads") {
    // Three bookings at different times (today, tomorrow, Monday) and an open ad.
    await add("dated", { title: "Free bookshelf (dated slot)", claimedById: users.buyer, claimedSlot: SLOT_TODAY_10 });
    await add("tomorrow", { title: "Free lamp (Ben, tomorrow 10:00)", timeSlots: [SLOT_TODAY_14, SLOT_TOMORROW_10, SLOT_MONDAY_10], claimedById: users.buyer2, claimedSlot: SLOT_TOMORROW_10 });
    await add("monday", { title: "Free chair (Ben, Monday 10:00)", timeSlots: [SLOT_TOMORROW_14, SLOT_MONDAY_10, "2026-12-07@14-15"], claimedById: users.buyer2, claimedSlot: SLOT_MONDAY_10 });
    await add("open", { title: "Free desk (open to book)", timeSlots: OPEN_SLOTS });
  }

  if (handsOn) {
    // Five open ads posted a few hours apart, none booked. The tester books them as the buyer.
    for (const [i, ad] of SELLER_ADS.entries()) {
      await add(`ad${i + 1}`, { title: ad.title, timeSlots: ad.slots, createdAt: new Date(START.getTime() - (SELLER_ADS.length - i) * 3 * 60 * 60 * 1000) });
    }
  }

  if (name === "buyer-at-limit") {
    // Bea already has the maximum number of bookings (5), and there is one more ad she could try.
    for (let i = 1; i <= 5; i++) {
      await add(`booked${i}`, { title: `Free item ${i} (booked by Bea)`, timeSlots: FIVE_SLOTS, claimedById: users.buyer, claimedSlot: FIVE_SLOTS[i - 1] });
    }
    await add("open", { title: "Free desk (open to book)", timeSlots: OPEN_SLOTS });
  }

  if (name === "flaky-buyer") {
    // Fay has a history: 2 on time (5 stars), 1 late (3 stars), 3 no-shows. She has one booking now.
    const history: ["ON_TIME" | "LATE" | "NO_SHOW", number | null][] = [
      ["ON_TIME", 5], ["ON_TIME", 5], ["LATE", 3], ["NO_SHOW", null], ["NO_SHOW", null], ["NO_SHOW", null],
    ];
    for (const [i, [outcome]] of history.entries()) {
      await add(`past${i + 1}`, { title: `Past pick-up ${i + 1}`, status: outcome === "NO_SHOW" ? "ACTIVE" : "COMPLETED" });
    }
    for (const [i, [outcome, stars]] of history.entries()) await rate(`past${i + 1}`, outcome, stars);
    await add("booked", { title: "Free bookshelf (booked by Fay)", claimedById: users.flaky, claimedSlot: SLOT_TODAY_10 });
    await add("open", { title: "Free desk (open to book)", timeSlots: OPEN_SLOTS });
  }

  return { scenario: name, now: START.toISOString(), users, ads };
}
