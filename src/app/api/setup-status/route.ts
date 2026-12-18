/**
 * Development helper: which services have keys set. Returns only booleans,
 * never values, and only while developing (404 on the live site).
 */
export async function GET() {
  if (process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });
  const has = (...names: string[]) => names.every((n) => (process.env[n] ?? "").trim().length > 0);
  const higgsfield = has("HF_CREDENTIALS") || has("HF_API_KEY_ID", "HF_API_KEY_SECRET");
  return Response.json({
    services: [
      { id: "accounts", label: "Accounts (sign up, login, onboarding)", ok: has("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"), keys: "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY" },
      { id: "server", label: "Glow-up limits, subscriptions, analytics", ok: has("SUPABASE_SERVICE_ROLE_KEY"), keys: "SUPABASE_SERVICE_ROLE_KEY" },
      { id: "ai", label: "AI glow-ups (Higgsfield)", ok: higgsfield, keys: "HF_CREDENTIALS" },
      { id: "payments", label: "Baddies+ payments (Stripe)", ok: has("STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "STRIPE_WEBHOOK_SECRET"), keys: "STRIPE_SECRET_KEY, STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET" },
      { id: "amazon", label: "Amazon commission", ok: has("NEXT_PUBLIC_AMAZON_TAG"), keys: "NEXT_PUBLIC_AMAZON_TAG" },
      { id: "admin", label: "Analytics dashboard (/admin)", ok: has("ADMIN_EMAILS"), keys: "ADMIN_EMAILS" },
    ],
  });
}
