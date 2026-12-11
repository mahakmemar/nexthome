import assert from "node:assert/strict";
import { test } from "node:test";
import type { Ad } from "../src/generated/prisma/client";
import { adForViewer, approximatePickupPoint, canSeePickupDetails } from "../src/lib/pickup-privacy";
import { publicAreaFromAddress } from "../src/lib/geo";

const ad = {
  id: "private-ad", posterId: "seller", claimedById: "buyer", status: "CLAIMED",
  address: "4827 Hidden Lane", latitude: 49.2827345, longitude: -123.1207432,
  floor: "17", placement: "Garage", doorCode: "secret", publicArea: "Vancouver",
} as Ad;

test("only the seller and current booked buyer receive exact pickup fields", () => {
  for (const status of ["ACTIVE", "CLAIMED", "COMPLETED"] as const) {
    for (const viewer of [null, "seller", "buyer", "other"]) {
      const value = { ...ad, status };
      const allowed = viewer === "seller" || status === "CLAIMED" && viewer === "buyer";
      assert.equal(canSeePickupDetails(value, viewer), allowed);
      const response = adForViewer(value, viewer);
      assert.equal(response.pickupDetailsVisible, allowed);
      for (const key of ["address", "latitude", "longitude", "floor", "placement", "doorCode"] as const) {
        assert.equal(Object.hasOwn(response, key), allowed, `${status}/${viewer}/${key}`);
      }
    }
  }
  assert.equal(canSeePickupDetails({ ...ad, claimedById: "new-buyer" }, "buyer"), false);
});

test("ad responses allowlist fields and nested people instead of spreading stored secrets", () => {
  const response = adForViewer({ ...ad, futureSecret: "private", poster: { id: "seller", name: "Seller", email: "private@example.test", passwordHash: "secret" } } as Ad, null);
  assert.equal(Object.hasOwn(response, "futureSecret"), false);
  assert.deepEqual(response.poster, { id: "seller", name: "Seller" });
  assert.deepEqual(response.approximateLocation, { latitude: 49.28, longitude: -123.12 });
});

test("public points share a fixed grid and reject missing or invalid coordinates", () => {
  assert.deepEqual(approximatePickupPoint(ad), approximatePickupPoint({ latitude: 49.29, longitude: -123.13 }));
  for (const latitude of [null, NaN, Infinity, 91]) assert.equal(approximatePickupPoint({ latitude, longitude: 0 }), null);
  for (const longitude of [null, NaN, Infinity, -181]) assert.equal(approximatePickupPoint({ latitude: 0, longitude }), null);
  assert.deepEqual(approximatePickupPoint({ latitude: -90, longitude: 180 }), { latitude: -90, longitude: 180 });
});

test("public area suggestions never use house numbers, roads, buildings or postcodes", () => {
  const privateParts = { house_number: "4827", road: "Hidden Lane", building: "Private tower", postcode: "V6Z 9Q1" };
  assert.equal(publicAreaFromAddress(privateParts), "");
  assert.equal(publicAreaFromAddress({ ...privateParts, neighbourhood: "Kitsilano", city: "Vancouver" }), "Kitsilano, Vancouver");
  assert.equal(publicAreaFromAddress({ suburb: "Vancouver", city: "Vancouver" }), "Vancouver");
});
