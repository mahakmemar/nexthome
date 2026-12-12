import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { JWT } from "google-auth-library";
import { analyticsDays, analyticsRequests, getGoogleAnalytics, parseAnalyticsReports } from "../../src/lib/google-analytics";

const originalEnv = { ...process.env };
afterEach(() => {
  mock.restoreAll();
  for (const name of ["SIMULATE", "GA4_PROPERTY_ID", "GA4_CLIENT_EMAIL", "GA4_PRIVATE_KEY"]) {
    if (originalEnv[name] === undefined) delete process.env[name];
    else process.env[name] = originalEnv[name];
  }
});
function configure(propertyId: string) {
  delete process.env.SIMULATE;
  process.env.GA4_PROPERTY_ID = propertyId;
  process.env.GA4_CLIENT_EMAIL = "analytics@example.iam.gserviceaccount.com";
  process.env.GA4_PRIVATE_KEY = "private-key-never-returned";
}
const batch = () => ({ reports: [
  { rows: [{ metricValues: ["42", "30", "64", "120", "0.75"].map(value => ({ value })) }], metadata: { timeZone: "America/Vancouver" } },
  { rows: [] },
  { rows: [{ dimensionValues: [{ value: "/" }], metricValues: [{ value: "80" }] }] },
  { rows: [{ dimensionValues: [{ value: "Organic Search" }], metricValues: [{ value: "24" }] }] },
  { rows: [{ dimensionValues: [{ value: "mobile" }], metricValues: [{ value: "40" }] }] },
] });

test("date ranges are bounded, use complete days and fit one GA batch", () => {
  assert.equal(analyticsDays("7"), 7);
  assert.equal(analyticsDays("90"), 90);
  for (const input of [undefined, "30", "999999", "-7", "garbage"]) assert.equal(analyticsDays(input), 30);
  const { requests } = analyticsRequests(7);
  assert.equal(requests.length, 5);
  for (const request of requests) assert.deepEqual(request.dateRanges, [{ startDate: "7daysAgo", endDate: "yesterday" }]);
  assert.equal(requests[2].dimensions?.[0].name, "pagePath");
  assert.equal(requests[3].dimensions?.[0].name, "sessionDefaultChannelGroup");
});

test("reports preserve unique period totals and fill missing days with zero traffic", () => {
  const data = parseAnalyticsReports(batch(), 7);
  assert.deepEqual(data.totals, { activeUsers: 42, newUsers: 30, sessions: 64, pageViews: 120, engagementRate: 0.75 });
  assert.equal(data.daily.length, 7);
  assert.ok(data.daily.every(day => day.views === 0 && day.users === 0));
  const yesterday = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver" }).format(new Date())}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  assert.equal(data.daily.at(-1)?.date, yesterday.toISOString().slice(0, 10));
  assert.deepEqual(data.pages, [{ label: "/", value: 80 }]);
  assert.deepEqual(data.sources, [{ label: "Organic Search", value: 24 }]);
  assert.deepEqual(data.devices, [{ label: "mobile", value: 40 }]);
  assert.equal(data.timeZone, "America/Vancouver");
  assert.equal(data.limited, false);
});

test("empty GA reports remain valid, while incomplete reports and invalid metrics fail", () => {
  const empty = { reports: Array.from({ length: 5 }, () => ({})) };
  const data = parseAnalyticsReports(empty, 30);
  assert.equal(data.totals.activeUsers, 0);
  assert.equal(data.daily.length, 30);
  assert.deepEqual(data.pages, []);
  assert.throws(() => parseAnalyticsReports({ reports: [] }, 7));
  const invalid = batch();
  invalid.reports[0].rows[0].metricValues![0].value = "NaN";
  assert.throws(() => parseAnalyticsReports(invalid, 7));
});

test("daily data joins by date and reporting limits are disclosed", () => {
  const response = batch();
  const date = parseAnalyticsReports(response, 7).daily[2].date;
  response.reports[1] = { rows: [{ dimensionValues: [{ value: date.replaceAll("-", "") }], metricValues: [{ value: "4" }, { value: "8" }] }] };
  Object.assign(response.reports[0].metadata!, { subjectToThresholding: true });
  const data = parseAnalyticsReports(response, 7);
  assert.deepEqual(data.daily[2], { date, users: 4, views: 8 });
  assert.equal(data.limited, true);
});

test("unconfigured and simulation states never request Google", async () => {
  const request = mock.method(JWT.prototype, "request", async () => { throw new Error("Unexpected request"); });
  delete process.env.GA4_PROPERTY_ID;
  delete process.env.SIMULATE;
  assert.equal((await getGoogleAnalytics(30)).status, "setup");
  configure("1234");
  process.env.SIMULATE = "1";
  assert.equal((await getGoogleAnalytics(30)).status, "disabled");
  delete process.env.SIMULATE;
  process.env.GA4_PROPERTY_ID = "G-INVALID";
  assert.equal((await getGoogleAnalytics(30)).status, "error");
  assert.equal(request.mock.callCount(), 0);
});

test("authorized reports deduplicate requests, cache by range and reset on property changes", async () => {
  configure("10001");
  const request = mock.method(JWT.prototype, "request", async () => ({ data: batch() }));
  const [first, second] = await Promise.all([getGoogleAnalytics(7), getGoogleAnalytics(7)]);
  assert.equal(first.status, "ready");
  assert.deepEqual(first, second);
  assert.equal(request.mock.callCount(), 1);
  const options = request.mock.calls[0].arguments[0];
  assert.ok(options);
  assert.equal(options.url, "https://analyticsdata.googleapis.com/v1beta/properties/10001:batchRunReports");
  assert.deepEqual(options.data, analyticsRequests(7));
  assert.deepEqual((request.mock.calls[0].this as JWT).scopes, ["https://www.googleapis.com/auth/analytics.readonly"]);
  assert.equal(JSON.stringify(first).includes("private-key-never-returned"), false);
  await getGoogleAnalytics(30);
  assert.equal(request.mock.callCount(), 2);
  configure("10002");
  await getGoogleAnalytics(7);
  assert.equal(request.mock.callCount(), 3);
});

test("Google failures are contained and never expose upstream details or credentials", async () => {
  for (const [index, code] of [401, 403, 429, 500].entries()) {
    configure(String(20000 + index));
    mock.method(JWT.prototype, "request", async () => { throw { response: { status: code, data: "private-key-never-returned" } }; });
    const result = await getGoogleAnalytics(7);
    assert.equal(result.status, "error");
    assert.equal(JSON.stringify(result).includes("private-key-never-returned"), false);
    if (result.status === "error") assert.match(result.message, code === 401 || code === 403 ? /access was denied/ : code === 429 ? /rate limited/ : /could not be loaded/);
    mock.restoreAll();
  }
});
