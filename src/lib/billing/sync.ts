import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSubscriptionRow, isActiveStatus } from "./server";

// Server-only: mirrors a Stripe subscription into the `subscriptions` table.

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));
const iso = (unix: number | null | undefined) => (unix ? new Date(unix * 1000).toISOString() : null);

/** Which Supabase user does this subscription belong to? */
async function resolveUserId(
  stripe: Stripe,
  admin: SupabaseClient,
  sub: Stripe.Subscription,
  hint: string | null,
): Promise<string | null> {
  if (hint) return hint;
  if (sub.metadata?.supabase_user_id) return sub.metadata.supabase_user_id;
  const customerId = idOf(sub.customer);
  if (!customerId) return null;
  const { data } = await admin.from("subscriptions").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
  if (data?.user_id) return data.user_id as string;
  const customer = await stripe.customers.retrieve(customerId);
  return "deleted" in customer && customer.deleted ? null : (customer.metadata?.supabase_user_id ?? null);
}

export type SyncResult = { userId: string; status: string; previousStatus: string | null } | { skipped: string };

/**
 * Upsert the user's row from the subscription's current state in Stripe.
 * Always re-reads the subscription, so events arriving late or out of order
 * (and retries) converge on the same row: idempotent.
 */
export async function syncSubscription(
  stripe: Stripe,
  admin: SupabaseClient,
  subscriptionId: string,
  userIdHint: string | null = null,
): Promise<SyncResult> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const userId = await resolveUserId(stripe, admin, sub, userIdHint);
  if (!userId) return { skipped: `no Supabase user for subscription ${sub.id}` };

  const existing = await getSubscriptionRow(admin, userId);
  // An old subscription's late event must not overwrite a newer active one.
  if (
    existing?.stripe_subscription_id &&
    existing.stripe_subscription_id !== sub.id &&
    isActiveStatus(existing.status) &&
    !isActiveStatus(sub.status)
  ) {
    return { skipped: `stale event for ${sub.id}; ${existing.stripe_subscription_id} is active` };
  }

  const item = sub.items?.data?.[0];
  const row = {
    user_id: userId,
    stripe_customer_id: idOf(sub.customer),
    stripe_subscription_id: sub.id,
    status: sub.status,
    price_id: item?.price?.id ?? null,
    current_period_end: iso(item?.current_period_end),
    cancel_at_period_end: Boolean(sub.cancel_at_period_end || sub.cancel_at),
    updated_at: new Date().toISOString(),
  };
  const { error } = await admin.from("subscriptions").upsert(row, { onConflict: "user_id" });
  if (error) throw new Error(`subscriptions upsert failed: ${error.message}`);
  return { userId, status: sub.status, previousStatus: existing?.status ?? null };
}
