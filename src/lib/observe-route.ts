import { SpanStatusCode, trace, type Attributes } from "@opentelemetry/api";
import { cookies, headers } from "next/headers";
import { observationIdentity, readToken } from "@/lib/session";
import { observationContext } from "@/lib/observation-context";
import { opaqueId, pageRoute } from "@/lib/observability-schema";
import { telemetryEnabled } from "@/lib/telemetry";

export function observeRoute<Args extends unknown[]>(action: string, route: string, handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    if (!telemetryEnabled()) return handler(...args);
    const incoming = await headers();
    const token = (await cookies()).get("session")?.value;
    let userId: string | null = null;
    try { userId = token ? readToken(token) : null; } catch { /* Auth configuration is handled by the actual route. */ }
    const session = incoming.get("x-swap-session");
    const page = incoming.get("x-swap-page");
    const attributes: Attributes = {
      "app.action": action, "http.route": route, "telemetry.source": "server",
      "user.id": userId ?? "anonymous", "user.authenticated": !!userId,
      ...(opaqueId(session) ? { "session.id": session } : {}),
      ...(opaqueId(page) ? { "browser.page_id": page } : {}),
      "ui.page": pageRoute(incoming.get("x-swap-route") ?? "other"),
    };
    if (args[1] && typeof args[1] === "object" && "params" in args[1]) {
      const params = await args[1].params as Record<string, unknown>;
      if (typeof params?.id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(params.id)) attributes[route.startsWith("/api/ratings/") ? "rating.id" : "ad.id"] = params.id;
      if (params?.provider === "google" || params?.provider === "facebook") attributes["auth.provider"] = params.provider;
    }
    return observationContext.run(attributes, () => trace.getTracer("swapcommunity.actions").startActiveSpan(action, { attributes }, async span => {
      try {
        const response = await handler(...args);
        span.setAttributes({ ...attributes, "http.response.status_code": response.status, "app.outcome": response.status >= 500 ? "error" : response.status >= 400 ? "rejected" : "success" });
        if (response.status >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
        const accountId = attributes["user.id"];
        const nextUser = action === "auth.logout" && response.ok ? null : typeof accountId === "string" && accountId !== "anonymous" ? accountId : null;
        response.headers.set("x-swap-trace-id", span.spanContext().traceId);
        response.headers.set("x-swap-observation", observationIdentity(nextUser));
        response.headers.set("Cache-Control", "private, no-store");
        return response;
      } catch (error) {
        span.setAttributes({ ...attributes, "app.outcome": "error" });
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally { span.end(); }
    }));
  };
}
