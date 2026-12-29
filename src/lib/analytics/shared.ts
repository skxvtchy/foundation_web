/**
 * Limits shared by the browser tracker and the /api/track endpoint, so both
 * sides trim events the same way.
 */

export type EventProps = Record<string, string | number | boolean | null>;

export const EVENT_NAME = /^[a-z][a-z0-9_]{1,48}$/;
/** Recorded by logServerEvent only; /api/track refuses them so visitors can't fake sales or glow-ups. */
export const SERVER_EVENTS: ReadonlySet<string> = new Set([
  "glowup_generated",
  "glowup_quota_blocked",
  "checkout_started",
  "subscription_created",
  "subscription_updated",
  "subscription_canceled",
]);
export const MAX_BATCH = 50;
export const MAX_PROPS = 20;
export const MAX_KEY = 40;
export const MAX_VALUE = 200;
const KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Keep at most 20 primitive props with short keys; cut strings to 200 chars.
 * Objects, arrays, NaN/Infinity and bad keys are dropped, never sent.
 */
export function cleanProps(input: unknown): EventProps {
  const out: EventProps = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  let n = 0;
  for (const [key, value] of Object.entries(input)) {
    if (n >= MAX_PROPS) break;
    if (key.length > MAX_KEY || !KEY.test(key)) continue;
    if (typeof value === "string") out[key] = value.slice(0, MAX_VALUE);
    else if (typeof value === "number") {
      if (!Number.isFinite(value)) continue;
      out[key] = value;
    } else if (typeof value === "boolean" || value === null) out[key] = value;
    else continue;
    n++;
  }
  return out;
}

/** A pathname without query string or hash, capped at 200 chars. */
export function cleanPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  return value.split(/[?#]/)[0].slice(0, MAX_VALUE);
}

/** Only the origin of a referrer (https://www.tiktok.com), never its path. */
export function cleanReferrer(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:" ? u.origin.slice(0, MAX_VALUE) : null;
  } catch {
    return null;
  }
}

/** Short opaque ids (UUIDs) from the browser. */
export function cleanId(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9-]{8,64}$/.test(value) ? value : null;
}
