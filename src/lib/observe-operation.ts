import { SpanStatusCode, trace, type Attributes, type Span } from "@opentelemetry/api";
import { observationAttributes } from "@/lib/observation-context";

export function observeOperation<T>(action: string, attributes: Attributes, operation: (span: Span) => Promise<T>): Promise<T> {
  return trace.getTracer("swapcommunity.operations").startActiveSpan(action, {
    attributes: { ...observationAttributes(), ...attributes, "app.action": action, "telemetry.source": "server" },
  }, async span => {
    try { return await operation(span); }
    catch (error) { span.setAttribute("app.outcome", "error"); span.setStatus({ code: SpanStatusCode.ERROR }); throw error; }
    finally { span.end(); }
  });
}
