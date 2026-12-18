import { AdminTable } from "@/components/AdminTable";
import Link from "next/link";
import { getGoogleAnalytics, type AnalyticsDays, type AnalyticsData } from "@/lib/google-analytics";

const number = (value: number) => value.toLocaleString("en-CA");
const card = "rounded-[var(--radius-card)] border border-brand-border bg-white p-4";

function Breakdown({ title, metric, rows }: { title: string; metric: string; rows: AnalyticsData["pages"] }) {
  const max = Math.max(1, ...rows.map(row => row.value));
  return <AdminTable title={title}>
    {rows.length ? <table className="w-full table-fixed text-sm">
      <caption className="sr-only">{title} by {metric.toLowerCase()}</caption>
      <thead><tr><th scope="col" className="pb-2 text-left font-medium text-neutral-500">{title === "Top pages" ? "Page" : title === "Traffic sources" ? "Channel" : "Device"}</th><th scope="col" className="w-24 pb-2 text-right font-medium text-neutral-500">{metric}</th></tr></thead>
      <tbody>{rows.map((row, index) => <tr key={`${index}-${row.label}`}>
        <th scope="row" className="break-all border-t border-brand-border py-3 pr-3 text-left font-medium">
          {row.label}<span aria-hidden="true" className="mt-1 block h-1 rounded bg-brand-navy/10"><span className="block h-full rounded bg-brand-navy" style={{ width: `${row.value / max * 100}%` }} /></span>
        </th>
        <td className="border-t border-brand-border py-3 text-right tabular-nums">{number(row.value)}</td>
      </tr>)}</tbody>
    </table> : <p className="text-sm text-neutral-500">No data for this period.</p>}
  </AdminTable>;
}

function Trend({ daily }: { daily: AnalyticsData["daily"] }) {
  const max = Math.max(1, ...daily.map(day => day.views));
  const points = daily.map((day, index) => `${24 + index / Math.max(1, daily.length - 1) * 752},${144 - day.views / max * 124}`).join(" ");
  return <div className={card}>
    <h3 className="text-lg font-bold">Daily page views</h3>
    <svg viewBox="0 0 800 168" role="img" aria-label={`Daily page views from ${daily[0].date} to ${daily.at(-1)!.date}. Values are available in the daily data table.`} className="mt-3 w-full text-brand-navy">
      <line x1="24" y1="144" x2="776" y2="144" stroke="currentColor" strokeOpacity="0.15" />
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      {daily.map((day, index) => <circle key={day.date} cx={24 + index / Math.max(1, daily.length - 1) * 752} cy={144 - day.views / max * 124} r="3" fill="currentColor"><title>{day.date}: {number(day.views)} page views</title></circle>)}
    </svg>
    <div className="flex justify-between text-xs text-neutral-500"><span>{daily[0].date}</span><span>Peak: {number(max === 1 && !daily.some(day => day.views) ? 0 : max)} views/day</span><span>{daily.at(-1)!.date}</span></div>
    <details data-admin-table className="mt-4 text-sm"><summary className="cursor-pointer font-semibold text-brand-blue">View daily data</summary>
      <div className="mt-3 max-h-64 overflow-auto"><table className="w-full text-left text-sm">
        <caption className="sr-only">Daily Google Analytics traffic</caption>
        <thead><tr><th scope="col" className="py-2">Date</th><th scope="col">Active users</th><th scope="col">Page views</th></tr></thead>
        <tbody>{daily.map(day => <tr key={day.date} className="border-t border-brand-border"><th scope="row" className="py-2 font-normal">{day.date}</th><td>{number(day.users)}</td><td>{number(day.views)}</td></tr>)}</tbody>
      </table></div>
    </details>
  </div>;
}

export async function GoogleAnalyticsDashboard({ days }: { days: AnalyticsDays }) {
  const result = await getGoogleAnalytics(days);
  if (result.status !== "ready") return <div className={`${card} space-y-3`}>
    <p role={result.status === "error" ? "alert" : undefined} className="text-sm text-neutral-700">{result.message}</p>
    {result.status === "setup" && <>
      <h3 className="font-semibold">Connect Google Analytics</h3>
      <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-neutral-600">
        <li>Website tracking is configured for measurement ID G-BCTXGYZPM4. Turn off Enhanced Measurement in that web stream; the app sends public page views itself.</li>
        <li>Find the numeric property ID in Google Analytics → Admin → Property details.</li>
        <li>Enable the Google Analytics Data API in Google Cloud and give a service account Viewer access to that Analytics property.</li>
        <li>Ask your server administrator to configure the property and service account credentials, then refresh this page.</li>
      </ol>
      <p className="text-sm"><a data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href="https://developers.google.com/analytics/devguides/reporting/data/v1/quickstart" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-blue underline">Google Analytics setup guide</a></p>
    </>}
  </div>;
  const { data, propertyId } = result;
  const totals = [
    ["Active users", number(data.totals.activeUsers)], ["New users", number(data.totals.newUsers)],
    ["Sessions", number(data.totals.sessions)], ["Page views", number(data.totals.pageViews)],
    ["Engagement rate", `${(data.totals.engagementRate * 100).toFixed(1)}%`],
  ];
  return <div className="space-y-4">
    <div className="flex flex-wrap justify-between gap-2 text-sm text-neutral-600">
      <p>Property {propertyId} · {data.timeZone} · Updated <time dateTime={data.fetchedAt}>{new Date(data.fetchedAt).toLocaleTimeString("en-CA", { timeZone: data.timeZone, hour: "2-digit", minute: "2-digit" })}</time></p>
      <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={`https://analytics.google.com/analytics/web/#/p${propertyId}/reports/intelligenthome`} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-blue underline">Open Google Analytics</Link>
    </div>
    <dl className="grid grid-cols-2 gap-3 desktop:grid-cols-5">{totals.map(([label, value]) => <div key={label} className={card}><dt className="text-sm text-neutral-600">{label}</dt><dd className="mt-2 font-display text-3xl font-extrabold text-brand-navy">{value}</dd></div>)}</dl>
    {data.totals.sessions === 0 && data.totals.pageViews === 0 && <p className="rounded-[var(--radius-card)] bg-brand-navy/5 p-4 text-sm text-neutral-700">Google Analytics is connected, but there is no traffic for this period. Check that the property&apos;s web stream is collecting visits. New data can take 24–48 hours to appear.</p>}
    {data.limited && <p className="text-sm text-neutral-600">Google has applied thresholds, sampling or reporting limits. Some traffic may be omitted or grouped.</p>}
    <Trend daily={data.daily} />
    <div className="grid gap-4 desktop:grid-cols-3"><Breakdown title="Top pages" metric="Page views" rows={data.pages} /><Breakdown title="Traffic sources" metric="Sessions" rows={data.sources} /><Breakdown title="Devices" metric="Sessions" rows={data.devices} /></div>
    <p className="text-xs leading-relaxed text-neutral-500">Reports cover the last {days} complete days through yesterday in the property&apos;s time zone and refresh at most every five minutes. Google Analytics can take 24–48 hours to process traffic. Active users, sessions and page views use Google&apos;s definitions and differ from the account and listing counts below. Daily active users cannot be added to get unique users for the whole period.</p>
  </div>;
}
