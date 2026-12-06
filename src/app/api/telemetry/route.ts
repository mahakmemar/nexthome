import { cookies } from "next/headers";
import { readPayload, readToken } from "@/lib/session";
import { browserBatch } from "@/lib/observability-schema";
import { recordBrowserSpan, telemetryEnabled } from "@/lib/telemetry";

export const runtime = "nodejs";
const limits = new Map<string, { count: number; until: number }>();
function allowed(key: string, count: number) {
  const now = Date.now();
  if (limits.size >= 10000) for (const [id, limit] of limits) if (limit.until < now) limits.delete(id);
  const existing = limits.get(key);
  if (!existing && limits.size >= 10000) return false;
  const limit = existing && existing.until > now ? existing : { count: 0, until: now + 60000 };
  limit.count += count; limits.set(key, limit);
  return limit.count <= 1200;
}

export async function POST(request: Request) {
  const expected = new URL(process.env.APP_URL || request.url).origin;
  if (request.headers.get("origin") !== expected) return new Response(null, { status: 403 });
  if (!telemetryEnabled()) return new Response(null, { status: 204 });
  if (Number(request.headers.get("content-length")) > 48000) return new Response(null, { status: 413 });
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  let size = 0;
  let text = "";
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 48000) { await reader.cancel(); return new Response(null, { status: 413 }); }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } catch { return new Response(null, { status: 400 }); }
  let batch;
  try { batch = browserBatch(JSON.parse(text)); } catch { return new Response(null, { status: 400 }); }
  if (!batch) return new Response(null, { status: 400 });
  const ip = request.headers.get("cf-connecting-ip") || "local";
  if (!allowed(`ip:${ip}`, batch.events.length) || !allowed(`session:${batch.sessionId}`, batch.events.length)) return new Response(null, { status: 429 });
  let userId: string | null = null;
  try {
    if (batch.identity !== undefined) {
      const identity = batch.identity === "anonymous" ? null : readPayload<{ purpose: string; userId: string }>(batch.identity);
      userId = identity?.purpose === "observability" && typeof identity.userId === "string" ? identity.userId : null;
    } else {
      const token = (await cookies()).get("session")?.value;
      userId = token ? readToken(token) : null;
    }
  } catch { /* Anonymous events remain useful if auth isn't configured locally. */ }
  const agent = request.headers.get("user-agent") || "";
  const attributes = {
    "user.id": userId ?? "anonymous", "user.authenticated": !!userId, "session.id": batch.sessionId,
    "app.installed": batch.installed, "network.online": batch.online,
    "browser.device": /iPad|iPhone|Android|Mobile/.test(agent) ? "mobile" : "desktop",
    "browser.name": /Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "other",
  };
  for (const event of batch.events) recordBrowserSpan(event, attributes);
  return new Response(null, { status: 202, headers: { "Cache-Control": "no-store" } });
}
