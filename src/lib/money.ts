/** All prices in the app are in Canadian dollars. */
export const CURRENCY = "CAD";
export type PriceMode = "charge" | "pay";

/** Amounts entered in the wizard are non-negative Canadian dollars, to the cent. */
export function isValidPriceAmount(amount: number) {
  const inCents = amount * 100;
  return Number.isFinite(amount) && amount >= 0 && Number.isSafeInteger(Math.round(inCents)) && amount === Math.round(inCents) / 100;
}

function formatter(fractionDigits: number) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: CURRENCY,
    currencyDisplay: "code", // "CAD 1,000" rather than "$1,000", so the currency is explicit
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

const whole = formatter(0);
const cents = formatter(2);

/** e.g. 1000 -> "CAD 1,000" and 12.5 -> "CAD 12.50" */
export function formatPrice(amount: number) {
  return (Number.isInteger(amount) ? whole : cents).format(amount);
}

/** Stored negative prices mean the seller pays the person picking up the item. */
export function adPriceLabel(price: number) {
  return price < 0 ? `Seller pays ${formatPrice(-price)}` : price === 0 ? "Free" : formatPrice(price);
}
