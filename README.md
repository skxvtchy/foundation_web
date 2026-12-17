# Baddies — your skin, but thriving

Baddies helps you get your best skin and your best look:

- **Skin check** — scan your face (or upload a selfie) for a skin report (even tone, redness,
  oil balance, smoothness, under-eyes, glow) and a personal AM/PM routine of real, widely available
  skincare products. General guidance, not medical advice.
- **AI glow-ups** — see yourself in 10 makeup looks and 8 hairstyles, generated on *your* face with
  Higgsfield AI, with focus areas (dark circles, redness, sparse brows…). Each glow-up turns into
  the list of real products that recreate it.
- **Makeup try-on** — 150+ real shades (Fenty, MAC, NARS, Rare Beauty, Urban Decay, Maybelline…)
  blended realistically onto a 3D model of your face; foundation shade match in every brand.
- **Shop** — every product links to Amazon with your Associates tag (commission on qualifying
  purchases), with the required disclosure.
- **Accounts** — sign up, onboarding, sign in, forgot/reset password (Supabase Auth).
- **Baddies+** — Stripe subscription: more glow-ups (free accounts get 3) and skin progress
  tracking.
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
| 3D mesh: canonical face triangulation, depth normalisation, Loop subdivision, edge fade | `src/lib/face/mesh.ts`, `src/lib/face/topology.ts` |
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
| Seedance 2.5 SDK example (`npm run seedance`) | `examples/seedance/index.ts` |
| Accounts (Supabase) | `src/lib/supabase/`, `src/components/auth/`, `src/app/{login,signup,forgot-password,onboarding,auth}` |
| Skin analysis and shade matching (CIELAB) | `src/lib/makeup/color.ts` |
| 3D viewer (three.js), painting by ray-casting to texture coordinates | `src/components/FaceViewer3D.tsx` |
| Camera scan flow | `src/components/Scanner.tsx` |
| Live try-on | `src/components/LiveView.tsx` |
| Studio state, undo/redo, panels | `src/components/Studio.tsx` and siblings |

Makeup is applied to the scan photo in 2D using the landmarks, and that photo is the 3D
model's texture, so every product lands in the same place on the photo, the model and the
live view. Each product is a soft-edged region whose pixels are recoloured in CIELAB relative
to the skin underneath, which keeps the skin's own texture and shading.

## Credits

- Face mesh topology from MediaPipe's canonical face model (Apache-2.0, Google LLC).
- Face tracking: [@mediapipe/tasks-vision](https://www.npmjs.com/package/@mediapipe/tasks-vision).
- 3D: [three.js](https://threejs.org). Framework: [Next.js](https://nextjs.org).
