import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requestUser } from "@/lib/supabase/server";
import { cleanId, cleanPath, cleanProps, cleanReferrer, EVENT_NAME, MAX_BATCH, SERVER_EVENTS } from "@/lib/analytics/shared";

/*
 * POST /api/track — batches from the browser tracker (src/lib/analytics/track.ts).
 * Body: { anonId, sessionId, token?, events: [{ name, props, path, referrer? }] }
 * (the token travels in the body because sendBeacon can't set headers; an
 * `Authorization: Bearer` header works too).
 *
 * Replies 204 at once; the insert runs after the response. Invalid events are
 * dropped, props are trimmed. Always 204 when Supabase isn't configured.
 *
 * Rate limit: per IP, in this server process's memory (60 batches a minute).
 * On serverless each instance counts separately, so it's a brake on runaway
 * clients, not a security boundary.
 */

const MAX_BODY = 256 * 1024;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const hits = new Map<string, { start: number; n: number }>();

const TOKEN_TTL_MS = 5 * 60_000;
const tokenUsers = new Map<string, { userId: string | null; at: number }>();

const noContent = () => new Response(null, { status: 204 });

export async function POST(request: Request) {
  const admin = supabaseAdmin();
  if (!admin) return noContent();

  if (limited(clientIp(request))) return new Response(null, { status: 429, headers: { "Retry-After": "60" } });

  const text = await request.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return Response.json({ error: "Bad batch." }, { status: 400 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Bad batch." }, { status: 400 });
  }
  if (!body || typeof body !== "object") return Response.json({ error: "Bad batch." }, { status: 400 });
  const b = body as Record<string, unknown>;
  if (!Array.isArray(b.events) || b.events.length > MAX_BATCH) {
    return Response.json({ error: `Send 1–${MAX_BATCH} events.` }, { status: 400 });
  }

  const anonId = cleanId(b.anonId);
  const sessionId = cleanId(b.sessionId);
  const ua = request.headers.get("user-agent")?.slice(0, 300) ?? null;
  const country =
    (request.headers.get("x-vercel-ip-country") ?? request.headers.get("cf-ipcountry"))?.slice(0, 2).toUpperCase() || null;
  const token =
    (typeof b.token === "string" && b.token.length < 4096 ? b.token : null) ??
    request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1] ??
    null;

  const rows = b.events.flatMap((e: unknown) => {
    if (!e || typeof e !== "object") return [];
    const ev = e as Record<string, unknown>;
    if (typeof ev.name !== "string" || !EVENT_NAME.test(ev.name) || SERVER_EVENTS.has(ev.name)) return [];
    return [
      {
        name: ev.name,
        props: cleanProps(ev.props),
        path: cleanPath(ev.path),
        referrer: cleanReferrer(ev.referrer),
        anon_id: anonId,
        session_id: sessionId,
        ua,
        country,
      },
    ];
  });
  if (!rows.length) return noContent();

  after(async () => {
    try {
      const userId = token ? await userFromToken(token) : null;
      const { error } = await admin.from("events").insert(rows.map((r) => ({ ...r, user_id: userId })));
      if (error) console.warn("analytics: batch not stored", error.message);
    } catch (err) {
      console.warn("analytics: batch failed", err instanceof Error ? err.message : err);
    }
  });
  return noContent();
}

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function limited(ip: string): boolean {
  const now = Date.now();
  if (hits.size > 10_000) for (const [k, v] of hits) if (now - v.start > WINDOW_MS) hits.delete(k);
  const h = hits.get(ip);
  if (!h || now - h.start > WINDOW_MS) {
    hits.set(ip, { start: now, n: 1 });
    return false;
  }
  return ++h.n > MAX_PER_WINDOW;
}

/** Verify the Supabase access token (cached for 5 minutes per token). */
async function userFromToken(token: string): Promise<string | null> {
  const now = Date.now();
  const cached = tokenUsers.get(token);
  if (cached && now - cached.at < TOKEN_TTL_MS) return cached.userId;
  const { user } = await requestUser(new Request("http://local/", { headers: { authorization: `Bearer ${token}` } }));
  if (tokenUsers.size > 5_000) tokenUsers.clear();
  tokenUsers.set(token, { userId: user?.id ?? null, at: now });
  return user?.id ?? null;
}
