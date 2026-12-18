"use client";

import type { Session } from "@supabase/supabase-js";

export interface Quota {
  plus: boolean;
  used: number;
  limit: number;
  remaining: number;
  period: "lifetime" | "month";
  resetsAt: string | null;
}

async function post(path: string, session: Session | null): Promise<string> {
  const res = await fetch(path, {
    method: "POST",
    headers: session ? { Authorization: `Bearer ${session.access_token}` } : {},
  });
  const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !body.url) throw new Error(body.error || "Something went wrong. Please try again.");
  return body.url;
}

/** Go to Stripe Checkout for Baddies+. Throws with a friendly message on failure. */
export async function startCheckout(session: Session | null): Promise<void> {
  window.location.assign(await post("/api/stripe/checkout", session));
}

/** Go to the Stripe Customer Portal (card, invoices, cancel). */
export async function openBillingPortal(session: Session | null): Promise<void> {
  window.location.assign(await post("/api/stripe/portal", session));
}

/** The signed-in user's glow-up allowance, or null (signed out / no accounts / error). */
export async function fetchQuota(session: Session | null): Promise<Quota | null> {
  if (!session) return null;
  const res = await fetch("/api/glowup/quota", {
    headers: { Authorization: `Bearer ${session.access_token}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const q = (await res.json()) as Quota & { unlimited?: boolean };
  return q.unlimited ? null : q;
}
