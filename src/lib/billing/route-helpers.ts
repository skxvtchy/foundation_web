import type { SupabaseClient, User } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { requestUser } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getStripe, stripeConfigured } from "./stripe";

// Server-only: shared set-up for the /api/stripe/* routes.

type Ready = { ok: true; user: User; admin: SupabaseClient; stripe: Stripe };
type NotReady = { ok: false; response: Response };

/** Signed-in user plus configured Stripe and Supabase admin, or the error response to send. */
export async function billingContext(request: Request): Promise<Ready | NotReady> {
  const stripe = getStripe();
  const admin = supabaseAdmin();
  const auth = await requestUser(request);
  if (!auth.required || !stripe || !stripeConfigured() || !admin) {
    return {
      ok: false,
      response: Response.json(
        { error: "Payments aren't switched on for this site yet.", code: "not_configured" },
        { status: 503 },
      ),
    };
  }
  if (!auth.user) {
    return { ok: false, response: Response.json({ error: "Please sign in first.", code: "sign_in" }, { status: 401 }) };
  }
  return { ok: true, user: auth.user, admin, stripe };
}
