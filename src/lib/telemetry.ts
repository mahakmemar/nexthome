import { readFileSync } from "node:fs";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { BatchSpanProcessor, type ReadableSpan, type SpanExporter } from "@opentelemetry/sdk-trace-base";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { SpanKind, SpanStatusCode, TraceFlags } from "@opentelemetry/api";
import { observationAttributes } from "@/lib/observation-context";
import type { BrowserEvent } from "@/lib/observability-schema";

// Export timings and operation metadata only. Next.js spans can contain full URLs
// (including OAuth codes), exception text, and user supplied fetch parameters.
const safeAttributes = new Set([
  "http.method", "http.request.method", "http.status_code", "http.response.status_code",
  "http.route", "next.route", "next.span_type", "next.rsc", "next.page",
  "db.system.name", "db.namespace", "db.operation.name", "db.collection.name",
  "app.action", "app.outcome", "telemetry.source", "user.id", "user.authenticated",
  "session.id", "browser.page_id", "ui.page", "ui.control", "ui.target", "wizard.step",
  "web.vital.name", "web.vital.value", "web.vital.rating", "browser.device", "browser.name",
  "network.online", "app.installed", "error.type", "error.digest", "app.result_count",
  "push.provider", "push.delivered", "push.attempted", "push.configured",
  "notification.recipient_id",
  "ad.id", "rating.id", "auth.provider", "affected.user.id",
]);

export function sanitizeSpan(span: ReadableSpan): ReadableSpan {
  const attributes = Object.fromEntries(Object.entries(span.attributes).filter(([key]) => safeAttributes.has(key)));
  const route = attributes["http.route"] ?? attributes["next.route"];
  const operation = attributes["db.operation.name"];
  const name = typeof attributes["app.action"] === "string" ? attributes["app.action"] : operation
    ? `prisma.${attributes["db.collection.name"] ?? "database"}.${operation}`
    : `${attributes["next.span_type"] ?? "http.request"}${route ? ` ${route}` : ""}`;
  return {
    ...span, name, attributes, events: [], links: [],
    status: { code: span.status.code },
    spanContext: () => span.spanContext(),
  };
}

export function sanitizedExporter(exporter: SpanExporter): SpanExporter {
  return {
    export: (spans, callback) => exporter.export(spans.map(sanitizeSpan), callback),
    shutdown: () => exporter.shutdown(),
    forceFlush: () => exporter.forceFlush?.() ?? Promise.resolve(),
  };
}

const telemetryGlobal = globalThis as typeof globalThis & { __swapProcessor?: BatchSpanProcessor };
export function telemetryEnabled() { return !!telemetryGlobal.__swapProcessor; }

const resource = () => resourceFromAttributes({
  "service.name": process.env.OTEL_SERVICE_NAME || "swapcommunity",
  "deployment.environment.name": process.env.NODE_ENV || "development",
});
const hr = (milliseconds: number): [number, number] => [Math.floor(milliseconds / 1000), Math.round((milliseconds % 1000) * 1e6)];

/** Browser IDs are validated by the ingestion route. Keep their IDs so API spans
 * point to the actual interaction in Honeycomb's waterfall. */
export function browserSpan(event: BrowserEvent, attributes: Record<string, string | boolean>): ReadableSpan {
  return {
    name: event.kind, kind: SpanKind.INTERNAL,
    spanContext: () => ({ traceId: event.traceId, spanId: event.spanId, traceFlags: TraceFlags.SAMPLED }),
    ...(event.parentId ? { parentSpanContext: { traceId: event.traceId, spanId: event.parentId, traceFlags: TraceFlags.SAMPLED } } : {}),
    startTime: hr(event.time), endTime: hr(event.time + event.duration), duration: hr(event.duration),
    status: { code: event.outcome === "error" ? SpanStatusCode.ERROR : SpanStatusCode.UNSET },
    attributes: {
      ...attributes, "app.action": event.kind, "telemetry.source": "browser", "ui.page": event.page,
      "browser.page_id": event.pageId,
      ...(event.control ? { "ui.control": event.control } : {}),
      ...(event.target ? { "ui.target": event.target } : {}),
      ...(event.errorType ? { "error.type": event.errorType } : {}),
      ...(event.outcome ? { "app.outcome": event.outcome } : {}),
      ...(event.step ? { "wizard.step": event.step } : {}),
      ...(event.route ? { "http.route": event.route } : {}),
      ...(event.method ? { "http.request.method": event.method } : {}),
      ...(event.status !== undefined ? { "http.response.status_code": event.status } : {}),
      ...(event.metric ? { "web.vital.name": event.metric, "web.vital.value": event.value, "web.vital.rating": event.rating } : {}),
    },
    resource: resource(), instrumentationScope: { name: "swapcommunity.browser" },
    ended: true, events: [], links: [], droppedAttributesCount: 0, droppedEventsCount: 0, droppedLinksCount: 0,
  };
}
export function recordBrowserSpan(event: BrowserEvent, attributes: Record<string, string | boolean>) {
  telemetryGlobal.__swapProcessor?.onEnd(browserSpan(event, attributes));
}

export async function registerTelemetry() {
  if (telemetryEnabled() || process.env.OTEL_SDK_DISABLED === "true") return;
  let key = process.env.HONEYCOMB_API_KEY?.trim();
  if (!key && process.env.HONEYCOMB_API_KEY_FILE) {
    try {
      key = readFileSync(process.env.HONEYCOMB_API_KEY_FILE, "utf8").trim();
    } catch {
      console.warn("[telemetry] Unable to read Honeycomb key file; tracing disabled");
      return;
    }
  }
  if (!key) return;

  const { registerOTel } = await import("@vercel/otel");

  const exporter = sanitizedExporter(new OTLPTraceExporter({
    url: process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT || "https://api.honeycomb.io/v1/traces",
    headers: {
      "x-honeycomb-team": key,
      ...(process.env.HONEYCOMB_DATASET ? { "x-honeycomb-dataset": process.env.HONEYCOMB_DATASET } : {}),
    },
    timeoutMillis: 5000,
  }));
  const processor = new BatchSpanProcessor(exporter, {
    maxQueueSize: 2048, maxExportBatchSize: 256, scheduledDelayMillis: 5000, exportTimeoutMillis: 6000,
  });
  // @vercel/otel 2.3 treats any nonempty OTEL_SDK_DISABLED string as true.
  // Normalize the spec's explicit "false" during its synchronous startup.
  const disabled = process.env.OTEL_SDK_DISABLED;
  if (disabled === "false") delete process.env.OTEL_SDK_DISABLED;
  try { registerOTel({
    serviceName: process.env.OTEL_SERVICE_NAME || "swapcommunity",
    attributes: { "deployment.environment.name": process.env.NODE_ENV || "development" },
    spanProcessors: [{
      onStart: span => { span.setAttributes(observationAttributes()); },
      onEnd: span => processor.onEnd(span),
      forceFlush: () => processor.forceFlush(), shutdown: () => processor.shutdown(),
    }],
    propagators: ["tracecontext"],
    instrumentations: ["fetch"],
  }); } finally { if (disabled === "false") process.env.OTEL_SDK_DISABLED = disabled; }
  telemetryGlobal.__swapProcessor = processor;
  const shutdown = () => { void processor.shutdown().catch(() => {}); };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  process.once("beforeExit", shutdown);
}
