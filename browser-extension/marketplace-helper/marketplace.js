/* global chrome */
(async () => {
  if (window !== window.top || !/^\/marketplace\/create\/item\/?$/.test(location.pathname)) return;
  const prepared = await chrome.runtime.sendMessage({ type: "GET_LISTING" }).catch(() => null);
  if (!prepared?.ok) return;
  const panel = document.createElement("aside");
  panel.setAttribute("aria-label", "SwapCommunity Marketplace helper");
  Object.assign(panel.style, { position: "fixed", bottom: "20px", right: "20px", zIndex: "2147483647", maxWidth: "340px", padding: "16px", background: "#fff", color: "#0f4c52", border: "2px solid #0f4c52", borderRadius: "12px", font: "14px/1.5 system-ui", boxShadow: "0 4px 24px #0003" });
  const heading = document.createElement("strong"); heading.textContent = "SwapCommunity";
  const status = document.createElement("p"); status.setAttribute("role", "status"); status.style.margin = "8px 0 0";
  panel.append(heading, status); document.body.append(panel);
  if (prepared.done) { status.textContent = "This tab was already filled. Review the listing before you publish. To prepare it again, return to SwapCommunity."; return; }
  status.textContent = "Waiting for Facebook's item listing form…";
  const listing = prepared.listing;
  let active = false, finished = false;
  const deadline = Date.now() + 60000;
  const observer = new MutationObserver(() => { void attempt(); });
  async function attempt() {
    if (active || finished) return;
    const fields = globalThis.SwapMarketplaceForm.fields();
    if (!fields) return;
    active = true;
    try {
      status.textContent = "Filling your listing…";
      const verified = globalThis.SwapMarketplaceForm.fill(fields, listing);
      await new Promise(resolve => setTimeout(resolve, 200));
      if (!verified()) throw new Error("Facebook did not keep the filled fields. Return to SwapCommunity and try again, or check that Facebook is using English labels.");
      let photoCount = 0;
      const input = globalThis.SwapMarketplaceForm.photoInput();
      const transfer = new DataTransfer();
      if (input && !input.files?.length) {
        const limit = input.multiple ? Math.min(10, listing.photoUrls.length) : Math.min(1, listing.photoUrls.length);
        for (let index = 0; index < limit; index++) {
          const photo = await chrome.runtime.sendMessage({ type: "GET_PHOTO", index }).catch(() => null);
          if (!photo?.ok) continue;
          const bytes = Uint8Array.from(atob(photo.data), character => character.charCodeAt(0));
          transfer.items.add(new File([bytes], photo.name, { type: photo.type }));
        }
        if (transfer.files.length) { input.files = transfer.files; input.dispatchEvent(new Event("change", { bubbles: true })); photoCount = transfer.files.length; }
      }
      const done = await chrome.runtime.sendMessage({ type: "FINISHED" });
      if (!done?.ok) throw new Error("Your details were filled. Review the listing before publishing; the helper session has expired.");
      finished = true; observer.disconnect(); clearInterval(timer);
      status.textContent = `Title, price and description filled, including both SwapCommunity links. ${photoCount ? `${photoCount} photo${photoCount === 1 ? "" : "s"} sent to Facebook for upload.` : "Add your photos in Facebook."}${listing.photoCount > photoCount ? ` Check the photos: ${listing.photoCount - photoCount} still need adding.` : ""} Review currency, category, condition and location, then publish when ready.`;
    } catch (error) { finished = true; observer.disconnect(); clearInterval(timer); status.textContent = error.message || "Could not fill this form. Return to SwapCommunity and try again."; }
    finally { active = false; }
  }
  const timer = setInterval(() => {
    if (Date.now() > deadline && !active && !finished) { finished = true; observer.disconnect(); clearInterval(timer); status.textContent = "The item form was not found. Use Facebook in English and open an Item for sale listing, then try again from SwapCommunity."; }
    else void attempt();
  }, 500);
  observer.observe(document.body, { childList: true, subtree: true });
  void attempt();
})();
