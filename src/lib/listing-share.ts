import type { Metadata } from "next";
import { uploadNameFromUrl } from "./photos";
import { adPriceLabel } from "./money";
import { shortFacebookDescription } from "./facebook-post";
import { publicListingUrl } from "./facebook-share";

type ShareListing = { id: string; title: string; description: string; photos: string; isPaused: boolean; status: "ACTIVE" | "CLAIMED" | "COMPLETED"; price: number; publicArea: string | null };

/** Only public listing fields belong in crawler-visible metadata. */
export function listingShareMetadata(ad: ShareListing | null, origin: string): Metadata {
  if (!ad || ad.isPaused || ad.status !== "ACTIVE") return { title: "Listing unavailable | SwapCommunity", robots: { index: false, follow: false } };
  const url = publicListingUrl(ad.id, origin);
  const area = ad.publicArea?.replace(/\s+/g, " ").trim() || "Local pickup";
  const title = `${ad.title} – ${area}`;
  const description = [shortFacebookDescription(ad.description), adPriceLabel(ad.price), `Pickup: ${area}. Choose an available pickup time on SwapCommunity to arrange pickup.`].filter(Boolean).join(" · ");
  let first: unknown;
  try { const photos: unknown = JSON.parse(ad.photos); if (Array.isArray(photos)) first = photos[0]; } catch { /* Legacy listings may have no valid photos. */ }
  const images: { url: string; alt: string; width?: number; height?: number; type?: string }[] = [];
  if (typeof first === "string") {
    const name = uploadNameFromUrl(first);
    if (name) {
      // A cover change gets a new URL, so Facebook can cache the right photo.
      images.push({ url: new URL(`/share-images/${name.replace(/\.webp$/, ".jpg")}`, origin).href, width: 1200, height: 630, type: "image/jpeg", alt: ad.title });
    } else {
      try {
        const photo = new URL(first);
        // Keep the existing seeded public photos working without proxying remote URLs.
        if (photo.protocol === "https:" && photo.hostname === "picsum.photos" && !photo.username && !photo.password) images.push({ url: photo.href, alt: ad.title });
      } catch { /* Never publish invalid image URLs. */ }
    }
  }
  if (!images.length) images.push({ url: new URL("/images/listing-share-fallback.jpg", origin).href, width: 1200, height: 630, type: "image/jpeg", alt: "SwapCommunity – local finds and easy pickups" });
  return {
    title: `${title} | SwapCommunity`, description, alternates: { canonical: url },
    openGraph: { type: "website", siteName: "SwapCommunity", locale: "en_CA", url, title, description, images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description, images: images.map(image => image.url) },
  };
}
