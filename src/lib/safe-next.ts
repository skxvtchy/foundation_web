import { useSyncExternalStore } from "react";
import { needsOnboarding, type Profile } from "./profile";

const BASE = "http://same.site";
/** Pages that make no sense to land on after signing in. */
const AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/auth/callback"];

/**
 * Only follow same-site paths after sign-in (never an attacker's full URL).
 * Parsed with the URL parser so tricks like "/\evil.com" or "/\t/evil.com"
 * (which browsers read as "//evil.com") fall back too.
 */
export function safeNext(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  try {
    const u = new URL(raw, BASE);
    if (u.origin !== BASE) return fallback;
    if (AUTH_PAGES.some((p) => u.pathname === p || u.pathname.startsWith(p + "/"))) return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}

export const queryParam = (name: string) =>
  typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(name);

const noSubscribe = () => () => {};
/**
 * A query-string value for rendering. Null on the server and during
 * hydration (so the HTML matches), the real value right after. Avoids
 * useSearchParams, which would need a Suspense boundary on these
 * prerendered pages.
 */
export function useQueryParam(name: string): string | null {
  return useSyncExternalStore(noSubscribe, () => queryParam(name), () => null);
}

/** "?next=…" to carry a destination through auth pages ("" when it's home). */
export const nextQuery = (next: string) => (next && next !== "/" ? `?next=${encodeURIComponent(next)}` : "");

/** Where to go once signed in: onboarding first (keeping `next`), else `next`. */
export function destinationAfterAuth(profile: Profile, next: string): string {
  const dest = safeNext(next);
  if (!needsOnboarding(profile) || dest.startsWith("/onboarding")) return dest;
  return `/onboarding${nextQuery(dest)}`;
}
