/** One public URL for metadata, copied posts and Facebook's share dialog. */
export function publicListingUrl(id: string, origin: string) {
  const base = new URL(origin);
  if (base.hostname === "www.theswapcommunity.com") base.hostname = "theswapcommunity.com";
  return new URL(`/ads/${encodeURIComponent(id)}`, base.origin).href;
}

export function facebookShareUrl(listingUrl: string) {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(listingUrl)}`;
}
