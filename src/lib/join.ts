import "server-only";
import { revalidateTag } from "next/cache";
import { addToWaitlist, normalizeEmail, WaitlistUnavailable, type Source } from "@/lib/waitlist";
import { allow } from "@/lib/rate-limit";

/**
 * Joining the waitlist, shared by the site's forms (Server Action) and the
 * HTTP API (POST /api/waitlist and POST /waitlist), so every way in gets the
 * same validation, spam protection and storage.
 */

export type JoinResult =
  | { ok: true; position: number | null; already: boolean }
  | { ok: false; reason: "invalid" | "rate_limited" | "unavailable" | "error"; message: string };

export interface JoinInput {
  email: unknown;
  /** Honeypot: hidden from people, filled in by bots. */
  company?: unknown;
  source?: unknown;
}

export function clientIp(headers: Headers) {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}

export async function join(input: JoinInput, ip: string): Promise<JoinResult> {
  // Bots that fill the honeypot are told it worked, and nothing is saved.
  if (typeof input.company === "string" && input.company.trim()) return { ok: true, position: null, already: false };

  const email = normalizeEmail(input.email);
  if (!email) return { ok: false, reason: "invalid", message: "That email doesn't look quite right. Mind checking it?" };

  if (!allow(ip)) return { ok: false, reason: "rate_limited", message: "Too many tries. Give it a minute and try again." };

  const source: Source = input.source === "hero" || input.source === "footer" ? input.source : "api";

  try {
    const { position, already } = await addToWaitlist(email, source);
    revalidateTag("waitlist", "max");
    return { ok: true, position, already };
  } catch (error) {
    console.error("[waitlist]", error);
    if (error instanceof WaitlistUnavailable) {
      return { ok: false, reason: "unavailable", message: "The waitlist opens very soon. Check back in a bit!" };
    }
    return { ok: false, reason: "error", message: "Something went wrong on our side. Please try again." };
  }
}

const STATUS: Record<Exclude<JoinResult, { ok: true }>["reason"], number> = {
  invalid: 400,
  rate_limited: 429,
  unavailable: 503,
  error: 500,
};

/** Largest request body accepted: an email and a couple of fields. */
const MAX_BODY = 4 * 1024;

/**
 * POST handler for the waitlist API. Accepts JSON (`{"email": "…"}`) or a
 * regular form post (`email=…`), and answers with JSON:
 *   201 {ok: true, position, already: false}   joined
 *   200 {ok: true, position, already: true}    was already on the list
 *   400 / 413 / 415 / 429 / 503 / 500 {ok: false, error}
 */
export async function handleWaitlistPost(request: Request): Promise<Response> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return Response.json({ ok: false, error: "Request body is too large." }, { status: 413 });

  const type = request.headers.get("content-type") ?? "";
  let body: Record<string, unknown>;
  try {
    if (type.includes("application/json")) {
      const parsed: unknown = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      body = parsed as Record<string, unknown>;
    } else if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
      body = Object.fromEntries(await request.formData());
    } else {
      return Response.json(
        { ok: false, error: 'Send JSON, for example {"email": "you@example.com"}, with Content-Type: application/json.' },
        { status: 415 },
      );
    }
  } catch {
    return Response.json({ ok: false, error: 'Couldn\'t read the request. Send JSON like {"email": "you@example.com"}.' }, { status: 400 });
  }

  const result = await join({ email: body.email, company: body.company, source: body.source }, clientIp(request.headers));
  if (result.ok) {
    return Response.json(
      { ok: true, position: result.position, already: result.already },
      { status: result.already ? 200 : 201, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json({ ok: false, error: result.message }, { status: STATUS[result.reason], headers: { "Cache-Control": "no-store" } });
}
