import { uploadNameFromUrl } from "@/lib/photos";
import { parseSlots } from "@/lib/slots";

type ListingAd = { id: string; title: string; description: string; price: number; photos: string; publicArea: string | null };
/** Only public listing fields cross into the seller's Marketplace helper. */
export function marketplaceExport(ad: ListingAd, origin: string) {
  const appUrl = new URL("/", origin).href;
  const adUrl = new URL(`/ads/${encodeURIComponent(ad.id)}`, origin).href;
  const payment = ad.price < 0 ? `I pay CAD ${Math.abs(ad.price).toFixed(2)} for pickup.` : ad.price === 0 ? "Free." : `Price: CAD ${ad.price.toFixed(2)}.`;
  const description = [ad.description.replace(/\r\n?/g, "\n").trim(), payment, ad.publicArea ? `Pickup area: ${ad.publicArea}` : "", `Choose a pickup time for this item on SwapCommunity:\n${adUrl}`, `SwapCommunity:\n${appUrl}`].filter(Boolean).join("\n\n");
  return {
    version: 1 as const, adId: ad.id, title: ad.title, description,
    price: Math.max(0, ad.price), currency: "CAD", adUrl, appUrl,
    publicArea: ad.publicArea,
    photoUrls: parseSlots(ad.photos).filter(photo => uploadNameFromUrl(photo)).map(photo => new URL(photo, origin).href).slice(0, 15),
    photoCount: parseSlots(ad.photos).length,
  };
}
