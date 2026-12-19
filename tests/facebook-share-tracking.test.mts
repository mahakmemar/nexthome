import assert from "node:assert/strict";
import { test } from "node:test";
import { publicListingUrl, facebookShareUrl } from "../src/lib/facebook-share";
import { trackFacebookShare } from "../src/lib/facebook-share-tracking";

test("sharing uses one canonical URL without request query strings or alternate hosts", () => {
  const url = publicListingUrl("ad-123", "https://www.theswapcommunity.com/private?token=secret");
  assert.equal(url, "https://theswapcommunity.com/ads/ad-123");
  const share = new URL(facebookShareUrl(url));
  assert.equal(share.origin + share.pathname, "https://www.facebook.com/sharer/sharer.php");
  assert.deepEqual([...share.searchParams.keys()], ["u"]); assert.equal(share.searchParams.get("u"), url);
});

test("Facebook share tracking sends only public data and respects privacy preferences and unavailable analytics", () => {
  const keys = ["window", "document", "navigator"] as const;
  const before = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  const events: unknown[][] = [];
  const location = { hostname: "theswapcommunity.com", pathname: "/ads/ad-123" };
  const browser: { location: typeof location; gtag?: (...args: unknown[]) => void } = { location, gtag: (...args) => { events.push(args); } };
  const preferences = { doNotTrack: "0", globalPrivacyControl: false };
  try {
    Object.defineProperty(globalThis, "window", { configurable: true, value: browser });
    Object.defineProperty(globalThis, "document", { configurable: true, value: { referrer: "https://search.test/private?email=secret" } });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: preferences });
    const url = "https://theswapcommunity.com/ads/ad-123?slot=secret#private";
    trackFacebookShare(url);
    assert.deepEqual(events, [["event", "share", { method: "Facebook", content_type: "listing", item_id: "ad-123", page_location: "https://theswapcommunity.com/ads/ad-123", page_title: "Listing | SwapCommunity", page_referrer: "https://search.test" }]]);
    preferences.doNotTrack = "1"; trackFacebookShare(url); preferences.doNotTrack = "0";
    preferences.globalPrivacyControl = true; trackFacebookShare(url); preferences.globalPrivacyControl = false;
    location.pathname = "/my-ads"; trackFacebookShare(url); location.pathname = "/ads/ad-123";
    location.hostname = "localhost"; trackFacebookShare(url); location.hostname = "theswapcommunity.com";
    trackFacebookShare("https://other.test/ads/ad-123"); trackFacebookShare("https://theswapcommunity.com/admin");
    assert.equal(events.length, 1);
    delete browser.gtag; assert.doesNotThrow(() => trackFacebookShare(url));
    browser.gtag = () => { throw new Error("Blocked"); }; assert.doesNotThrow(() => trackFacebookShare(url));
  } finally {
    keys.forEach((key, index) => { if (before[index]) Object.defineProperty(globalThis, key, before[index]!); else Reflect.deleteProperty(globalThis, key); });
  }
});
