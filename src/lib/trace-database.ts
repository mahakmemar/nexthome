import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { observationAttributes } from "@/lib/observation-context";

/** Record operation names and latency, never SQL, arguments, results or error text. */
export function traceDatabase<T>(model: string | undefined, operation: string, query: () => Promise<T>): Promise<T> {
  return trace.getTracer("swapcommunity.database").startActiveSpan(
    `prisma.${model ?? "database"}.${operation}`,
    {
      kind: SpanKind.CLIENT,
      attributes: {
        ...observationAttributes(),
        "db.system.name": "sqlite",
        "db.operation.name": operation,
        ...(model ? { "db.collection.name": model } : {}),
      },
    },
    async (span) => {
      try {
        return await query();
      } catch (error) {
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    },
  );
}
