# Foundation — virtual makeup studio

Scan your face with your camera, get a 3D model of it, and try makeup on that model.

- **Scan** — a guided camera scan (or a photo upload) tracks 478 points on your face with
  MediaPipe Face Landmarker. It captures automatically once you're centred, front-on and still.
- **Model** — the landmarks become a smooth 3D mesh (Loop-subdivided, with feathered edges)
  textured with your photo. Rotate and zoom it; glossy and shimmery products catch the light
  as it turns.
- **Makeup** — 12 product types (foundation, concealer, contour, blush, highlighter, brows,
  eyeshadow, eyeliner, mascara, lip liner, lipstick, gloss), 90+ shades, intensity and style
  controls (winged liner, smoky shadow, lifted blush…), six one-click looks, undo/redo.
- **Shade match** — samples your skin and suggests the closest foundation shades and undertone.
- **Your own products** — add any product with your own name, colour and finish ("My kit"),
  and save looks. Both are stored in your browser.
- **Brush** — paint makeup by hand directly on the 3D model or the photo, with an eraser.
- **Live** — real-time try-on of the current look on your webcam feed.
- **Before / after** — split slider on the photo, toggle on the model and live view; download
  a PNG of any view.

Everything runs in the browser. Photos and scans are never uploaded anywhere.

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
| Products, looks, styles | `src/lib/makeup/catalog.ts` |
| Skin analysis and shade matching (CIELAB) | `src/lib/makeup/color.ts` |
| 3D viewer (three.js), painting by ray-casting to texture coordinates | `src/components/FaceViewer3D.tsx` |
| Camera scan flow | `src/components/Scanner.tsx` |
| Live try-on | `src/components/LiveView.tsx` |
| Studio state, undo/redo, panels | `src/components/Studio.tsx` and siblings |

Makeup is painted onto the scan photo in 2D using the landmarks, and that photo is the 3D
model's texture, so every product lands in the same place on the photo, the model and the
live view. Each product is a soft-edged region filled with colour through blend modes
(`multiply`, `soft-light`, `color`, `screen`) that keep the skin's texture showing through.

## Credits

- Face mesh topology from MediaPipe's canonical face model (Apache-2.0, Google LLC).
- Face tracking: [@mediapipe/tasks-vision](https://www.npmjs.com/package/@mediapipe/tasks-vision).
- 3D: [three.js](https://threejs.org). Framework: [Next.js](https://nextjs.org).
