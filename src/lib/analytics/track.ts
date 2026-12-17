"use client";

/**
 * Record an analytics event. Placeholder: the analytics agent replaces the
 * body (batching, anonymous id, POST to /api/track). Call sites stay the same.
 */
export function track(name: string, props: Record<string, string | number | boolean | null> = {}): void {
  void name;
  void props;
}
