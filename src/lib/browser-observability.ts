import { onCLS, onFCP, onINP, onLCP, onTTFB } from "web-vitals";
import { apiRoute, controls, opaqueId, pageRoute, type BrowserEvent } from "./observability-schema";
import { targets } from "./observability-targets";

type Interaction = { traceId: string; spanId: string; pageId: string; page: BrowserEvent["page"]; time: number };
let enabled = false;
let sessionId = "";
let pageId = "";
let page = pageRoute("other");
let pageStarted = 0;
let active: Interaction | undefined;
let identity = "anonymous";
let queue: { event: BrowserEvent; identity: string }[] = [];
let sending = false;
let rawFetch: typeof fetch;
let navigation: { context: Interaction; started: number; target: BrowserEvent["page"] } | undefined;
let step: BrowserEvent["step"];
const id = (length = 32) => Array.from(crypto.getRandomValues(new Uint8Array(length / 2)), b => b.toString(16).padStart(2, "0")).join("");
const context = (): Interaction => ({ traceId: id(), spanId: id(16), pageId, page, time: Date.now() });
const inherited = (parent?: Interaction): Interaction => parent ? { ...parent, spanId: id(16), time: Date.now() } : context();

function enqueue(event: BrowserEvent) {
  if (!enabled || queue.length >= 200) return;
  queue.push({ event, identity });
  if (queue.length >= 30) void flush();
}
function record(kind: BrowserEvent["kind"], fields: Partial<BrowserEvent> = {}, current = context()) {
  enqueue({ ...current, kind, duration: 0, ...fields });
}
/** Flush pending events before an auth boundary so earlier activity retains its identity. */
export async function flush(unloading = false) {
  if (!enabled || !queue.length || sending && !unloading) return;
  const batchIdentity = queue[0].identity;
  let count = 0;
  while (count < Math.min(queue.length, 50) && queue[count].identity === batchIdentity) count++;
  const batch = queue.splice(0, count);
  const body = JSON.stringify({ sessionId, identity: batchIdentity, events: batch.map(item => item.event), installed: window.matchMedia("(display-mode: standalone)").matches, online: navigator.onLine });
  if (unloading) {
    try {
      if (navigator.sendBeacon("/api/telemetry", new Blob([body], { type: "application/json" }))) { if (queue.length) void flush(true); return; }
    } catch { /* Fall back to keepalive fetch. */ }
  }
  sending = true;
  try {
    const response = await rawFetch("/api/telemetry", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
    if (response.status >= 500 && !unloading) queue = [...batch, ...queue].slice(0, 200);
  } catch { if (!unloading) queue = [...batch, ...queue].slice(0, 200); }
  finally { sending = false; if (unloading && queue.length) void flush(true); }
}

function controlFor(element: Element): BrowserEvent["control"] {
  const label = element.closest("[data-observe]")?.getAttribute("data-observe");
  return controls.includes(label as typeof controls[number]) ? label as BrowserEvent["control"] : "unknown";
}
function targetFor(element: Element): BrowserEvent["target"] {
  const label = element.closest("[data-observe-target]")?.getAttribute("data-observe-target");
  return targets.includes(label as typeof targets[number]) ? label as BrowserEvent["target"] : undefined;
}
function interaction(event: Event) {
  const element = event.target instanceof Element ? event.target : null;
  if (!element) return;
  const target = event.type === "click" ? element.closest("button,a,[role=button],input[type=checkbox],input[type=radio]") : element;
  if (!target || target.hasAttribute("disabled")) return;
  const current = context();
  active = current;
  const kind = event.type === "submit" ? "ui.submit" : event.type === "change" ? "ui.change" : event.type === "invalid" ? "ui.invalid" : "ui.click";
  const started = performance.now();
  const control = controlFor(target), targetName = targetFor(target);
  // Capture each action through the next paint, plus its independently timed requests.
  const wizardStep = current.page === "/post" ? step : undefined;
  const recorded: BrowserEvent = { ...current, kind, control, target: targetName, step: wizardStep, duration: 0, outcome: kind === "ui.invalid" ? "rejected" : "observed" };
  // Enqueue synchronously: a plain OAuth link can unload before the next frame.
  enqueue(recorded);
  requestAnimationFrame(() => requestAnimationFrame(() => { recorded.duration = performance.now() - started; }));
  // An idle message poll or focus refresh must never inherit a previous click.
  setTimeout(() => { if (active === current) active = undefined; }, 0);
}

export function startBrowserObservability() {
  if (enabled || document.documentElement.dataset.observability !== "1") return;
  enabled = true;
  identity = document.documentElement.dataset.observationIdentity || "anonymous";
  rawFetch = window.fetch.bind(window);
  try {
    const saved = sessionStorage.getItem("swapcommunity-observation-session");
    sessionId = opaqueId(saved) ? saved : id();
    sessionStorage.setItem("swapcommunity-observation-session", sessionId);
  } catch { sessionId = id(); }
  pageId = id(); page = pageRoute(location.pathname); pageStarted = performance.now();
  for (const type of ["click", "submit", "change", "invalid"]) document.addEventListener(type, interaction, true);
  window.fetch = async (input, init) => {
    // Only same-origin application calls are observed. Do not touch streams,
    // credentials, headers, or trace propagation for external services.
    let url: URL;
    try { url = new URL(input instanceof Request ? input.url : String(input), location.href); }
    catch { return rawFetch(input, init); }
    const template = pageRoute(url.pathname);
    const route = url.origin === location.origin ? apiRoute(url.pathname) ?? (template !== "other" ? template : undefined) : undefined;
    if (!route || route === "/api/health") return rawFetch(input, init);
    if (/^\/api\/auth\/(?:login|signup|logout)$/.test(route)) void flush();
    const existingHeaders = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const parent = existingHeaders.has("next-router-prefetch") ? undefined : active;
    const current = inherited(parent);
    const started = performance.now();
    const headers = existingHeaders;
    headers.set("traceparent", `00-${current.traceId}-${current.spanId}-01`);
    headers.set("x-swap-session", sessionId); headers.set("x-swap-page", current.pageId); headers.set("x-swap-route", current.page);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    try {
      const response = await rawFetch(input, { ...init, headers });
      identity = response.headers.get("x-swap-observation") || identity;
      record("browser.request", { parentId: parent?.spanId, route, method, status: response.status, duration: performance.now() - started, outcome: response.status >= 500 ? "error" : response.status >= 400 ? "rejected" : "success" }, current);
      return response;
    } catch (error) {
      record("browser.request", { parentId: parent?.spanId, route, method, status: 0, duration: performance.now() - started, outcome: error instanceof Error && error.name === "AbortError" ? "aborted" : "error" }, current);
      throw error;
    }
  };
  const errorType = (value: unknown): BrowserEvent["errorType"] => value instanceof Error && ["Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError"].includes(value.name) ? value.name as BrowserEvent["errorType"] : "other";
  window.addEventListener("error", event => record(event.target instanceof Element && event.target !== document.documentElement ? "browser.resource_error" : "browser.error", { outcome: "error", errorType: errorType(event.error), control: event.target instanceof Element ? controlFor(event.target) : "unknown" }), true);
  window.addEventListener("unhandledrejection", event => record("browser.rejection", { outcome: "error", errorType: errorType(event.reason) }));
  window.addEventListener("online", () => record("browser.online"));
  window.addEventListener("offline", () => record("browser.offline", { outcome: "error" }));
  window.addEventListener("pagehide", () => { record("page.leave", { duration: performance.now() - pageStarted }); void flush(true); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void flush(true); });
  setInterval(() => { void flush(); }, 3000);

  // Web Vitals describe the document, not whichever SPA route is active when
  // the browser finally reports them. Preserve their original page identity.
  const documentContext = context();
  for (const observe of [onCLS, onFCP, onINP, onLCP, onTTFB]) observe(metric => {
    record("web.vital", { metric: metric.name, value: metric.value, rating: metric.rating }, inherited(documentContext));
  });
  const observed = new WeakMap<Element, string>();
  const observer = new MutationObserver(() => {
    for (const element of document.querySelectorAll('[role="alert"],[role="status"]')) {
      const content = element.textContent?.trim();
      if (!content || element.id === "__next-route-announcer__" || observed.get(element) === content) continue;
      observed.set(element, content);
      record("ui.feedback", { control: controlFor(element), target: targetFor(element), outcome: element.getAttribute("role") === "alert" ? "rejected" : "observed" });
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true });
}

export function observePage(path: string) {
  if (!enabled) return;
  const next = pageRoute(path);
  if (pageStarted && next !== page) {
    record("page.leave", { duration: performance.now() - pageStarted });
    pageId = id();
  }
  page = next; pageStarted = performance.now();
  if (navigation) {
    record("navigation", { duration: performance.now() - navigation.started, outcome: navigation.target === next ? "success" : "observed" }, navigation.context);
    navigation = undefined;
  }
  record("page.view");
}
export function observeNavigation(url: string) {
  if (!enabled) return;
  if (navigation) record("navigation", { duration: performance.now() - navigation.started, outcome: "aborted" }, navigation.context);
  navigation = { context: inherited(active), target: pageRoute(new URL(url, location.href).pathname), started: performance.now() };
}
export function observeWizardStep(value: NonNullable<BrowserEvent["step"]>) {
  step = value;
  if (enabled) record("wizard.step", { step: value });
}
export function locationObservation() {
  const current = inherited(active);
  const started = performance.now();
  return (outcome: BrowserEvent["outcome"]) => { if (enabled) record("device.location", { outcome, duration: performance.now() - started }, current); };
}
