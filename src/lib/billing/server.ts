import type { SupabaseClient } from "@supabase/supabase-js";
import { ACTIVE_STATUSES, FREE_GLOWUPS, PLUS_GLOWUPS_PER_MONTH } from "@/lib/plans";

// Server-only helpers (they take the service-role admin client).

export interface SubscriptionRow {
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  status: string | null;
  price_id: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  updated_at: string;
}

export const isActiveStatus = (status: string | null | undefined) =>
  !!status && (ACTIVE_STATUSES as readonly string[]).includes(status);

export async function getSubscriptionRow(admin: SupabaseClient, userId: string): Promise<SubscriptionRow | null> {
  const { data, error } = await admin.from("subscriptions").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`subscriptions lookup failed: ${error.message}`);
  return (data as SubscriptionRow | null) ?? null;
}

export interface Quota {
  plus: boolean;
  used: number;
  limit: number;
  remaining: number;
  /** "lifetime" for free accounts, "month" for Baddies+. */
  period: "lifetime" | "month";
  /** When the monthly allowance starts again (Baddies+ only). */
  resetsAt: string | null;
}

/** Start of the current calendar month, UTC. */
function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** How many glow-ups this user has used and may still create. */
export async function getQuota(admin: SupabaseClient, userId: string): Promise<Quota> {
  const sub = await getSubscriptionRow(admin, userId);
  const plus = isActiveStatus(sub?.status);
  let query = admin.from("glowup_usage").select("id", { count: "exact", head: true }).eq("user_id", userId);
  let resetsAt: string | null = null;
  if (plus) {
    const start = monthStart();
    query = query.gte("created_at", start.toISOString());
    resetsAt = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)).toISOString();
  }
  const { count, error } = await query;
  if (error) throw new Error(`glowup_usage count failed: ${error.message}`);
  const used = count ?? 0;
  const limit = plus ? PLUS_GLOWUPS_PER_MONTH : FREE_GLOWUPS;
  return { plus, used, limit, remaining: Math.max(0, limit - used), period: plus ? "month" : "lifetime", resetsAt };
}

export async function recordGlowup(admin: SupabaseClient, userId: string, style: string, hair: string): Promise<void> {
  const { error } = await admin.from("glowup_usage").insert({ user_id: userId, style, hair });
  if (error) console.error("glowup_usage insert failed", error.message);
}
