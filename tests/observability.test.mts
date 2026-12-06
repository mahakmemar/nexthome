import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { browserBatch, apiRoute, pageRoute, controls } from "../src/lib/observability-schema";
import { targets } from "../src/lib/observability-targets";
import { browserSpan, sanitizeSpan } from "../src/lib/telemetry";
import { observationIdentity, readPayload, readToken } from "../src/lib/session";
import { observationAttributes, observationContext } from "../src/lib/observation-context";

const now = Date.now();
const event = { kind: "ui.submit", traceId: "1".repeat(32), spanId: "2".repeat(16), pageId: "3".repeat(32), page: "/login", time: now, duration: 20, control: "LoginForm", target: "LoginForm.handleSubmit.2", outcome: "observed" };

test("browser events preserve journey IDs and accept only the closed diagnostic vocabulary", () => {
  const batch = browserBatch({ sessionId: "4".repeat(32), userId: "forged-user", events: [{ ...event, password: "secret", email: "private@example.com", message: "private message", target: "private target", route: "/api/auth/google/callback?code=secret" }] }, now);
  assert(batch);
  const serialized = JSON.stringify(batch);
  for (const privateValue of ["forged-user", "secret", "private@example.com", "private message", "private target"]) assert(!serialized.includes(privateValue));
  assert.equal(batch.events[0].route, "/api/auth/[provider]/callback");
  assert.equal(batch.events[0].target, undefined);
  assert.equal(batch.events[0].traceId, event.traceId);
});

test("invalid, oversized and stale browser events are rejected", () => {
  for (const patch of [{ kind: "private event" }, { traceId: "0".repeat(32) }, { spanId: "bad" }, { page: "/reset-password?token=secret" }, { duration: -1 }, { duration: Infinity }, { time: now - 90_000_000 }, { parentId: "bad" }]) {
    assert.equal(browserBatch({ sessionId: "4".repeat(32), events: [{ ...event, ...patch }] }, now), null);
  }
  assert.equal(browserBatch({ sessionId: "4".repeat(32), events: Array(51).fill(event) }, now), null);
  assert.equal(apiRoute("/api/ads/private-id/messages?body=secret"), "/api/ads/[id]/messages");
  assert.equal(pageRoute("/ads/private-id?address=secret"), "/ads/[id]");
  assert.equal(apiRoute("https://external.test/secret"), undefined);
});

test("browser span IDs and authenticated server identity survive sanitization", () => {
  const validated = browserBatch({ sessionId: "4".repeat(32), events: [{ ...event, parentId: "5".repeat(16) }] }, now)!;
  const span = sanitizeSpan(browserSpan(validated.events[0], { "user.id": "account-123", "session.id": validated.sessionId, "user.authenticated": true }));
  assert.equal(span.name, "ui.submit");
  assert.equal(span.spanContext().spanId, event.spanId);
  assert.equal(span.parentSpanContext?.spanId, "5".repeat(16));
  assert.equal(span.attributes["user.id"], "account-123");
  assert.equal(span.attributes["ui.target"], event.target);
  assert.equal(span.attributes["session.id"], validated.sessionId);
});

test("diagnostic identity is signed and cannot be used as a login session", () => {
  process.env.SESSION_SECRET = "test-observation-identity-secret-at-least-32-characters";
  const identity = observationIdentity("account-123");
  assert.equal(readPayload<{ userId: string }>(identity)?.userId, "account-123");
  assert.equal(readPayload(`x${identity}`), null);
  assert.equal(readToken(identity), null);
  assert.equal(observationIdentity(null), "anonymous");
});

test("concurrent requests keep their user and session attributes isolated", async () => {
  const results = await Promise.all(["one", "two"].map((id, index) => observationContext.run({ "user.id": id, "session.id": `visit-${id}`, "app.action": "private-parent-action" }, async () => {
    await new Promise(resolve => setTimeout(resolve, index ? 1 : 10));
    return observationAttributes();
  })));
  assert.deepEqual(results, [{ "user.id": "one", "session.id": "visit-one" }, { "user.id": "two", "session.id": "visit-two" }]);
  assert.deepEqual(observationAttributes(), {});
});

function files(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)]);
}

test("production action routes and interactive controls remain instrumented", () => {
  for (const file of files("src/app/api").filter(path => path.endsWith("route.ts") && !/\/(sim|telemetry|health)\//.test(path))) {
    const source = readFileSync(file, "utf8");
    assert(source.includes("observeRoute("), `${file} needs an action span`);
  }
  for (const file of [...files("src/components"), ...files("src/app")].filter(path => path.endsWith(".tsx"))) {
    const source = readFileSync(file, "utf8");
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function visit(node: ts.Node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(ast);
        const handlers = node.attributes.properties.some(property => ts.isJsxAttribute(property) && ["onClick", "onChange", "onSubmit"].includes(property.name.getText(ast)));
        if (["button", "a", "Link", "form", "select", "input", "textarea"].includes(tag) || /^[a-z]/.test(tag) && handlers) {
          const attr = (name: string) => node.attributes.properties.find(property => ts.isJsxAttribute(property) && property.name.getText(ast) === name) as ts.JsxAttribute | undefined;
          const control = attr("data-observe")?.initializer;
          const target = attr("data-observe-target")?.initializer;
          assert(control && ts.isStringLiteral(control) && (controls as readonly string[]).includes(control.text), `${file}: ${tag} needs a registered control`);
          assert(target && ts.isStringLiteral(target) && (targets as readonly string[]).includes(target.text), `${file}: ${tag} needs a registered target`);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
});
