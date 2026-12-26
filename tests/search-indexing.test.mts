import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { proxy } from "../src/proxy";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const config = require("../next.config.ts").default as import("next").NextConfig;
const robots = require("../src/app/robots.ts").default as typeof import("../src/app/robots").default;
import { NON_SEARCH_PAGE_ROOTS } from "../src/lib/search-indexing";

for (const path of ["/", "/ads"]) {
  test(`retired categories on ${path} redirect permanently and preserve other filters`, () => {
    for (const category of ["Furniture", "Electronics", "Clothes", "Other items", "", "unknown"]) {
      const url = new URL(path, "https://theswapcommunity.com");
      url.searchParams.set("category", category);
      url.searchParams.set("q", "oak chair");
      url.searchParams.set("lat", "49.28");
      url.searchParams.set("lon", "-123.12");
      url.searchParams.set("place", "Vancouver");
      const response = proxy(new NextRequest(url));
      assert.equal(response.status, 308);
      const target = new URL(response.headers.get("location")!);
      assert.equal(target.origin, url.origin);
      assert.equal(target.pathname, path);
      assert.equal(target.searchParams.has("category"), false);
      for (const name of ["q", "lat", "lon", "place"]) assert.equal(target.searchParams.get(name), url.searchParams.get(name));
      assert.equal(proxy(new NextRequest(target)).headers.get("location"), null);
    }
  });
}

test("category-only links redirect to clean URLs, remove duplicates and never affect listing links", () => {
  const origin = "https://theswapcommunity.com";
  for (const path of ["/", "/ads"]) {
    const response = proxy(new NextRequest(`${origin}${path}?category=Furniture&category=Clothes`));
    assert.equal(response.headers.get("location"), `${origin}${path}`);
  }
  assert.equal(proxy(new NextRequest(`${origin}/ads/example?category=Furniture`)).headers.get("location"), null);
  assert.equal(proxy(new NextRequest(`${origin}/ads?q=chair`)).headers.get("location"), null);
});

test("non-search pages and their subpages receive noindex headers without affecting public pages", async () => {
  const headers = await config.headers!();
  for (const path of NON_SEARCH_PAGE_ROOTS) {
    const entry = headers.find(rule => rule.source === `${path}/:path*`);
    assert(entry, path);
    assert(entry.headers.some(header => header.key.toLowerCase() === "x-robots-tag" && header.value.includes("noindex")));
  }
  assert(!headers.some(rule => rule.source === "/:path*" || rule.source === "/ads/:path*"));
});

test("production permits account and login recrawls to read noindex, while previews and APIs stay blocked", () => {
  const before = {NODE_ENV: process.env.NODE_ENV, APP_URL: process.env.APP_URL, SIMULATE: process.env.SIMULATE};
  try {
    Object.assign(process.env, {NODE_ENV: "production", APP_URL: "https://theswapcommunity.com", SIMULATE: ""});
    const production = robots();
    const rule = Array.isArray(production.rules) ? production.rules[0] : production.rules;
    assert.deepEqual(rule.disallow, ["/api/", "/ads/*/edit", "/admin", "/welcome", "/designs/"]);
    assert.equal(production.sitemap, "https://theswapcommunity.com/sitemap.xml");
    process.env.SIMULATE = "1";
    assert.deepEqual(robots().rules, {userAgent: "*", disallow: "/"});
  } finally {
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
