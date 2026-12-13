import assert from "node:assert/strict";
import { test } from "node:test";
import { analyticsHost, analyticsPage, analyticsReferrer, trackingMeasurementId } from "../src/lib/analytics-tracking";

test("the supplied measurement ID is enabled only in production outside simulate mode", () => {
  assert.equal(trackingMeasurementId({ NODE_ENV: "production" }), "G-BCTXGYZPM4");
  assert.equal(trackingMeasurementId({ NODE_ENV: "production", GA4_MEASUREMENT_ID: "G-BCTXGYZPM4" }), "G-BCTXGYZPM4");
  assert.equal(trackingMeasurementId({ NODE_ENV: "development" }), null);
  assert.equal(trackingMeasurementId({ NODE_ENV: "test" }), null);
  assert.equal(trackingMeasurementId({ NODE_ENV: "production", SIMULATE: "1" }), null);
  assert.equal(trackingMeasurementId({ NODE_ENV: "production", GA4_MEASUREMENT_ID: "" }), null);
  assert.equal(trackingMeasurementId({ NODE_ENV: "production", GA4_MEASUREMENT_ID: "123456" }), null);
  assert.equal(trackingMeasurementId({ NODE_ENV: "production", GA4_MEASUREMENT_ID: 'G-BAD\"<script>' }), null);
  assert.equal(trackingMeasurementId({ NODE_ENV: "production", GA4_MEASUREMENT_ID: "G-OVERRIDE" }), "G-OVERRIDE");
});

test("only the actual website hosts collect visitor traffic", () => {
  for (const host of ["theswapcommunity.com", "www.theswapcommunity.com"]) assert.equal(analyticsHost(host), true);
  for (const host of ["localhost", "127.0.0.1", "100.64.210.55", "preview.theswapcommunity.com", "theswapcommunity.com.evil.test"]) assert.equal(analyticsHost(host), false);
});

test("page measurement is limited to public paths and generic titles", () => {
  assert.deepEqual(analyticsPage("/ads/public-ad"), { path: "/ads/public-ad", title: "Listing | SwapCommunity" });
  for (const path of ["/", "/ads", "/privacy"]) assert.ok(analyticsPage(path));
  for (const path of ["/admin", "/account", "/account/password", "/login", "/signup", "/reset-password", "/forgot-password", "/post", "/my-ads", "/ads/ad/edit", "/api/auth/google/callback", "/sim", "/unknown"]) assert.equal(analyticsPage(path), null);
});

test("referrers cannot disclose searches, passwords, private routes or external URL contents", () => {
  assert.equal(analyticsReferrer("https://theswapcommunity.com/ads?search=person@example.test#address"), "https://theswapcommunity.com/ads");
  assert.equal(analyticsReferrer("https://theswapcommunity.com/reset-password?token=secret"), "");
  assert.equal(analyticsReferrer("https://theswapcommunity.com/admin?q=private@example.test"), "");
  assert.equal(analyticsReferrer("https://search.example.test/private/path?q=email#secret"), "https://search.example.test");
  for (const input of ["", "not a URL", "javascript:alert(1)", "file:///private"]) assert.equal(analyticsReferrer(input), "");
});
