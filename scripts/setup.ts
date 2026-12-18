/**
 * One-command setup for Baddies' outside services:
 *
 *   npm run setup
 *
 * 1. Supabase database: applies supabase/migrations/*.sql (once each) using
 *    SUPABASE_DB_URL.
 * 2. Stripe: creates (or finds) the "Baddies+" product and monthly price,
 *    the Customer Portal settings and, for a public NEXT_PUBLIC_SITE_URL,
 *    the webhook endpoint. Writes STRIPE_PRICE_ID and STRIPE_WEBHOOK_SECRET
 *    into .env.local.
 * 3. Prints a checklist of which keys are set.
 *
 * Safe to run again: everything is looked up before it is created.
 * Secret values are never printed; only "set" / "missing".
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import Stripe from "stripe";
import pg from "pg";

const ROOT = join(import.meta.dirname, "..");
const ENV_FILE = join(ROOT, ".env.local");
const LOOKUP_KEY = "baddies_plus_monthly";
const WEBHOOK_EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
];

// ---------------------------------------------------------------------------
// .env.local helpers (values are read into memory only, never printed)
// ---------------------------------------------------------------------------

function readEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(ENV_FILE)) return out;
  for (const line of readFileSync(ENV_FILE, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "").replace(/^\\\$/, "$").trim();
  }
  return out;
}

/** Set KEY=value in .env.local, replacing an existing line or appending one. */
function writeEnv(key: string, value: string) {
  const text = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
  const line = `${key}=${value}`;
  const re = new RegExp(`^\\s*${key}\\s*=.*$`, "m");
  const next = re.test(text) ? text.replace(re, line) : `${text.replace(/\n*$/, "\n")}${line}\n`;
  writeFileSync(ENV_FILE, next);
}

const env = { ...readEnv(), ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => v)) } as Record<
  string,
  string | undefined
>;
const ok = (msg: string) => console.log(`  ✓ ${msg}`);
const warn = (msg: string) => console.log(`  ! ${msg}`);
const info = (msg: string) => console.log(`    ${msg}`);

// ---------------------------------------------------------------------------
// 1. Supabase database
// ---------------------------------------------------------------------------

async function setupDatabase() {
  console.log("\n1. Supabase database");
  const url = env.SUPABASE_DB_URL;
  if (!url) {
    warn("SUPABASE_DB_URL is missing, so the database tables weren't created.");
    info("Supabase → your project → Connect → Session pooler → copy the URI,");
    info("put your database password in it, and add it to .env.local as SUPABASE_DB_URL=…");
    info("(Or paste each file in supabase/migrations/ into the SQL Editor and run it.)");
    return false;
  }
  const host = new URL(url).hostname;
  const local = host === "localhost" || host === "127.0.0.1";
  const ca = env.SUPABASE_DB_CA_FILE ? readFileSync(env.SUPABASE_DB_CA_FILE, "utf8") : undefined;
  const client = new pg.Client({
    connectionString: url.replace(/[?&]sslmode=[^&]*/, ""),
    // Encrypted. Supabase signs its certificates with its own CA: set
    // SUPABASE_DB_CA_FILE to its certificate (Database settings → SSL) to verify it too.
    ssl: local ? false : ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false },
  });
  try {
    await client.connect();
  } catch (err) {
    warn(`Couldn't connect to the database: ${(err as Error).message}`);
    info("Check the password in SUPABASE_DB_URL and that you copied the Session pooler URI.");
    return false;
  }
  try {
    await client.query(
      "create table if not exists public._baddies_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    await client.query("alter table public._baddies_migrations enable row level security");
    const done = new Set((await client.query("select name from public._baddies_migrations")).rows.map((r) => r.name));
    const dir = join(ROOT, "supabase", "migrations");
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(file)) {
        ok(`${file} (already applied)`);
        continue;
      }
      await client.query("begin");
      try {
        await client.query(readFileSync(join(dir, file), "utf8"));
        await client.query("insert into public._baddies_migrations (name) values ($1)", [file]);
        await client.query("commit");
        ok(`${file} applied`);
      } catch (err) {
        await client.query("rollback");
        warn(`${file} failed: ${(err as Error).message}`);
        return false;
      }
    }
    return true;
  } finally {
    await client.end();
  }
}

// ---------------------------------------------------------------------------
// 2. Stripe
// ---------------------------------------------------------------------------

function stripeClient(key: string) {
  const config: NonNullable<ConstructorParameters<typeof Stripe>[1]> = { appInfo: { name: "Baddies setup" } };
  const override = env.STRIPE_API_HOST; // tests only
  if (override) {
    const u = new URL(override);
    config.host = u.hostname;
    config.port = u.port;
    config.protocol = u.protocol === "http:" ? "http" : "https";
  }
  return new Stripe(key, config);
}

async function setupStripe() {
  console.log("\n2. Stripe (Baddies+ subscription)");
  const key = env.STRIPE_SECRET_KEY;
  if (!key) {
    warn("STRIPE_SECRET_KEY is missing. Stripe → Developers → API keys → Secret key (sk_test_… to start).");
    return false;
  }
  const stripe = stripeClient(key);
  const live = key.startsWith("sk_live_") || key.startsWith("rk_live_");
  ok(`Using Stripe in ${live ? "LIVE" : "test"} mode`);

  // Product + monthly price, found by lookup key so reruns reuse them.
  const cents = Number(env.PLUS_PRICE_CENTS || 799);
  let price = (await stripe.prices.list({ lookup_keys: [LOOKUP_KEY], active: true, limit: 1 })).data[0];
  if (price) ok(`Baddies+ price already exists ($${(price.unit_amount ?? 0) / 100}/${price.recurring?.interval})`);
  else {
    const product = await stripe.products.create({
      name: "Baddies+",
      description: "More AI glow-ups every month and skin progress tracking.",
      metadata: { app: "baddies" },
    });
    price = await stripe.prices.create({
      product: product.id,
      currency: "usd",
      unit_amount: cents,
      recurring: { interval: "month" },
      lookup_key: LOOKUP_KEY,
      nickname: "Baddies+ monthly",
    });
    ok(`Created product "Baddies+" with a $${cents / 100}/month price`);
  }
  writeEnv("STRIPE_PRICE_ID", price.id);
  writeEnv("NEXT_PUBLIC_PLUS_PRICE_LABEL", `\\$${((price.unit_amount ?? cents) / 100).toFixed(2)}/month`);
  ok("STRIPE_PRICE_ID and NEXT_PUBLIC_PLUS_PRICE_LABEL written to .env.local");

  // Customer Portal: cancel at period end, update card, see invoices.
  const site = (env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const portals = await stripe.billingPortal.configurations.list({ is_default: true, limit: 1 });
  if (portals.data.length) ok("Customer Portal already configured");
  else {
    await stripe.billingPortal.configurations.create({
      business_profile: { headline: "Manage your Baddies+ membership" },
      default_return_url: `${site}/account`,
      features: {
        customer_update: { enabled: true, allowed_updates: ["email", "name"] },
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
      },
    });
    ok("Customer Portal configured (cancel at period end, update card, invoices)");
  }

  // Webhook: Stripe can only reach a public HTTPS address.
  const publicSite = site.startsWith("https://") && !/localhost|127\.0\.0\.1/.test(site);
  if (!publicSite) {
    warn("No public NEXT_PUBLIC_SITE_URL yet, so no webhook was created.");
    info("While testing on your computer, run this in a second terminal and keep it open:");
    info("  stripe listen --forward-to localhost:3000/api/stripe/webhook");
    info("then copy the whsec_… it prints into .env.local as STRIPE_WEBHOOK_SECRET.");
    info("When the site is live, set NEXT_PUBLIC_SITE_URL=https://your-domain and run npm run setup again.");
    return true;
  }
  const url = `${site}/api/stripe/webhook`;
  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  const existing = endpoints.data.find((e) => e.url === url);
  if (existing && env.STRIPE_WEBHOOK_SECRET) {
    ok(`Webhook already set up for ${url}`);
    return true;
  }
  // Stripe only reveals a signing secret when the endpoint is created, so
  // an endpoint whose secret we don't have is replaced.
  if (existing) await stripe.webhookEndpoints.del(existing.id);
  const created = await stripe.webhookEndpoints.create({
    url,
    enabled_events: WEBHOOK_EVENTS,
    description: "Baddies+ subscriptions",
  });
  if (created.secret) {
    writeEnv("STRIPE_WEBHOOK_SECRET", created.secret);
    ok(`Webhook created for ${url}; STRIPE_WEBHOOK_SECRET written to .env.local`);
    info("Also add STRIPE_WEBHOOK_SECRET to your host's environment variables.");
  }
  return true;
}

// ---------------------------------------------------------------------------
// 3. Checklist
// ---------------------------------------------------------------------------

function checklist() {
  const now = { ...readEnv(), ...env, ...readEnv() };
  const has = (...k: string[]) => k.every((n) => (now[n] ?? "").length > 0);
  const rows: [string, boolean, string][] = [
    ["Accounts (Supabase)", has("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"), "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY"],
    ["Server key (limits, subscriptions, analytics)", has("SUPABASE_SERVICE_ROLE_KEY"), "SUPABASE_SERVICE_ROLE_KEY"],
    ["AI glow-ups (Higgsfield)", has("HF_CREDENTIALS") || has("HF_API_KEY_ID", "HF_API_KEY_SECRET"), "HF_CREDENTIALS"],
    ["Payments (Stripe)", has("STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "STRIPE_WEBHOOK_SECRET"), "STRIPE_SECRET_KEY, STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET"],
    ["Amazon commission", has("NEXT_PUBLIC_AMAZON_TAG"), "NEXT_PUBLIC_AMAZON_TAG"],
    ["Analytics dashboard", has("ADMIN_EMAILS"), "ADMIN_EMAILS"],
  ];
  console.log("\n3. Checklist");
  for (const [label, set, keys] of rows) console.log(set ? `  ✓ ${label}` : `  ○ ${label}: add ${keys}`);
  console.log("\nStill to do by hand in Supabase (Authentication → URL Configuration):");
  console.log("  Site URL: your site · Redirect URLs: http://localhost:3000/** and https://your-domain/**");
  console.log("  Keep Authentication → Sign In / Providers → Email → Confirm email ON.");
  console.log("\nRestart `npm run dev` so the app picks up any new keys.\n");
}

async function main() {
  console.log("Baddies setup");
  if (!existsSync(ENV_FILE)) {
    writeFileSync(ENV_FILE, readFileSync(join(ROOT, ".env.example"), "utf8"));
    console.log("  Created .env.local from .env.example. Fill in your keys and run this again.");
  }
  await setupDatabase().catch((e) => warn(`Database step failed: ${(e as Error).message}`));
  await setupStripe().catch((e) => warn(`Stripe step failed: ${(e as Error).message}`));
  checklist();
}

main();
