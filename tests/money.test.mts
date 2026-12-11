import assert from "node:assert/strict";
import { test } from "node:test";
import { adPriceLabel, isValidPriceAmount } from "../src/lib/money";
import { adPriceSchema } from "../src/lib/validation";

test("prices accept Canadian cents and reject invalid or unrepresentable amounts", () => {
  for (const amount of [0, 0.01, 0.29, 1.01, 12.5, 12.75, 1000]) assert(isValidPriceAmount(amount), String(amount));
  for (const amount of [-1, NaN, Infinity, -Infinity, 1.001, Number.MIN_VALUE, Number.MAX_SAFE_INTEGER]) assert(!isValidPriceAmount(amount), String(amount));
});

test("free and charged ads default to My price; paying for pickup requires a positive amount", () => {
  assert.deepEqual(adPriceSchema.parse({ price: 0 }), { price: 0, priceMode: "charge" });
  assert(adPriceSchema.safeParse({ price: 12.75, priceMode: "charge" }).success);
  assert(adPriceSchema.safeParse({ price: 12.75, priceMode: "pay" }).success);
  for (const input of [{ price: 0, priceMode: "pay" }, { price: -10 }, { price: null }, { price: 1.001 }, { price: 10, priceMode: "unknown" }]) assert(!adPriceSchema.safeParse(input).success);
});

test("listing prices identify who pays and retain cents", () => {
  assert.equal(adPriceLabel(0), "Free");
  assert.match(adPriceLabel(12.75), /^CAD\s12\.75$/);
  assert.match(adPriceLabel(-12.75), /^Seller pays CAD\s12\.75$/);
});
