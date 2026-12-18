import "server-only";

/**
 * Best-effort, in-memory rate limit per key (e.g. IP address). It resets when
 * the server restarts and isn't shared between instances, which is enough to
 * blunt a script hammering the form; the database's unique email constraint
 * does the rest.
 */
const hits = new Map<string, number[]>();

export function allow(key: string, limit = 8, windowMs = 10 * 60_000): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  // Keep the map from growing without bound.
  if (hits.size > 5000) {
    for (const [k, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(k);
  }
  return true;
}
