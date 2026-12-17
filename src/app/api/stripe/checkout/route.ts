import { billingContext } from "@/lib/billing/route-helpers";
import { getSubscriptionRow, isActiveStatus } from "@/lib/billing/server";
import { siteOrigin } from "@/lib/billing/stripe";
import { logServerEvent } from "@/lib/analytics/server";

/**
 * Start a Baddies+ subscription: returns `{ url }` of a Stripe Checkout page.
 * The Stripe customer is created once per user and remembered on their
 * `subscriptions` row. The membership itself is recorded by the webhook.
 */
export async function POST(request: Request) {
  const ctx = await billingContext(request);
  if (!ctx.ok) return ctx.response;
  const { user, admin, stripe } = ctx;

  try {
    const row = await getSubscriptionRow(admin, user.id);
    if (isActiveStatus(row?.status)) {
      return Response.json({ error: "You're already a Baddie+.", code: "already_plus" }, { status: 409 });
    }

    let customerId = row?.stripe_customer_id ?? null;
    if (customerId) {
      const existing = await stripe.customers.retrieve(customerId).catch(() => null);
      if (!existing || ("deleted" in existing && existing.deleted)) customerId = null;
    }
    if (!customerId) {
      const customer = await stripe.customers.create(
        {
          email: user.email,
          name: (user.user_metadata?.name as string | undefined) || undefined,
          metadata: { supabase_user_id: user.id },
        },
        // Two quick clicks shouldn't create two customers.
        { idempotencyKey: `baddies-customer-${user.id}-${row?.stripe_customer_id ?? "new"}` },
      );
      customerId = customer.id;
      const { error } = await admin
        .from("subscriptions")
        .upsert({ user_id: user.id, stripe_customer_id: customerId, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw new Error(`saving customer failed: ${error.message}`);
    }

    const origin = siteOrigin(request);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: user.id,
      line_items: [{ price: process.env.STRIPE_PRICE_ID!, quantity: 1 }],
      allow_promotion_codes: true,
      subscription_data: { metadata: { supabase_user_id: user.id } },
      metadata: { supabase_user_id: user.id },
      success_url: `${origin}/account?checkout=success`,
      cancel_url: `${origin}/pricing`,
    });
    if (!session.url) throw new Error("Checkout session has no URL");
    await logServerEvent("checkout_started", { price_id: process.env.STRIPE_PRICE_ID ?? null }, user.id);
    return Response.json({ url: session.url });
  } catch (err) {
    console.error("checkout failed", err);
    return Response.json({ error: "We couldn't start checkout. Please try again." }, { status: 502 });
  }
}
