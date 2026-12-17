# Baddies — AI glow-up studio

Scan your face, see AI glow-ups of yourself in different makeup looks and hairstyles, then get
the real products that recreate each look and try them on a 3D model of your own face.

- **Scan** — a guided camera scan (or a photo upload) tracks 478 points on your face with
  MediaPipe Face Landmarker. It captures automatically once you're centred, front-on and still.
- **Model** — the landmarks become a smooth 3D mesh (Loop-subdivided, with feathered edges)
  textured with your photo. Rotate and zoom it; glossy and shimmery products catch the light
  as it turns.
- **Real products** — 150+ shades from real lines (Fenty Beauty Pro Filt'r, Estée Lauder Double
  Wear, MAC, NARS, Rare Beauty, Urban Decay Naked, Maybelline and more) across 12 product types,
  with intensity and style controls, seven one-click looks and undo/redo. Shade colours are
  approximations of how each product looks on skin, and the app says so.
- **Realistic rendering** — products change the colour of your skin relative to the skin itself
  (in CIELAB), so pores, shading and shine show through: foundation evens tone like a retoucher
  (fine texture kept, blotchiness reduced), concealer lifts dark circles, lipstick follows your
  lips' lines and volume.
- **Glow-up** — pick up to four makeup looks (Baddie, Natural, Clean girl, Glass skin, Soft glam,
  Red lip, Smoky eye, Sunkissed, Berry, Bridal), a hairstyle and the areas to focus on (dark
  circles, redness, sparse brows…). Higgsfield AI puts each look on *your* face; tap one and
  Baddies compares it with your bare scan region by region, lists the real products that get you
  there (always including products for your focus areas), and puts them on your model. Any
  "after" or inspiration photo works too.
- **Accounts** — sign up, onboarding (name, skin type, experience, favourite looks, focus
  areas), sign in, sign out and forgot / reset password, with Supabase Auth. AI glow-ups need an
  account so nobody else can spend your Higgsfield credits.
- **Shade match** — samples your skin and finds your closest shade in each foundation brand.
- **Your own products** — add any product with your own name, colour and finish ("My kit"),
  and save looks. Both are stored in your browser.
- **Brush** — paint makeup by hand directly on the 3D model or the photo, with an eraser.
- **Live** — real-time try-on of the current look on your webcam feed.
- **Before / after** — split slider on the photo, toggle on the model and live view; download
  a PNG of any view.

Everything runs in the browser. Photos and scans are never uploaded anywhere, except when you
tick the box to create an AI glow-up, which sends your scan photo to Higgsfield for that request
(deleted from Higgsfield as soon as the image is back).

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

| Variable | Where to get it | Turns on |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API | Accounts |
| `HF_API_KEY_ID`, `HF_API_KEY_SECRET` | [Higgsfield Console](https://console.higgsfield.ai) → API keys | AI glow-ups |

Restart `npm run dev` after editing it. Without Supabase keys the account pages say accounts are
off and glow-ups don't need sign-in (handy locally); without Higgsfield keys the Glow-up tab says
AI is off and "Choose a photo" still works. In production, set the same variables in your host's
environment settings.

**Supabase setup.** In Authentication → URL Configuration, set the Site URL to your site and add
`http://localhost:3000/auth/callback` and `https://YOUR-DOMAIN/auth/callback` to the Redirect URLs.
Sign-up confirmation and password-reset emails link there. Onboarding answers are stored in the
user's metadata, so no tables or migrations are needed.

**Higgsfield.** Glow-ups use the Qwen Image 3 edit model through Higgsfield's API
(`src/lib/server/glowup.ts`): upload the scan, submit, poll, download. Each request asks for
Higgsfield's shortest retention (one hour) and is deleted as soon as the image is downloaded. Each
look is one paid generation. Consider turning on "Exclude data from training" in the Higgsfield
console.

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
