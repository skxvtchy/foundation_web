# Baddies — your skin, but thriving

Baddies helps you get your best skin and your best look:

- **Skin check** — scan your face (or upload a selfie) for a skin report (even tone, redness,
  oil balance, smoothness, under-eyes, glow) and a personal AM/PM routine of real, widely available
  skincare products. General guidance, not medical advice.
- **Step-by-step makeup tutorials** — pick a look and follow it one step at a time on *your own
  photo* (prep, base, blush, eyes, lips…): each step highlights where it goes on your face, the
  real product and shade, a how-to tip and a shop link. Find it in the studio's **Tutorial** tab.
- **Skin diary** — a private journal at `/diary`: how your skin feels, products used, sleep, water
  and cycle, so you can see what makes your skin happy over time (notes and ratings, never photos).
- **AI glow-ups** — see yourself in 10 makeup looks and 8 hairstyles, generated on *your* face with
  Higgsfield AI, with focus areas (dark circles, redness, sparse brows…). Each glow-up turns into
  the list of real products that recreate it.
- **Makeup try-on** — 150+ real shades (Fenty, MAC, NARS, Rare Beauty, Urban Decay, Maybelline…)
  blended realistically onto your own photo; foundation shade match in every brand.
- **Shop** — every product links to Amazon with your Associates tag (commission on qualifying
  purchases), with the required disclosure.
- **Accounts** — sign up, onboarding, sign in, forgot/reset password (Supabase Auth).
- **Baddies+** — Stripe subscription: more glow-ups (free accounts get 3), every look and
  hairstyle, skin progress tracking and diary insights.
- **Analytics** — first-party events in your own Supabase, with an owner-only dashboard at
  `/admin`.

Your face never leaves your device, except when you tick the box to create an AI glow-up, which
sends your scan to Higgsfield for that request (deleted from Higgsfield as soon as the image is
back). Skin check-ins store numbers only, never photos.

**Going live:** see [`docs/SETUP.md`](docs/SETUP.md) for every key and dashboard setting
(Supabase, Higgsfield, Stripe, Amazon Associates, analytics).

## Run it locally

Requires Node.js 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open <http://localhost:3000>. The camera needs a secure context, which `localhost`
counts as; on another device use HTTPS. No camera? Use **Upload a photo**.

`npm install` copies MediaPipe's WASM runtime into `public/mediapipe`, and `npm run dev` /
`npm run build` download the face model into `public/models` (if that download fails, the
app loads the model from Google's CDN instead). Both folders are git-ignored.

### API keys (`.env.local`)

Copy the template and fill it in. `.env.local` is git-ignored, so keys never get committed.

```bash
cp .env.example .env.local
```

| Keys | Turns on |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Accounts, subscriptions, check-ins, analytics |
| `HF_API_KEY_ID`, `HF_API_KEY_SECRET` (and `HF_CREDENTIALS` for the SDK example) | AI glow-ups |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID`, `NEXT_PUBLIC_PLUS_PRICE_LABEL` | Baddies+ |
| `NEXT_PUBLIC_AMAZON_TAG`, `NEXT_PUBLIC_AMAZON_DOMAIN` | Amazon commission |
| `ADMIN_EMAILS` | `/admin` analytics dashboard |
| `SUPABASE_DB_URL`, `NEXT_PUBLIC_SITE_URL` | `npm run setup` (migrations, Stripe webhook URL) |

Then let the setup script do the rest:

```bash
npm run setup
```

`scripts/setup.ts` applies the Supabase migrations in `supabase/migrations/` (needs
`SUPABASE_DB_URL`), creates or finds the Stripe "Baddies+" product, monthly price, Customer Portal
settings and webhook endpoint (needs `STRIPE_SECRET_KEY`; the webhook only for a public
`NEXT_PUBLIC_SITE_URL`), writes `STRIPE_PRICE_ID` and `STRIPE_WEBHOOK_SECRET` into `.env.local`,
and prints which keys are set. It is safe to run again and never prints secret values.

Where to find each one, the database migrations to run and the dashboard settings are in
[`docs/SETUP.md`](docs/SETUP.md). Restart `npm run dev` after editing `.env.local`. Every feature
degrades gracefully while its keys are missing (e.g. no Supabase → accounts are off and glow-ups
don't need sign-in, handy locally).

Production build:

```bash
npm run build && npm start
```

## How it works

| Piece | Where |
| --- | --- |
| Face tracking (MediaPipe Face Landmarker, image + video modes) | `src/lib/face/detector.ts` |
| Crop the face and re-express landmarks for the texture | `src/lib/face/capture.ts` |
| Landmark regions (lips, lids, crease, brows, cheeks…) | `src/lib/face/landmarks.ts` |
| Makeup renderer: feathered masks + blend modes per product, roughness map, brush strokes | `src/lib/makeup/render.ts` |
| Lab colour math for per-pixel makeup | `src/lib/makeup/pixel.ts` |
| Real products, looks, styles | `src/lib/makeup/catalog.ts` |
| Glow-up → product recommendations | `src/lib/makeup/glowup.ts`, `src/components/GlowupPanel.tsx` |
| Glow-up generation (server, Higgsfield) | `src/app/api/glowup/route.ts`, `src/lib/server/glowup.ts` |
| Looks, hairstyles, focus areas | `src/lib/glowup-styles.ts` |
| Skin analysis, routine, skincare catalog | `src/lib/skin/`, `src/components/skin/` |
| Subscription (Stripe), quotas, pricing, account | `src/lib/billing/`, `src/app/api/stripe/`, `src/app/{pricing,account}`, `src/components/billing/` |
| Amazon affiliate links | `src/lib/affiliate.ts`, `src/components/ShopButton.tsx` |
| Analytics and `/admin` dashboard | `src/lib/analytics/`, `src/app/api/{track,admin}/`, `src/app/admin/`, `supabase/migrations/002_analytics.sql` |
| Database migrations | `supabase/migrations/` |
| One-command setup (Supabase migrations + Stripe product/price/portal/webhook) | `scripts/setup.ts` (`npm run setup`) |
| Landing page (hero illustration is CSS/SVG) | `src/components/home/` |
| Seedance 2.5 SDK example (`npm run seedance`) | `examples/seedance/index.ts` |
| Accounts (Supabase) | `src/lib/supabase/`, `src/components/auth/`, `src/app/{login,signup,forgot-password,onboarding,auth}` |
| Skin analysis and shade matching (CIELAB) | `src/lib/makeup/color.ts` |
| Camera scan flow | `src/components/Scanner.tsx` |
| Live try-on | `src/components/LiveView.tsx` |
| Studio state, undo/redo, panels | `src/components/Studio.tsx` and siblings |

Makeup is applied to the scan photo using the landmarks, so every product lands in the same
place on the photo and in the live view. Each product is a soft-edged region whose pixels are recoloured in CIELAB relative
to the skin underneath, which keeps the skin's own texture and shading.

## Credits

- Face tracking: [@mediapipe/tasks-vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) (Apache-2.0, Google LLC).
- Framework: [Next.js](https://nextjs.org).
