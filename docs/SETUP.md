# Baddies — going live

Everything the site needs from outside services, in the order to do it.

**Fast path:** fill in the keys in `.env.local`, then run

```bash
npm run setup
```

It creates the Supabase tables (needs `SUPABASE_DB_URL`), and in Stripe the Baddies+ product, the
monthly price, the Customer Portal settings and, once `NEXT_PUBLIC_SITE_URL` is your live https
address, the webhook. It writes `STRIPE_PRICE_ID` and `STRIPE_WEBHOOK_SECRET` into `.env.local`
for you, never prints secrets, and is safe to run again. Then do the two Supabase Auth settings in
step 1.5 below by hand and restart `npm run dev`. The rest of this page explains each piece. Put every
key in `.env.local` for local development (`cp .env.example .env.local`; it's
git-ignored) and in your host's environment variables for production. Restart
the server after changing them.

Keys named `NEXT_PUBLIC_…` are sent to the browser and are safe to expose. All
others are **server-only**: never rename them with `NEXT_PUBLIC_`.

## 1. Supabase (accounts, subscriptions, skin check-ins, analytics)

1. Create a project at [supabase.com](https://supabase.com).
2. **Project Settings → API** (or **API Keys**):
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - anon / *publishable* key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - service_role / *secret* key → `SUPABASE_SERVICE_ROLE_KEY` (server-only; it
     bypasses Row Level Security)
3. **Tables**: `npm run setup` applies every file in `supabase/migrations/` (set
   `SUPABASE_DB_URL` from **Connect → Session pooler → URI**). Or paste each file into the
   **SQL Editor** in order and run it. All are safe to re-run.
4. **Authentication → Sign In / Providers → Email**: keep **Confirm email ON**.
   The admin dashboard trusts confirmed emails only; with confirmation off,
   anyone could sign up with an admin's address.
5. **Authentication → URL Configuration**:
   - Site URL: `https://YOUR-DOMAIN`
   - Redirect URLs: `https://YOUR-DOMAIN/**` and `http://localhost:3000/**`
     (plus `https://*-YOUR-TEAM.vercel.app/**` for preview deployments). The
     `/**` matters: auth links carry `?next=…`.
6. **Authentication → Email Templates** (recommended, so links work on any
   device, e.g. opened from a phone's mail app):
   - Confirm signup:
     `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">Confirm your email</a>`
   - Reset password:
     `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">Reset your password</a>`

   The default templates also work, but only in the browser that asked for
   the email.

## 2. Higgsfield (AI glow-ups)

1. [console.higgsfield.ai](https://console.higgsfield.ai) → **API keys** →
   create a key. Copy the **Key ID** and **Secret** (the secret is shown once).
2. Set `HF_API_KEY_ID` and `HF_API_KEY_SECRET` (the site's glow-ups), and
   `HF_CREDENTIALS=key-id:key-secret` (the SDK example, `npm run seedance`).
3. Add credits: every glow-up image is a paid generation. Free accounts get 3
   glow-ups, Baddies+ members up to 60 a month (`src/lib/plans.ts`).
4. Turn on **Exclude data from training** in the console.

## 3. Stripe (Baddies+ subscription)

Do this in **test mode** first.

1. **Product catalog → Add product**: "Baddies+", recurring, monthly (e.g.
   $7.99). Copy the `price_…` ID → `STRIPE_PRICE_ID`. Set
   `NEXT_PUBLIC_PLUS_PRICE_LABEL` to match, escaping the dollar sign:
   `NEXT_PUBLIC_PLUS_PRICE_LABEL=\$7.99/month`.
2. **Developers → API keys**: secret key → `STRIPE_SECRET_KEY`.
3. **Developers → Webhooks → Add endpoint**:
   `https://YOUR-DOMAIN/api/stripe/webhook` with the events
   `checkout.session.completed`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`.
   Signing secret → `STRIPE_WEBHOOK_SECRET`.
   Locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
4. **Settings → Billing → Customer portal**: turn it on; allow cancelling at
   period end, updating payment methods and viewing invoices; default return
   link `https://YOUR-DOMAIN/account`.
5. Optional: `NEXT_PUBLIC_SITE_URL=https://YOUR-DOMAIN` for Stripe redirects
   (otherwise the request's own origin is used).

## 4. Amazon Associates (commission)

1. Join at [affiliate-program.amazon.com](https://affiliate-program.amazon.com)
   and copy your tracking ID (e.g. `yourname-20`) → `NEXT_PUBLIC_AMAZON_TAG`.
2. `NEXT_PUBLIC_AMAZON_DOMAIN` must be the store you joined (default
   `www.amazon.com`).
3. Every shop button is an Amazon search for the exact product, tagged with
   your ID, and opens with `rel="sponsored"`. The required disclosure ("As an
   Amazon Associate, Baddies earns from qualifying purchases") appears next to
   product lists and in the footer. Amazon also requires disclosure wherever you
   share links (social posts, etc.).
4. Amazon closes new accounts that make no qualifying sales within 180 days.

## 5. Analytics dashboard

Set `ADMIN_EMAILS=you@example.com` (comma-separated for several). Sign in with
that (confirmed) email and open `/admin`. Events are stored in your own
Supabase `events` table: no third-party trackers, no cookies, no photos,
emails or names. Browsers that send Global Privacy Control or Do Not Track are
not tracked. A 13-month retention job is in `002_analytics.sql` (pg_cron,
commented out).

## Before launch

- **Privacy policy and terms.** You collect account data, analytics events and
  (with consent) send photos to Higgsfield for glow-ups. Say so, and say how to
  delete an account. Skin guidance must stay framed as general information, not
  medical advice (the site already says so).
- **Retune skin scores** (`src/lib/skin/analyze.ts`) once real scans come in;
  they were calibrated on a handful of photos.
- **Check product shades** in `src/lib/makeup/catalog.ts`: hex colours are
  approximations, not brand data.
