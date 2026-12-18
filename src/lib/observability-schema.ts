// Shared, closed vocabulary. Never derive event labels from rendered text or input values.
import { targets } from "./observability-targets";
export const browserKinds = ["ui.click", "ui.submit", "ui.change", "ui.invalid", "ui.feedback", "page.view", "page.leave", "navigation", "browser.request", "browser.error", "browser.rejection", "browser.resource_error", "browser.online", "browser.offline", "web.vital", "wizard.step", "device.location"] as const;
export const controls = [
  "HomeHeader", "LocalLanding",
  "unknown", "navigation", "AdminRemoveAd", "GuestAdEditor", "WelcomeAds", "WelcomeLinkActions", "WelcomeSignIn", "AdminWelcomeInvites", "ShareCommunityBar", "HomeBrowse", "AuthForm", "EmailLinkSignIn", "CameraCapture", "LoginForm", "SignupForm", "ForgotPasswordForm", "ResetPasswordForm", "ChangePasswordForm",
  "PickUpButton", "OnTheWayButton", "CancelSpotButton", "MessagesSection", "LogoutButton", "RateBuyerForm", "DismissibleNotice",
  "PhotoCarousel", "LocationSearch", "AddressAutocomplete", "HorizontalScroller", "ThemeSwitcher", "ClaimSection", "PickupDay",
  "PwaProvider", "AppSettingsButton", "AdCard", "BottomNav", "TopNav", "OAuthButtons", "PostWizardPage",
  "StepHeader", "Continue", "TimeSlotsStep", "PhotosStep", "PublishStep", "CategoryStep", "SubCategoryStep",
  "SavedAdDraft", "BatchPostWizard", "PostingSignInNotice", "PostModeSwitcher",
  "DetailsStep", "LocationDetailsStep", "PriceStep", "PasswordField", "SimPanel", "SellerTimesSection", "MarketplaceShare", "FacebookShare", "AdminDashboard", "SellerAdActions", "AdEditor", "AdWaitlist", "AvailabilityAlerts",
] as const;
export const steps = ["category", "time-slots", "address", "location-details", "details", "photos", "prohibited", "price", "publish"] as const;
export const outcomes = ["success", "rejected", "error", "aborted", "started", "observed", "timeout", "denied", "unsupported"] as const;
export const metrics = ["CLS", "INP", "LCP", "FCP", "TTFB"] as const;
export const pages = ["/give-away-vancouver", "/sell-used-items-vancouver", "/free-stuff-north-vancouver", "/give-away-furniture-vancouver", "/sell-furniture-vancouver", "/give-away-west-vancouver", "/", "/ads", "/ads/[id]", "/ads/[id]/edit", "/my-ads", "/post", "/post/several", "/post/drafts/[id]", "/welcome", "/welcome/edit/[id]", "/admin/welcome", "/account", "/account/password", "/admin", "/login", "/signup", "/forgot-password", "/reset-password", "/email-sign-in", "/privacy", "/sim", "other"] as const;
export type BrowserEvent = {
  kind: typeof browserKinds[number]; traceId: string; spanId: string; parentId?: string;
  pageId: string; page: typeof pages[number]; time: number; duration: number;
  control?: typeof controls[number]; outcome?: typeof outcomes[number]; route?: string;
  status?: number; method?: string; metric?: typeof metrics[number]; value?: number;
  step?: typeof steps[number]; rating?: "good" | "needs-improvement" | "poor";
  target?: typeof targets[number]; errorType?: "Error" | "TypeError" | "RangeError" | "ReferenceError" | "SyntaxError" | "other";
};
export function opaqueId(value: unknown, length = 32): value is string {
  return typeof value === "string" && new RegExp(`^[a-f0-9]{${length}}$`).test(value) && !/^0+$/.test(value);
}
export function pageRoute(path: string): typeof pages[number] {
  const clean = path.split(/[?#]/)[0];
  if ((pages as readonly string[]).includes(clean)) return clean as typeof pages[number];
  if (/^\/welcome\/edit\/[^/]+\/?$/.test(clean)) return "/welcome/edit/[id]";
  if (/^\/post\/drafts\/[^/]+\/?$/.test(clean)) return "/post/drafts/[id]";
  if (/^\/ads\/[^/]+\/edit\/?$/.test(clean)) return "/ads/[id]/edit";
  return /^\/ads\/[^/]+\/?$/.test(clean) ? "/ads/[id]" : "other";
}
export function apiRoute(path: string): string | undefined {
  const clean = path.split(/[?#]/)[0];
  if (["/api/admin/welcome-invites", "/api/welcome", "/api/welcome/publish"].includes(clean)) return clean;
  if (/^\/api\/admin\/ads\/[^/]+$/.test(clean)) return "/api/admin/ads/[id]";
  if (clean === "/api/ad-drafts") return clean;
  if (/^\/api\/ad-drafts\/[^/]+$/.test(clean)) return "/api/ad-drafts/[id]";
  if (clean === "/api/pickup-funnel") return clean;
  if (clean === "/api/ads/describe") return clean;
  if (/^\/api\/ads\/[^/]+(?:\/(?:pick-up|cancel|on-the-way|complete|rate|messages|view|relist|waitlist))?$/.test(clean)) return clean.replace(/^\/api\/ads\/[^/]+/, "/api/ads/[id]");
  if (/^\/api\/ratings\/[^/]+\/correct$/.test(clean)) return "/api/ratings/[id]/correct";
  if (/^\/api\/ratings\/[^/]+\/dismiss$/.test(clean)) return "/api/ratings/[id]/dismiss";
  if (/^\/api\/auth\/(google|facebook)\/(start|callback|connect)$/.test(clean)) return clean.replace(/\/(google|facebook)\//, "/[provider]/");
  if (/^\/api\/(ads|uploads|notifications|availability-alerts|health|geocode(?:\/reverse)?|auth\/(?:check-email|email-code(?:\/verify)?|email-link(?:\/verify)?|login|logout|signup|signup-pickup|signup-post|forgot-password|reset-password|change-password)|jobs\/release-missed|sim\/(?:clock|state|rules|jobs|outbox|scenario|login-as))$/.test(clean)) return clean;
}
const member = (values: readonly string[], value: unknown) => typeof value === "string" && values.includes(value);
/** Validate and reconstruct instead of forwarding arbitrary browser attributes. */
export function browserBatch(input: unknown, now = Date.now()): { sessionId: string; events: BrowserEvent[]; installed: boolean; online: boolean; identity?: string } | null {
  if (!input || typeof input !== "object") return null;
  const body = input as Record<string, unknown>;
  if (body.identity !== undefined && (typeof body.identity !== "string" || body.identity.length > 2048)) return null;
  if (!opaqueId(body.sessionId) || !Array.isArray(body.events) || body.events.length < 1 || body.events.length > 50) return null;
  const events: BrowserEvent[] = [];
  for (const raw of body.events) {
    if (!raw || typeof raw !== "object") return null;
    const e = raw as Record<string, unknown>;
    if (!member(browserKinds, e.kind) || !member(pages, e.page) || !opaqueId(e.traceId) || !opaqueId(e.spanId, 16) || !opaqueId(e.pageId) ||
      e.parentId !== undefined && !opaqueId(e.parentId, 16) || typeof e.time !== "number" || !Number.isFinite(e.time) || Math.abs(now - e.time) > 86_400_000 ||
      typeof e.duration !== "number" || !Number.isFinite(e.duration) || e.duration < 0 || e.duration > 86_400_000) return null;
    const event = { kind: e.kind, traceId: e.traceId, spanId: e.spanId, pageId: e.pageId, page: e.page, time: e.time, duration: e.duration } as BrowserEvent;
    if (e.parentId) event.parentId = e.parentId as string;
    if (member(controls, e.control)) event.control = e.control as BrowserEvent["control"];
    if (member(targets, e.target)) event.target = e.target as BrowserEvent["target"];
    if (member(["Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError", "other"], e.errorType)) event.errorType = e.errorType as BrowserEvent["errorType"];
    if (member(outcomes, e.outcome)) event.outcome = e.outcome as BrowserEvent["outcome"];
    if (member(steps, e.step)) event.step = e.step as BrowserEvent["step"];
    if (member(metrics, e.metric) && typeof e.value === "number" && Number.isFinite(e.value) && e.value >= 0 && e.value <= 86_400_000) { event.metric = e.metric as BrowserEvent["metric"]; event.value = e.value; }
    if (member(["good", "needs-improvement", "poor"], e.rating)) event.rating = e.rating as BrowserEvent["rating"];
    if (typeof e.route === "string") event.route = apiRoute(e.route) ?? (pageRoute(e.route) !== "other" ? pageRoute(e.route) : undefined);
    if (Number.isInteger(e.status) && Number(e.status) >= 0 && Number(e.status) <= 599) event.status = Number(e.status);
    if (member(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"], e.method)) event.method = e.method as string;
    events.push(event);
  }
  return { sessionId: body.sessionId, events, installed: body.installed === true, online: body.online !== false, ...(typeof body.identity === "string" ? { identity: body.identity } : {}) };
}
