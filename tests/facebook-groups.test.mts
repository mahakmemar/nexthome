import assert from "node:assert/strict";
import { test } from "node:test";
import { facebookGroupInput, normalizeFacebookGroupUrl } from "../src/lib/facebook-groups";
import { facebookGroupPost, shortFacebookDescription } from "../src/lib/facebook-post";

test("Facebook group links normalize mobile links, post links and tracking parameters to one secure group root", () => {
  for (const url of ["https://www.facebook.com/groups/BuyNothing.Vancouver/?ref=share#about", "facebook.com/groups/BuyNothing.Vancouver", "http://m.facebook.com/groups/BuyNothing.Vancouver/posts/12345/?ref=share"]) {
    assert.equal(normalizeFacebookGroupUrl(url), "https://www.facebook.com/groups/buynothing.vancouver/");
  }
  assert.equal(normalizeFacebookGroupUrl("https://www.facebook.com/groups/123456789/"), "https://www.facebook.com/groups/123456789/");
});

test("Only Facebook group URLs are accepted", () => {
  for (const url of ["", "javascript:alert(1)", "https://example.invalid/groups/123/", "https://www.facebook.com.example.invalid/groups/123/", "https://facebook.com@other.invalid/groups/123/", "https://user:pass@facebook.com/groups/123/", "https://facebook.com:8443/groups/123/", "https://facebook.com/people/alex", "https://facebook.com/marketplace/", "https://facebook.com/groups/", "https://facebook.com/groups/feed/", "https://facebook.com/groups/discover/", "https://facebook.com/groups/search/", "https://face\nbook.com/groups/123/"]) {
    assert.equal(normalizeFacebookGroupUrl(url), null, url);
  }
});

test("Saved group input trims names, rejects extra owner fields and limits input", () => {
  const input = { name: "  Vancouver neighbours  ", url: "https://facebook.com/groups/123/?ref=share" };
  assert.deepEqual(facebookGroupInput.parse(input), { name: "Vancouver neighbours", url: "https://www.facebook.com/groups/123/", isSelected: false });
  for (const value of [{ ...input, name: " " }, { ...input, name: "a".repeat(101) }, { ...input, name: "One\nTwo" }, { ...input, userId: "another-user" }]) assert.equal(facebookGroupInput.safeParse(value).success, false);
});

const listing = { title: "Oak bookshelf", publicArea: "Mount Pleasant, Vancouver", description: "Solid oak.\nReady for a new home.", price: 0, adUrl: "https://theswapcommunity.com/ads/listing-123", status: "ACTIVE" as const };
test("Copied post uses actual title, public location, description, price and listing URL in the requested order", () => {
  assert.equal(facebookGroupPost(listing), "Oak bookshelf – Mount Pleasant, Vancouver\n\nSolid oak. Ready for a new home.\n\nFree\n\nPlease use the available pickup times at the following link to arrange pickup.\n\nhttps://theswapcommunity.com/ads/listing-123");
  assert.match(facebookGroupPost({ ...listing, price: 25 }), /\n\nCAD\s25\n\n/);
  assert.match(facebookGroupPost({ ...listing, price: -12.5 }), /Seller pays CAD\s12\.50/);
});

test("Share formatting never falls back to a private pickup address", () => {
  const privateListing = { ...listing, publicArea: null, address: "123 Private Street", floor: "4", doorCode: "secret-code" };
  const post = facebookGroupPost(privateListing);
  assert.match(post, /^Oak bookshelf – Local pickup/);
  for (const privateValue of [privateListing.address, privateListing.doorCode]) assert(!post.includes(privateValue));
});

test("Descriptions stay short without splitting Unicode characters", () => {
  assert.equal(shortFacebookDescription("  Bright\n\n and colourful. "), "Bright and colourful.");
  const result = shortFacebookDescription("A useful item for your home. ".repeat(30));
  assert(Array.from(result).length <= 280); assert(result.endsWith("…"));
  const emoji = shortFacebookDescription("🌻".repeat(350));
  assert.equal(Array.from(emoji).length, 280); assert(!emoji.includes("\uFFFD"));
});

test("Booked and completed ads keep their availability accurate when shared", () => {
  const booked = facebookGroupPost({ ...listing, status: "CLAIMED" });
  assert(booked.includes("Pickup is currently booked.")); assert(booked.includes("Join the waitlist"));
  const completed = facebookGroupPost({ ...listing, status: "COMPLETED" });
  assert(completed.includes("already been picked up")); assert(!completed.includes("Book your pickup directly"));
});
