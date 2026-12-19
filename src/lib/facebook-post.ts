import { adPriceLabel } from "@/lib/money";

export type FacebookListing = {
  title: string;
  description: string;
  price: number;
  publicArea?: string | null;
  adUrl: string;
  status: "ACTIVE" | "CLAIMED" | "COMPLETED";
};

export function shortFacebookDescription(description: string) {
  const text = description.replace(/\s+/g, " ").trim();
  if (Array.from(text).length <= 280) return text;
  let shortened = Array.from(text).slice(0, 279).join("");
  const boundary = shortened.lastIndexOf(" ");
  if (boundary > shortened.length * 0.6) shortened = shortened.slice(0, boundary);
  return `${shortened.trimEnd()}…`;
}

export function facebookGroupPost(listing: FacebookListing) {
  const area = listing.publicArea?.replace(/\s+/g, " ").trim() || "Local pickup";
  const status = listing.status === "CLAIMED" ? "Pickup is currently booked." : listing.status === "COMPLETED" ? "This item has already been picked up." : "";
  const action = listing.status === "CLAIMED" ? "Join the waitlist on SwapCommunity for pickup availability!"
    : listing.status === "COMPLETED" ? "See this listing on SwapCommunity!"
    : "Please use the available pickup times at the following link to arrange pickup.";
  return [
    `${listing.title.trim()} – ${area}`,
    shortFacebookDescription(listing.description),
    status,
    adPriceLabel(listing.price),
    action,
    listing.adUrl,
  ].filter(Boolean).join("\n\n");
}
