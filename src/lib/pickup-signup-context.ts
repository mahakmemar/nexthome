/** The selected time survives signup; other login destinations keep their existing flow. */
export function pickupSignupContext(next?: string) {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  try {
    const url = new URL(next, "https://swap.invalid");
    const adId = url.pathname.match(/^\/ads\/([a-zA-Z0-9_-]{1,128})$/)?.[1];
    const slot = url.searchParams.get("slot");
    return adId && slot && slot.length <= 64 ? { adId, slot } : null;
  } catch { return null; }
}
