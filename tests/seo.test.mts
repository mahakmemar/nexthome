import assert from "node:assert/strict";
import { test } from "node:test";
import { googleSiteVerification, localLandingMetadata, publicSeoSite, SEO_ORIGIN } from "../src/lib/seo";
import { localLandingPages } from "../src/content/local-landing-pages";

test("indexing is enabled only for the configured production origin", () => {
  const production = { NODE_ENV: "production" as const, APP_URL: SEO_ORIGIN };
  assert.equal(publicSeoSite(production), true);
  assert.equal(publicSeoSite({ ...production, APP_URL: SEO_ORIGIN + "/" }), true);
  for (const env of [
    {}, { ...production, NODE_ENV: "development" as const }, { ...production, SIMULATE: "1" },
    { ...production, APP_URL: "http://localhost:3000" }, { ...production, APP_URL: "https://omarchy.tail7e0158.ts.net" },
    { ...production, APP_URL: "https://theswapcommunity.com.example.invalid" }, { ...production, APP_URL: "not a URL" },
  ]) assert.equal(publicSeoSite(env), false);
});

test("Google ownership verification is omitted until a real token is configured", () => {
  assert.equal(googleSiteVerification(""), undefined);
  assert.equal(googleSiteVerification("actual_token-123"), "actual_token-123");
  assert.equal(googleSiteVerification(' <meta name="google-site-verification" content="token"> '), undefined);
});

test("local guides have distinct search metadata and production canonical URLs", () => {
  assert.equal(localLandingPages.length, 6);
  for (const key of ["slug", "title", "heading", "description"] as const) assert.equal(new Set(localLandingPages.map(page => page[key])).size, 6);
  for (const page of localLandingPages) {
    const metadata = localLandingMetadata(page);
    const url = `${SEO_ORIGIN}/${page.slug}`;
    assert.equal(metadata.alternates?.canonical, url);
    assert.equal(metadata.description, page.description);
  }
});
