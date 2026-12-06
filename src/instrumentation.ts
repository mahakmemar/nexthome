// Keep Node-only startup work out of the Edge bundle.
import type { Instrumentation } from "next";
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerTelemetry } = await import("./lib/telemetry");
    await registerTelemetry();
    await import("./instrumentation-node");
  }
}

export const onRequestError: Instrumentation.onRequestError = async (error, _request, details) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { telemetryEnabled } = await import("./lib/telemetry");
  if (!telemetryEnabled()) return;
  const { observeOperation } = await import("./lib/observe-operation");
  const { SpanStatusCode } = await import("@opentelemetry/api");
  await observeOperation("server.error", {
    "http.route": details.routePath,
    "error.type": error instanceof Error && ["Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError"].includes(error.name) ? error.name : "other",
  }, async span => { span.setAttribute("app.outcome", "error"); span.setStatus({ code: SpanStatusCode.ERROR }); });
};
