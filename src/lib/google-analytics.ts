import "server-only";
import { createHash } from "node:crypto";
import { JWT } from "google-auth-library";

export type AnalyticsDays = 7 | 30 | 90;
export function analyticsDays(value?: string): AnalyticsDays {
  return value === "7" ? 7 : value === "90" ? 90 : 30;
}

type Report = {
  rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[];
  metadata?: { timeZone?: string; subjectToThresholding?: boolean; samplingMetadatas?: unknown[]; dataLossFromOtherRow?: boolean };
};
type Batch = { reports: Report[] };
export type AnalyticsData = {
  totals: { activeUsers: number; newUsers: number; sessions: number; pageViews: number; engagementRate: number };
  daily: { date: string; users: number; views: number }[];
  pages: { label: string; value: number }[];
  sources: { label: string; value: number }[];
  devices: { label: string; value: number }[];
  timeZone: string;
  limited: boolean;
  fetchedAt: string;
};
export type AnalyticsResult =
  | { status: "setup" | "disabled" | "error"; message: string }
  | { status: "ready"; propertyId: string; data: AnalyticsData };

export function analyticsRequests(days: AnalyticsDays) {
  // Complete days only, interpreted by Google in the property's reporting time zone.
  const dateRanges = [{ startDate: `${days}daysAgo`, endDate: "yesterday" }];
  const metrics = (...names: string[]) => names.map(name => ({ name }));
  const ranked = (dimension: string, metric: string) => ({
    dateRanges, dimensions: [{ name: dimension }], metrics: metrics(metric),
    orderBys: [{ metric: { metricName: metric }, desc: true }], limit: "10",
  });
  return { requests: [
    { dateRanges, metrics: metrics("activeUsers", "newUsers", "sessions", "screenPageViews", "engagementRate") },
    { dateRanges, dimensions: [{ name: "date" }], metrics: metrics("activeUsers", "screenPageViews"), orderBys: [{ dimension: { dimensionName: "date" } }] },
    ranked("pagePath", "screenPageViews"),
    ranked("sessionDefaultChannelGroup", "sessions"),
    ranked("deviceCategory", "sessions"),
  ] };
}

export function parseAnalyticsReports(batch: Batch, days: AnalyticsDays): AnalyticsData {
  if (!Array.isArray(batch.reports) || batch.reports.length !== 5) throw new Error("Incomplete analytics response");
  const [totals, daily, pages, sources, devices] = batch.reports;
  const number = (value?: string) => {
    const parsed = Number(value ?? 0);
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error("Invalid analytics metric");
    return parsed;
  };
  const values = totals.rows?.[0]?.metricValues;
  const ranked = (report: Report) => (report.rows ?? []).map(row => ({
    label: row.dimensionValues?.[0]?.value || "(not set)", value: number(row.metricValues?.[0]?.value),
  }));
  const timeZone = totals.metadata?.timeZone || "UTC";
  // Fill missing dates so a day without traffic is shown as zero, including empty reports.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const day = new Date(`${today}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - days);
  const byDate = new Map((daily.rows ?? []).map(row => [row.dimensionValues?.[0]?.value, row]));
  const series = Array.from({ length: days }, () => {
    const date = day.toISOString().slice(0, 10);
    const row = byDate.get(date.replaceAll("-", ""));
    day.setUTCDate(day.getUTCDate() + 1);
    return { date, users: number(row?.metricValues?.[0]?.value), views: number(row?.metricValues?.[1]?.value) };
  });
  return {
    totals: { activeUsers: number(values?.[0]?.value), newUsers: number(values?.[1]?.value), sessions: number(values?.[2]?.value), pageViews: number(values?.[3]?.value), engagementRate: number(values?.[4]?.value) },
    daily: series, pages: ranked(pages), sources: ranked(sources), devices: ranked(devices), timeZone,
    limited: batch.reports.some(report => report.metadata?.subjectToThresholding || report.metadata?.samplingMetadatas?.length || report.metadata?.dataLossFromOtherRow),
    fetchedAt: new Date().toISOString(),
  };
}

// Three small process-local entries, shared only after the page's administrator check.
let credentialKey = "";
let client: JWT | undefined;
const cache = new Map<AnalyticsDays, { expires: number; result: Promise<AnalyticsResult> }>();

/** Call only after authorizing an administrator. Never send credentials or Google errors to the browser. */
export async function getGoogleAnalytics(days: AnalyticsDays): Promise<AnalyticsResult> {
  if (process.env.SIMULATE === "1") return { status: "disabled", message: "Google Analytics is disabled in simulate mode. Simulation activity is not sent to Google." };
  const propertyId = process.env.GA4_PROPERTY_ID?.trim();
  const email = process.env.GA4_CLIENT_EMAIL?.trim();
  const key = process.env.GA4_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (!propertyId || !email || !key) return { status: "setup", message: "Connect your Google Analytics 4 property to see website traffic here." };
  if (!/^\d+$/.test(propertyId)) return { status: "error", message: "The Google Analytics property ID must be numeric. Use the property ID, rather than the G- measurement ID." };
  const fingerprint = createHash("sha256").update(JSON.stringify([propertyId, email, key])).digest("hex");
  if (fingerprint !== credentialKey) {
    credentialKey = fingerprint;
    cache.clear();
    client = new JWT({ email, key, scopes: ["https://www.googleapis.com/auth/analytics.readonly"], transporterOptions: { timeout: 10_000, retry: false } });
  }
  const cached = cache.get(days);
  if (cached && cached.expires > Date.now()) return cached.result;
  const auth = client!;
  const result = (async (): Promise<AnalyticsResult> => {
    try {
      const response = await auth.request<Batch>({
        url: `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:batchRunReports`,
        method: "POST", data: analyticsRequests(days), timeout: 10_000, retry: false,
      });
      return { status: "ready", propertyId, data: parseAnalyticsReports(response.data, days) };
    } catch (error) {
      const code = (error as { response?: { status?: number } })?.response?.status;
      const message = code === 401 || code === 403
        ? "Google Analytics access was denied. Check the service account credentials, enable the Analytics Data API, and grant the service account Viewer access to this property."
        : code === 429 ? "Google Analytics is temporarily rate limited. Please try again shortly."
          : "Google Analytics could not be loaded. Check the property and service account settings, then try again shortly.";
      return { status: "error", message };
    }
  })();
  const entry = { expires: Date.now() + 5 * 60_000, result };
  cache.set(days, entry);
  // Briefly cache errors too, so refreshing does not hammer Google's quota.
  void result.then(value => { if (value.status !== "ready") entry.expires = Date.now() + 15_000; });
  return result;
}
