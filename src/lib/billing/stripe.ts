import Stripe from "stripe";

// Never import this file from client components: it reads the secret key.

/**
 * Server-only Stripe client, created from STRIPE_SECRET_KEY on first use.
 *
 * STRIPE_API_HOST (e.g. `http://localhost:12111`) points the SDK at a local
 * mock for tests. Leave it unset in real deployments: requests then go to
 * api.stripe.com.
 */
let client: Stripe | null | undefined;

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID);
}

export function getStripe(): Stripe | null {
  if (client !== undefined) return client;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return (client = null);
  const config: NonNullable<ConstructorParameters<typeof Stripe>[1]> = { appInfo: { name: "Baddies" }, maxNetworkRetries: 2 };
  const override = process.env.STRIPE_API_HOST;
  if (override) {
    const u = new URL(override.includes("://") ? override : `https://${override}`);
    config.host = u.hostname;
    config.port = u.port || (u.protocol === "http:" ? 80 : 443);
    config.protocol = u.protocol === "http:" ? "http" : "https";
  }
  client = new Stripe(key, config);
  return client;
}

/** Absolute URL on this site for Stripe redirects. Prefers NEXT_PUBLIC_SITE_URL. */
export function siteOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  if (configured) return configured;
  const origin = request.headers.get("origin");
  if (origin && /^https?:\/\/[^/]+$/.test(origin)) return origin;
  return new URL(request.url).origin;
}
