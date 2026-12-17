import { billingContext } from "@/lib/billing/route-helpers";
import { getSubscriptionRow } from "@/lib/billing/server";
import { siteOrigin } from "@/lib/billing/stripe";

/** Open the Stripe Customer Portal (update card, see invoices, cancel): returns `{ url }`. */
export async function POST(request: Request) {
  const ctx = await billingContext(request);
  if (!ctx.ok) return ctx.response;
  const { user, admin, stripe } = ctx;

  try {
    const row = await getSubscriptionRow(admin, user.id);
    if (!row?.stripe_customer_id) {
      return Response.json({ error: "There's no billing to manage yet.", code: "no_customer" }, { status: 404 });
    }
    const session = await stripe.billingPortal.sessions.create({
      customer: row.stripe_customer_id,
      return_url: `${siteOrigin(request)}/account`,
    });
    return Response.json({ url: session.url });
  } catch (err) {
    console.error("billing portal failed", err);
    return Response.json({ error: "We couldn't open billing. Please try again." }, { status: 502 });
  }
}
