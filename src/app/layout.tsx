import { UnreadMessagesProvider } from "@/components/UnreadMessages";
import { APP_TIME_ZONE } from "@/lib/slots";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans, Geist_Mono } from "next/font/google";
import "./globals.css";
import { BottomNav } from "@/components/BottomNav";
import { TopNav } from "@/components/TopNav";
import { ShareCommunityBar } from "@/components/ShareCommunityBar";
import { connection } from "next/server";
import { getClock, isSimulate, simNow } from "@/lib/sim/state";
import { PwaProvider } from "@/components/PwaProvider";
import { getSessionUser, observationIdentity } from "@/lib/session";
import { telemetryEnabled } from "@/lib/telemetry";
import { ExperienceObserver } from "@/components/ExperienceObserver";
import { AvailabilityAlerts } from "@/components/AvailabilityAlerts";
import { GoogleAnalyticsTracking } from "@/components/GoogleAnalyticsTracking";
import { trackingMeasurementId } from "@/lib/analytics-tracking";
import { googleSiteVerification, publicSeoSite, SEO_ORIGIN } from "@/lib/seo";

const APPEARANCE_INIT_SCRIPT = `
  try {
    var t = window.localStorage.getItem("theme");
    if (t) document.documentElement.setAttribute("data-theme", t);
  } catch (e) {}
  try {
    var app = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    document.documentElement.setAttribute("data-layout", app ? "app" : "browser");
  } catch (e) {}
`;

// Headings, prices and the wordmark.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

// Everything else.
const instrument = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(SEO_ORIGIN),
    verification: { google: googleSiteVerification() },
    ...(!publicSeoSite() ? { robots: { index: false, follow: false } } : {}),
    title: "SwapCommunity",
    description: "SwapCommunity: give away and pick up items in your community.",
    appleWebApp: { capable: true, title: "SwapCommunity", statusBarStyle: "default" },
    icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  };
}

export const viewport: Viewport = { themeColor: "#0f4c52", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Always render per request. Whether simulate mode is on is only known when the server runs,
  // not at build time, so a page pre-rendered during the build (such as /post) would otherwise
  // miss the simulated clock and the banner. Every other page is already per request anyway.
  await connection();

  // Simulate mode: give the browser the simulated clock, and show a banner so nobody mistakes
  // a simulated session for real data.
  let simClock: string | null = null;
  let simBanner: string | null = null;
  if (isSimulate()) {
    const clock = getClock();
    simClock = clock ? JSON.stringify(clock) : null;
    const speed = clock ? (clock.speed === 0 ? "frozen" : `x${clock.speed}`) : "real time";
    simBanner = `SIMULATE · ${simNow().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: APP_TIME_ZONE })} · ${speed}`;
  }

  const user = await getSessionUser();
  const measurementId = trackingMeasurementId({ NODE_ENV: process.env.NODE_ENV, SIMULATE: process.env.SIMULATE, GA4_MEASUREMENT_ID: process.env.GA4_MEASUREMENT_ID });

  return (
    <html
      lang="en"
      data-layout="browser"
      data-observability={telemetryEnabled() ? "1" : "0"}
      data-observation-identity={telemetryEnabled() ? observationIdentity(user?.id ?? null) : undefined}
      className={`${bricolage.variable} ${instrument.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_INIT_SCRIPT }} />
        {simClock && (
          <script dangerouslySetInnerHTML={{ __html: `window.__SIM_CLOCK = ${simClock};` }} />
        )}
      </head>
      <body className="min-h-full">
        <ExperienceObserver />
        {measurementId && <GoogleAnalyticsTracking measurementId={measurementId} />}
        {simBanner && (
          <a data-observe="navigation" data-observe-target="layout.navigate.1"
            href="/sim"
            data-testid="sim-banner"
            className="block bg-amber-400 py-1 pl-3 pr-28 text-left text-xs font-bold text-black underline-offset-2 hover:underline"
          >
            {simBanner} · open controls
          </a>
        )}
        <div className="app-shell flex min-h-screen flex-col">
          <ShareCommunityBar />
          <PwaProvider accountId={user?.id ?? null}>
          <UnreadMessagesProvider key={user?.id ?? "anonymous"} userId={user?.id ?? null}>
          <TopNav />
          {user && <AvailabilityAlerts key={user.id} />}
          <div className="flex-1 pb-2">
            {children}
          </div>
          <BottomNav />
          </UnreadMessagesProvider>
          </PwaProvider>
        </div>
      </body>
    </html>
  );
}
