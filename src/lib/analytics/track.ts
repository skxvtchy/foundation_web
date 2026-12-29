"use client";

/**
 * First-party analytics for the browser. `track("shop_click", { product })`
 * queues an event; queued events are sent to /api/track every few seconds
 * and when the page is hidden or closed (navigator.sendBeacon), and stored
 * in Supabase. No third-party scripts, no cookies.
 *
 * What's sent: the event name, a few primitive props, the page path (no
 * query string), the referring site's origin (first event of a page load
 * only), a random browser id (localStorage) and a random session id
 * (sessionStorage, renewed after 30 minutes idle), plus the user's access
 * token when signed in so the server can attach the account id.
 *
 * `engagement` events are added automatically with the seconds the page was on
 * screen, each time it is hidden or closed.
 *
 * Never pass photos, emails, names or anything typed by the user as props.
 * Props are limited to 20 primitives, keys ≤ 40 chars, strings ≤ 200 chars.
 *
 * Privacy signals: when the browser sends Global Privacy Control or Do Not
 * Track, nothing is collected from it (server-side business events such as
 * subscriptions are still recorded). Set RESPECT_PRIVACY_SIGNALS to false to
 * change that.
 */

import { cleanPath, cleanProps, MAX_BATCH, type EventProps } from "./shared";

const RESPECT_PRIVACY_SIGNALS = true;
const ENDPOINT = "/api/track";
const FLUSH_MS = 4000;
const SESSION_IDLE_MS = 30 * 60 * 1000;
/** Longest stretch counted as time in the app (a tab left open isn't use). */
const MAX_ENGAGED_S = 30 * 60;
const MAX_QUEUE = 200;
const MAX_BEACON_BYTES = 60_000;
const ANON_KEY = "bd_aid";
const SESSION_KEY = "bd_sid";

interface QueuedEvent {
  name: string;
  props: EventProps;
  path: string | null;
  referrer?: string;
}

let queue: QueuedEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;
let referrerUsed = false;
/** When the page last became visible; null while hidden. */
let visibleSince: number | null = null;
let accessToken: string | null = null;
let memoryAnonId: string | null = null;
let memorySession: { id: string; last: number } | null = null;

/** Called by <PageViewTracker> whenever the Supabase session changes. */
export function setAnalyticsToken(token: string | null | undefined): void {
  accessToken = token || null;
}

/** Record an event. Does nothing on the server or when the visitor opted out. */
export function track(name: string, props: Record<string, string | number | boolean | null> = {}): void {
  if (typeof window === "undefined" || optedOut()) return;
  try {
    const event: QueuedEvent = { name, props: cleanProps(props), path: cleanPath(window.location.pathname) };
    if (!referrerUsed) {
      referrerUsed = true;
      const ref = externalReferrer();
      if (ref) event.referrer = ref;
    }
    touchSession();
    if (queue.length >= MAX_QUEUE) queue.shift();
    queue.push(event);
    listen();
    timer ??= setTimeout(() => flush(false), FLUSH_MS);
  } catch {
    // Analytics must never break the page.
  }
}

/** Send everything queued now. `leaving` uses sendBeacon so it survives unload. */
export function flush(leaving = false): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!queue.length || typeof window === "undefined") return;
  const events = queue;
  queue = [];
  const base = { anonId: anonId(), sessionId: sessionId(), ...(accessToken ? { token: accessToken } : {}) };
  for (const chunk of chunks(events)) send(JSON.stringify({ ...base, events: chunk }), leaving);
}

function send(body: string, leaving: boolean): void {
  try {
    if (leaving && navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: "application/json" }))) return;
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: body.length < MAX_BEACON_BYTES,
    }).catch(() => {});
  } catch {
    // ignore
  }
}

/** Split into requests of ≤ 50 events and roughly ≤ 60 kB (the beacon limit is 64 kB). */
function chunks(events: QueuedEvent[]): QueuedEvent[][] {
  const out: QueuedEvent[][] = [];
  let cur: QueuedEvent[] = [];
  let bytes = 0;
  for (const e of events) {
    const size = JSON.stringify(e).length;
    if (cur.length && (cur.length >= MAX_BATCH || bytes + size > MAX_BEACON_BYTES)) {
      out.push(cur);
      cur = [];
      bytes = 0;
    }
    cur.push(e);
    bytes += size;
  }
  if (cur.length) out.push(cur);
  return out;
}

function listen(): void {
  if (listening) return;
  listening = true;
  if (document.visibilityState === "visible") visibleSince = performance.now();
  const leave = () => {
    recordEngagement();
    flush(true);
  };
  window.addEventListener("pagehide", leave);
  // Back/forward cache restores don't always fire visibilitychange.
  window.addEventListener("pageshow", () => (visibleSince ??= performance.now()));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") leave();
    else visibleSince ??= performance.now();
  });
}

/**
 * Queue `engagement` with the seconds the page was on screen since it was last
 * shown. Doesn't touch the session: leaving isn't activity.
 */
function recordEngagement(): void {
  if (visibleSince === null) return;
  const seconds = Math.min(MAX_ENGAGED_S, Math.round((performance.now() - visibleSince) / 1000));
  visibleSince = null;
  if (seconds < 1 || optedOut()) return;
  queue.push({ name: "engagement", props: { seconds }, path: cleanPath(window.location.pathname) });
}

function optedOut(): boolean {
  if (!RESPECT_PRIVACY_SIGNALS) return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true || nav.doNotTrack === "1";
}

function externalReferrer(): string | null {
  try {
    if (!document.referrer) return null;
    const ref = new URL(document.referrer);
    return ref.origin === window.location.origin ? null : ref.origin;
  } catch {
    return null;
  }
}

function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function anonId(): string {
  try {
    let id = localStorage.getItem(ANON_KEY);
    if (!id) {
      id = randomId();
      localStorage.setItem(ANON_KEY, id);
    }
    return id;
  } catch {
    // Storage blocked (private mode, embedded): keep an id for this page load.
    return (memoryAnonId ??= randomId());
  }
}

function readSession(): { id: string; last: number } | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as { id: string; last: number }) : memorySession;
  } catch {
    return memorySession;
  }
}

/** Mark activity; starts a new session after 30 minutes without events. */
function touchSession(): void {
  const now = Date.now();
  const cur = readSession();
  const next = cur && typeof cur.id === "string" && now - cur.last < SESSION_IDLE_MS ? { id: cur.id, last: now } : { id: randomId(), last: now };
  memorySession = next;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function sessionId(): string {
  return readSession()?.id ?? (touchSession(), readSession()!.id);
}
