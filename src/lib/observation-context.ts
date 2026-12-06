import { AsyncLocalStorage } from "node:async_hooks";
import { trace, type Attributes } from "@opentelemetry/api";

const observationGlobal = globalThis as typeof globalThis & { __swapObservationContext?: AsyncLocalStorage<Attributes> };
export const observationContext = observationGlobal.__swapObservationContext ??= new AsyncLocalStorage<Attributes>();
export function observationAttributes(): Attributes {
  return Object.fromEntries(Object.entries(observationContext.getStore() ?? {}).filter(([key]) => key !== "app.action" && key !== "http.route"));
}
export function identifyUser(userId: string) {
  const attributes = observationContext.getStore();
  if (attributes) { attributes["user.id"] = userId; attributes["user.authenticated"] = true; }
  trace.getActiveSpan()?.setAttributes({ "user.id": userId, "user.authenticated": true });
}
