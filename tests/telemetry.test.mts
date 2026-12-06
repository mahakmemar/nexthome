import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { trace } from "@opentelemetry/api";
import { registerOTel } from "@vercel/otel";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { SimpleSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { sanitizedExporter } from "../src/lib/telemetry";
import { traceDatabase } from "../src/lib/trace-database";

test("OTLP exports linked request/database timings without sensitive data", async () => {
  const payloads: string[] = [];
  const keys: (string | string[] | undefined)[] = [];
  const server = createServer(async (request, response) => {
    keys.push(request.headers["x-honeycomb-team"]);
    let body = "";
    for await (const chunk of request) body += chunk;
    payloads.push(body);
    response.writeHead(200, { "content-type": "application/json" });
    response.end("{}");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address === "object");
  const processor = new SimpleSpanProcessor(sanitizedExporter(new OTLPTraceExporter({
    url: `http://127.0.0.1:${address.port}/v1/traces`,
    headers: { "x-honeycomb-team": "test-ingest-key" },
  })));
  try {
    registerOTel({
      serviceName: "swapcommunity-test", spanProcessors: [processor],
      instrumentations: [], propagators: ["tracecontext"],
    });
    const failure = new Error("private SQL with password=secret-password");
    let rootId = "";
    await trace.getTracer("test").startActiveSpan("GET /reset-password?token=secret-token", async (root) => {
      rootId = root.spanContext().spanId;
      root.setAttributes({
        "http.route": "/reset-password", "http.method": "GET", "http.status_code": 200,
        "http.url": "https://example.com/reset-password?token=secret-token",
        "http.request.header.cookie": "secret-cookie",
        "db.statement": "secret-query", "user.email": "private@example.com",
      });
      root.recordException(failure);
      assert.equal(await traceDatabase("Ad", "findMany", async () => 42), 42);
      await assert.rejects(traceDatabase("User", "create", async () => { throw failure; }), (error) => error === failure);
      root.end();
    });
    await processor.forceFlush();
    assert(payloads.length > 0);
    assert(keys.every((key) => key === "test-ingest-key"));
    const output = payloads.join("\n");
    for (const secret of ["secret-token", "secret-password", "secret-cookie", "secret-query", "private@example.com", "test-ingest-key"]) {
      assert(!output.includes(secret), `${secret} must not appear in telemetry`);
    }
    const spans = payloads.flatMap((body) => JSON.parse(body).resourceSpans.flatMap((resource: { scopeSpans: { spans: Record<string, unknown>[] }[] }) => resource.scopeSpans.flatMap((scope) => scope.spans)));
    const database = spans.filter((span) => String(span.name).startsWith("prisma."));
    assert.equal(database.length, 2);
    assert(database.every((span) => span.parentSpanId === rootId));
    assert.equal(new Set(spans.map((span) => span.traceId)).size, 1);
    assert(database.some((span) => span.name === "prisma.User.create" && (span.status as { code: number }).code === 2));
    assert(spans.every((span) => BigInt(span.endTimeUnixNano as string) >= BigInt(span.startTimeUnixNano as string)));
  } finally {
    await processor.shutdown();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
