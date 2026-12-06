import { observeNavigation, startBrowserObservability } from "./lib/browser-observability";

// Runs before hydration so the first actions and client failures are observed.
try { startBrowserObservability(); } catch { /* Monitoring must not prevent startup. */ }
export function onRouterTransitionStart(url: string) { observeNavigation(url); }
