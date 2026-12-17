# Foundation — virtual makeup studio

Scan your face with your camera, get a 3D model of it, and try makeup on that model.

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
- **Glow-up** — generate a makeup-only glow-up of your own face with Higgsfield AI (opt-in; see
  below), or use any "after" or inspiration photo. Foundation compares it with your bare scan
  region by region and lists the real products that get you there, then puts them on your model.
- **Shade match** — samples your skin and finds your closest shade in each foundation brand.
- **Your own products** — add any product with your own name, colour and finish ("My kit"),
  and save looks. Both are stored in your browser.
- **Brush** — paint makeup by hand directly on the 3D model or the photo, with an eraser.
- **Live** — real-time try-on of the current look on your webcam feed.
- **Before / after** — split slider on the photo, toggle on the model and live view; download
  a PNG of any view.

Everything runs in the browser. Photos and scans are never uploaded anywhere, except when you
tick the box to create an AI glow-up, which sends your scan photo to Higgsfield for that one
request.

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

### AI glow-up (Higgsfield)

Set your Higgsfield API key in `.env.local` (git-ignored):

```bash
echo "HIGGSFIELD_API_KEY=your-key" >> .env.local
```

The request itself lives in `src/lib/server/glowup.ts` (`callHiggsfield`). It is not connected
yet: it needs Higgsfield's API reference (endpoint, auth and response format). Until then the
Glow-up tab says AI glow-up is off, and "Choose a photo" works for any after photo.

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
| Glow-up generation (server) | `src/app/api/glowup/route.ts`, `src/lib/server/glowup.ts` |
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
