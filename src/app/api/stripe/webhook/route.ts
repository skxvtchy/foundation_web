import type Stripe from "stripe";
import { getStripe } from "@/lib/billing/stripe";
import { syncSubscription, type SyncResult } from "@/lib/billing/sync";
import { isActiveStatus } from "@/lib/billing/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { logServerEvent } from "@/lib/analytics/server";

/*
 * Stripe → Supabase. Stripe signs every event with STRIPE_WEBHOOK_SECRET; we
 * verify it against the raw body before trusting anything. Each handled event
 * re-reads the subscription from Stripe and upserts `subscriptions`, so
 * retries and out-of-order delivery are harmless. Errors return 500 so Stripe
 * retries; a bad signature returns 400.
 */

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

export async function POST(request: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const admin = supabaseAdmin();
  if (!stripe || !secret || !admin) {
    console.error("stripe webhook: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET or SUPABASE_SERVICE_ROLE_KEY missing");
    return new Response("Webhook not configured", { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  const payload = await request.text();
  let event: Stripe.Event;
  try {
    if (!signature) throw new Error("missing stripe-signature header");
    event = await stripe.webhooks.constructEventAsync(payload, signature, secret);
  } catch (err) {
    console.warn("stripe webhook: bad signature", (err as Error).message);
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    let result: SyncResult | null = null;
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        const subscriptionId = idOf(session.subscription);
        if (session.mode === "subscription" && subscriptionId) {
          result = await syncSubscription(stripe, admin, subscriptionId, session.client_reference_id ?? null);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        result = await syncSubscription(stripe, admin, event.data.object.id);
        break;
      default:
        break;
    }

    if (result && "skipped" in result) console.warn("stripe webhook:", result.skipped);
    if (result && "userId" in result) {
      const props = { status: result.status, event: event.type };
      const was = isActiveStatus(result.previousStatus);
      const now = isActiveStatus(result.status);
      if (!was && now) await logServerEvent("subscription_created", props, result.userId);
      else if (was && !now) await logServerEvent("subscription_canceled", props, result.userId);
      else if (event.type === "customer.subscription.updated") await logServerEvent("subscription_updated", props, result.userId);
    }
    return Response.json({ received: true });
  } catch (err) {
    console.error(`stripe webhook: handling ${event.type} (${event.id}) failed`, err);
    return new Response("Webhook handler failed", { status: 500 });
  }
}
