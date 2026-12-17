import {
  CUPIDS_BOW,
  FACE_OVAL,
  FOREHEAD_CENTER,
  FacePoints,
  LIPS_INNER,
  LIPS_OUTER,
  NOSE_BRIDGE,
  SIDES,
  boundsOf,
  centroid,
  dist,
  lerp,
  resample,
  scaleAbout,
  traceClosed,
  traceOpen,
  type NormLandmark,
  type Pt,
  type Rect,
} from "../face/landmarks";
import type { AppliedProduct, Finish, Layers, Product, ProductType, Stroke } from "./catalog";
import { LAYER_ORDER } from "./catalog";
import { fromLab, hash2, hexLab, meanLab, smooth, toLab, type Lab } from "./pixel";

type Ctx = CanvasRenderingContext2D;
type Draw = (ctx: Ctx) => void;

interface Mask {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

let filterSupported: boolean | null = null;
/** Does this browser support CanvasRenderingContext2D.filter? (Older Safari does not.) */
export function canvasFilterSupported(): boolean {
  if (filterSupported === null) {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx || !("filter" in ctx)) filterSupported = false;
    else {
      ctx.filter = "blur(2px)";
      filterSupported = ctx.filter === "blur(2px)";
    }
  }
  return filterSupported;
}

/** Deterministic PRNG so hair strokes and sparkles don't shimmer between renders. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const norm = (p: Pt): Pt => {
  const l = Math.hypot(p.x, p.y) || 1;
  return { x: p.x / l, y: p.y / l };
};
const add = (a: Pt, b: Pt, s = 1): Pt => ({ x: a.x + b.x * s, y: a.y + b.y * s });
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });

const ROUGH_SKIN = 0.72;
const roughFor = (finish: Finish): number =>
  ({ matte: 0.9, satin: 0.5, dewy: 0.38, gloss: 0.14, shimmer: 0.32, metallic: 0.24 })[finish];

/**
 * Paints makeup onto a face photo using the face's landmarks.
 *
 * Every product covers a soft-edged region (a feathered mask) and changes the
 * colour of the skin under it in CIELAB, relative to that skin, so pores,
 * shading and highlights survive: makeup sitting on a face, not paint on a
 * picture. Liner, lashes and brow hairs are drawn as fine shapes on top. The renderer also
 * produces a roughness map so glossy and shimmery products catch the light on
 * the 3D model.
 */
export class MakeupRenderer {
  readonly output: HTMLCanvasElement;
  readonly roughness: HTMLCanvasElement;
  readonly base: HTMLCanvasElement;
  /** Base + product layers, before any brush strokes. */
  private readonly layered: HTMLCanvasElement;
  /** Base + layers + committed strokes. */
  private readonly committed: HTMLCanvasElement;
  private readonly pool: HTMLCanvasElement[] = [];
  private face: FacePoints | null = null;
  private up: Pt = { x: 0, y: -1 };
  /** Mean bare-skin colour (Lab) of the current photo. */
  private skin: Lab | null = null;
  private width = 0;
  private height = 0;
  private listeners = new Set<() => void>();

  constructor() {
    const make = () => document.createElement("canvas");
    this.output = make();
    this.roughness = make();
    this.base = make();
    this.layered = make();
    this.committed = make();
  }

  get points(): FacePoints | null {
    return this.face;
  }

  /** Be told whenever the output canvas changes. Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private notify() {
    for (const fn of this.listeners) fn();
  }

  /** Set the photo (or video frame) and its landmarks. */
  setBase(source: CanvasImageSource, width: number, height: number, landmarks: NormLandmark[]) {
    if (this.width !== width || this.height !== height) {
      for (const c of [this.output, this.roughness, this.base, this.layered, this.committed]) {
        c.width = width;
        c.height = height;
      }
      this.width = width;
      this.height = height;
    }
    const b = ctx2d(this.base);
    b.clearRect(0, 0, width, height);
    b.drawImage(source, 0, 0, width, height);
    this.face = new FacePoints(landmarks, width, height);
    this.up = norm(sub(this.face.at(10), this.face.at(152)));
    this.skin = this.sampleSkin();
  }

  /** Render product layers, then strokes. */
  render(layers: Layers, products: Map<string, Product>, strokes: Stroke[]) {
    this.renderLayers(layers, products);
    this.renderStrokes(strokes);
  }

  renderLayers(layers: Layers, products: Map<string, Product>) {
    if (!this.face) return;
    const out = ctx2d(this.layered);
    out.globalCompositeOperation = "source-over";
    out.globalAlpha = 1;
    out.clearRect(0, 0, this.width, this.height);
    out.drawImage(this.base, 0, 0);

    const rough = ctx2d(this.roughness);
    rough.globalCompositeOperation = "source-over";
    rough.globalAlpha = 1;
    rough.fillStyle = gray(ROUGH_SKIN);
    rough.fillRect(0, 0, this.width, this.height);

    for (const type of LAYER_ORDER) {
      const applied = layers[type];
      if (!applied || !applied.visible || applied.intensity <= 0) continue;
      const product = products.get(applied.productId);
      if (!product) continue;
      this.renderProduct(type, product, applied, out, rough);
    }
  }

  /** Re-apply all brush strokes on top of the product layers. */
  renderStrokes(strokes: Stroke[]) {
    const c = ctx2d(this.committed);
    c.clearRect(0, 0, this.width, this.height);
    c.drawImage(this.layered, 0, 0);
    for (const s of strokes) this.drawStroke(c, s);
    const o = ctx2d(this.output);
    o.clearRect(0, 0, this.width, this.height);
    o.drawImage(this.committed, 0, 0);
    this.notify();
  }

  /** Show an in-progress stroke without re-rendering everything. */
  previewStroke(stroke: Stroke) {
    const o = ctx2d(this.output);
    o.clearRect(0, 0, this.width, this.height);
    o.drawImage(this.committed, 0, 0);
    this.drawStroke(o, stroke);
    this.notify();
  }

  // -------------------------------------------------------------------------
  // Canvas plumbing
  // -------------------------------------------------------------------------

  private slot(i: number, w: number, h: number): HTMLCanvasElement {
    let c = this.pool[i];
    if (!c) {
      c = document.createElement("canvas");
      this.pool[i] = c;
    }
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    } else {
      const ctx = ctx2d(c);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.filter = "none";
      ctx.clearRect(0, 0, w, h);
    }
    return c;
  }

  /** Draw src onto dst blurred by radius (CSS filter, or a downscale fallback). */
  private blurDraw(dst: Ctx, src: HTMLCanvasElement, radius: number, dx = 0, dy = 0) {
    if (radius < 0.5) {
      dst.drawImage(src, dx, dy);
      return;
    }
    if (canvasFilterSupported()) {
      const prev = dst.filter;
      dst.filter = `blur(${radius.toFixed(2)}px)`;
      dst.drawImage(src, dx, dy);
      dst.filter = prev;
      return;
    }
    const k = Math.max(1, radius / 1.2);
    const tw = Math.max(1, Math.ceil(src.width / k));
    const th = Math.max(1, Math.ceil(src.height / k));
    const tmp = this.slot(9, tw, th);
    const t = ctx2d(tmp);
    t.imageSmoothingQuality = "high";
    t.drawImage(src, 0, 0, tw, th);
    dst.imageSmoothingQuality = "high";
    dst.drawImage(tmp, 0, 0, tw, th, dx, dy, src.width, src.height);
  }

  private clampRect(r: Rect): Rect | null {
    const x = Math.max(0, Math.floor(r.x));
    const y = Math.max(0, Math.floor(r.y));
    const x2 = Math.min(this.width, Math.ceil(r.x + r.w));
    const y2 = Math.min(this.height, Math.ceil(r.y + r.h));
    if (x2 - x < 2 || y2 - y < 2) return null;
    return { x, y, w: x2 - x, h: y2 - y };
  }

  /** Build a feathered alpha mask from shapes, optionally cutting other shapes out. */
  private mask(bounds: Rect, feather: number, draw: Draw, cut?: { draw: Draw; feather: number }): Mask | null {
    const pad = feather * 2.5 + 2;
    const r = this.clampRect({ x: bounds.x - pad, y: bounds.y - pad, w: bounds.w + pad * 2, h: bounds.h + pad * 2 });
    if (!r) return null;
    const raw = this.slot(0, r.w, r.h);
    const rc = ctx2d(raw);
    rc.setTransform(1, 0, 0, 1, -r.x, -r.y);
    rc.fillStyle = "#fff";
    rc.strokeStyle = "#fff";
    draw(rc);
    rc.setTransform(1, 0, 0, 1, 0, 0);

    const m = this.slot(1, r.w, r.h);
    const mc = ctx2d(m);
    this.blurDraw(mc, raw, feather);

    if (cut) {
      rc.clearRect(0, 0, r.w, r.h);
      rc.setTransform(1, 0, 0, 1, -r.x, -r.y);
      cut.draw(rc);
      rc.setTransform(1, 0, 0, 1, 0, 0);
      mc.globalCompositeOperation = "destination-out";
      this.blurDraw(mc, raw, cut.feather);
      mc.globalCompositeOperation = "source-over";
    }
    return { canvas: m, ...r };
  }

  /** Paint an effect through a mask onto the target with a blend mode. */
  private composite(target: Ctx, mask: Mask, paint: Draw, op: GlobalCompositeOperation, alpha: number) {
    if (alpha <= 0.001) return;
    const e = this.slot(2, mask.w, mask.h);
    const ec = ctx2d(e);
    ec.setTransform(1, 0, 0, 1, -mask.x, -mask.y);
    paint(ec);
    ec.setTransform(1, 0, 0, 1, 0, 0);
    ec.filter = "none";
    ec.globalAlpha = 1;
    ec.globalCompositeOperation = "destination-in";
    ec.drawImage(mask.canvas, 0, 0);
    ec.globalCompositeOperation = "source-over";
    target.save();
    target.globalCompositeOperation = op;
    target.globalAlpha = Math.min(1, alpha);
    target.drawImage(e, mask.x, mask.y);
    target.restore();
  }

  /** Paint soft (blurred) shapes into ctx, which is already translated to mask space. */
  private softShapes(ctx: Ctx, mask: Mask, radius: number, draw: Draw) {
    const tmp = this.slot(3, mask.w, mask.h);
    const t = ctx2d(tmp);
    t.setTransform(1, 0, 0, 1, -mask.x, -mask.y);
    draw(t);
    t.setTransform(1, 0, 0, 1, 0, 0);
    this.blurDraw(ctx, tmp, radius, mask.x, mask.y);
  }

  private solid = (color: string) => (ctx: Ctx) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, this.width, this.height);
  };

  private roughen(rough: Ctx, mask: Mask, value: number, alpha: number) {
    this.composite(rough, mask, this.solid(gray(value)), "source-over", alpha);
  }

  // -------------------------------------------------------------------------
  // Pixel operations (Lab colour, keeps the photo's texture and shading)
  // -------------------------------------------------------------------------

  /** A mask's alpha, optionally times shapes painted through it, as numbers. */
  private field(mask: Mask, paint?: Draw): Field {
    const { w, h } = mask;
    let src = mask.canvas;
    if (paint) {
      const e = this.slot(2, w, h);
      const ec = ctx2d(e);
      ec.setTransform(1, 0, 0, 1, -mask.x, -mask.y);
      paint(ec);
      ec.setTransform(1, 0, 0, 1, 0, 0);
      ec.globalCompositeOperation = "destination-in";
      ec.drawImage(mask.canvas, 0, 0);
      ec.globalCompositeOperation = "source-over";
      src = e;
    }
    const d = ctx2d(src).getImageData(0, 0, w, h).data;
    const alpha = new Float32Array(w * h);
    for (let p = 0; p < alpha.length; p++) alpha[p] = d[p * 4 + 3] / 255;
    return { x: mask.x, y: mask.y, w, h, alpha };
  }

  /** Add k × src into dst where their rectangles overlap. */
  private addField(dst: Field, src: Field, k: number) {
    for (let y = 0; y < src.h; y++) {
      const dy = src.y + y - dst.y;
      if (dy < 0 || dy >= dst.h) continue;
      for (let x = 0; x < src.w; x++) {
        const dx = src.x + x - dst.x;
        if (dx < 0 || dx >= dst.w) continue;
        const q = dy * dst.w + dx;
        dst.alpha[q] = Math.min(1, dst.alpha[q] + src.alpha[y * src.w + x] * k);
      }
    }
  }

  /** The current layered image, blurred, over a rectangle. */
  private blurredData(r: Rect, radius: number): Uint8ClampedArray {
    const c = this.slot(5, r.w, r.h);
    const cc = ctx2d(c);
    this.blurDraw(cc, this.layered, radius, -r.x, -r.y);
    return cc.getImageData(0, 0, r.w, r.h).data;
  }

  /**
   * Shift the colour of skin toward a product's colour, the way a sheer
   * product does: the shift is relative to the skin underneath, so shading,
   * pores and highlights all survive. Lightening is damped (pigment on skin
   * darkens and tints far more readily than it lightens).
   */
  private tint(target: Ctx, f: Field, shade: Lab, o: TintOpts) {
    if (o.amount <= 0.001) return;
    const img = target.getImageData(f.x, f.y, f.w, f.h);
    const d = img.data;
    const ref = o.ref ?? meanLab(d, f.alpha);
    if (!ref) return;
    let dL = shade.L - ref.L;
    dL = dL > 0 ? dL * (o.kLup ?? 0.3) : dL * (o.kL ?? 0.9);
    if (o.maxL !== undefined) dL = Math.min(dL, o.maxL);
    const kAB = o.kAB ?? 1;
    const da = (shade.a - ref.a) * kAB;
    const db = (shade.b - ref.b) * kAB;
    const lab = new Float32Array(3);
    const { alpha, w: fw } = f;
    for (let p = 0; p < alpha.length; p++) {
      const w = alpha[p] * o.amount;
      if (w < 0.003) continue;
      const i = p * 4;
      toLab(d, i, lab);
      let L = lab[0] + dL * w;
      if (o.sheen) L += w * o.sheen * smooth(-6, 12, lab[0] - ref.L) * (1 - L / 110);
      if (o.sparkle) {
        const h = hash2(f.x + (p % fw), f.y + ((p / fw) | 0));
        if (h > 0.982) L += w * o.sparkle * ((h - 0.982) / 0.018) * (100 - L) * 0.55;
      }
      fromLab(L, lab[1] + da * w, lab[2] + db * w, d, i);
    }
    target.putImageData(img, f.x, f.y);
  }

  /**
   * Replace colour, as an opaque product (lipstick) does, keeping a share of
   * the lightness variation so the lips keep their lines, volume and shine.
   */
  private recolor(target: Ctx, f: Field, shade: Lab, o: RecolorOpts) {
    if (o.amount <= 0.001) return;
    const img = target.getImageData(f.x, f.y, f.w, f.h);
    const d = img.data;
    const mean = meanLab(d, f.alpha, 0.3) ?? meanLab(d, f.alpha);
    if (!mean) return;
    const lab = new Float32Array(3);
    const { alpha, w: fw } = f;
    for (let p = 0; p < alpha.length; p++) {
      const w = alpha[p] * o.amount;
      if (w < 0.003) continue;
      const i = p * 4;
      toLab(d, i, lab);
      let dl = lab[0] - mean.L;
      if (dl > 0) dl *= o.highlightKeep;
      let L = shade.L + dl * o.contrast;
      if (o.gloss) L += o.gloss * Math.max(0, lab[0] - mean.L - 3) * 1.4;
      if (o.sparkle) {
        const h = hash2(f.x + (p % fw), f.y + ((p / fw) | 0));
        if (h > 0.975) L += o.sparkle * ((h - 0.975) / 0.025) * (100 - L) * 0.5;
      }
      const A = shade.a + (lab[1] - mean.a) * 0.25;
      const B = shade.b + (lab[2] - mean.b) * 0.25;
      fromLab(
        lab[0] + (Math.min(100, L) - lab[0]) * w,
        lab[1] + (A - lab[1]) * w,
        lab[2] + (B - lab[2]) * w,
        d,
        i,
      );
    }
    target.putImageData(img, f.x, f.y);
  }

  /** Mean skin colour from both cheeks and the forehead of the bare photo. */
  private sampleSkin(): Lab | null {
    const face = this.face!;
    const r = Math.max(2, Math.round(face.fw * 0.03));
    const centers = [
      face.at(FOREHEAD_CENTER),
      ...SIDES.map((s) => lerp(face.at(s.cheekApple[0]), face.at(s.cheekApple[1]), 0.6)),
    ];
    const ctx = ctx2d(this.base);
    const lab = new Float32Array(3);
    const all: [number, number, number][] = [];
    for (const c of centers) {
      const rect = this.clampRect({ x: c.x - r, y: c.y - r, w: r * 2, h: r * 2 });
      if (!rect) continue;
      const d = ctx.getImageData(rect.x, rect.y, rect.w, rect.h).data;
      for (let i = 0; i < d.length; i += 8) {
        toLab(d, i, lab);
        all.push([lab[0], lab[1], lab[2]]);
      }
    }
    if (all.length < 8) return null;
    all.sort((p, q) => p[0] - q[0]);
    const kept = all.slice(Math.floor(all.length * 0.2), Math.ceil(all.length * 0.8));
    const n = kept.length;
    return kept.reduce((m, s) => ({ L: m.L + s[0] / n, a: m.a + s[1] / n, b: m.b + s[2] / n }), { L: 0, a: 0, b: 0 });
  }

  // -------------------------------------------------------------------------
  // Products
  // -------------------------------------------------------------------------

  private renderProduct(type: ProductType, product: Product, applied: AppliedProduct, out: Ctx, rough: Ctx) {
    const a = Math.max(0, Math.min(1, applied.intensity));
    const args: ProductArgs = { product, a, style: applied.style, out, rough };
    switch (type) {
      case "foundation":
        return this.foundation(args);
      case "concealer":
        return this.concealer(args);
      case "contour":
        return this.contour(args);
      case "blush":
        return this.blush(args);
      case "highlighter":
        return this.highlighter(args);
      case "brows":
        return this.brows(args);
      case "eyeshadow":
        return this.eyeshadow(args);
      case "eyeliner":
        return this.eyeliner(args);
      case "mascara":
        return this.mascara(args);
      case "lipliner":
        return this.lipliner(args);
      case "lipstick":
        return this.lipstick(args);
      case "gloss":
        return this.gloss(args);
    }
  }

  private get f() {
    return this.face!;
  }

  private ovalPts(scale = 1) {
    return scaleAbout(this.f.pick(FACE_OVAL), scale);
  }

  private faceMask(feather: number, scale = 1) {
    const oval = this.ovalPts(scale);
    return this.mask(boundsOf(oval), feather, (c) => {
      c.beginPath();
      traceClosed(c, oval);
      c.fill();
    });
  }

  private browPoly(side: (typeof SIDES)[number]) {
    return [...this.f.pick(side.browUpper), ...this.f.pick(side.browLower).reverse()];
  }

  /**
   * Foundation, as a retoucher would do it: separate the skin into fine
   * texture (pores), mid-scale unevenness (blotches, redness, shadows under
   * the eyes) and large-scale shading. Fine texture mostly stays, unevenness
   * is evened out with coverage, shading stays, and the whole thing shifts
   * toward the foundation's colour relative to the skin. Hair, glasses and
   * anything else that isn't skin are left alone.
   */
  private foundation({ product, a, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const oval = this.ovalPts(0.985);
    const mask = this.mask(
      boundsOf(oval),
      fw * 0.035,
      (c) => {
        c.beginPath();
        traceClosed(c, oval);
        c.fill();
      },
      {
        feather: fw * 0.012,
        draw: (c) => {
          c.beginPath();
          for (const s of SIDES) {
            traceClosed(c, scaleAbout(this.f.pick(s.eye), 1.35));
            traceClosed(c, scaleAbout(this.browPoly(s), 1.12));
          }
          traceClosed(c, scaleAbout(this.f.pick(LIPS_OUTER), 1.05));
          c.fill();
        },
      },
    );
    if (!mask) return;
    this.roughen(rough, mask, roughFor(product.finish), a * 0.8);
    const ref = this.skin;
    if (!ref) return;

    const f = this.field(mask);
    const img = out.getImageData(f.x, f.y, f.w, f.h);
    const d = img.data;
    const fine = this.blurredData(f, Math.max(0.8, fw * 0.0045));
    const broad = this.blurredData(f, fw * 0.03);
    const shade = hexLab(product.shade);
    const cov = Math.min(1, a * 1.1);
    const shiftL = (shade.L - ref.L) * 0.4 * cov;
    const shiftA = (shade.a - ref.a) * 0.5 * cov;
    const shiftB = (shade.b - ref.b) * 0.5 * cov;
    const midKeep = 1 - 0.7 * cov;
    const texKeep = 1 - 0.3 * cov;
    const matte = product.finish === "matte";
    const dewy = product.finish === "dewy";
    const P = new Float32Array(3);
    const S = new Float32Array(3);
    const G = new Float32Array(3);
    for (let p = 0; p < f.alpha.length; p++) {
      const m = f.alpha[p];
      if (m < 0.003) continue;
      const i = p * 4;
      toLab(broad, i, G);
      // Is this skin? Compare the local average with the skin reference.
      const chroma = Math.hypot(G[1] - ref.a, G[2] - ref.b);
      const gate = (1 - smooth(10, 22, chroma)) * (1 - smooth(22, 38, Math.abs(G[0] - ref.L)));
      const w = m * gate;
      if (w < 0.003) continue;
      toLab(d, i, P);
      toLab(fine, i, S);
      let tex = P[0] - S[0];
      if (matte && tex > 0) tex *= 1 - 0.45 * cov; // knock back shine
      // Even out large-scale redness a little, too (around the nose, cheeks).
      const red = Math.max(0, G[1] - ref.a) * 0.35 * cov;
      let L = G[0] + shiftL + (S[0] - G[0]) * midKeep + tex * texKeep;
      if (dewy) L += cov * 5 * smooth(0, 12, G[0] - ref.L);
      // Lift shadows slightly: foundation reflects more light than bare skin.
      L += cov * 0.12 * Math.max(0, ref.L - G[0]);
      const A = G[1] + shiftA - red + (S[1] - G[1]) * midKeep + (P[1] - S[1]) * texKeep;
      const B = G[2] + shiftB + (S[2] - G[2]) * midKeep + (P[2] - S[2]) * texKeep;
      fromLab(P[0] + (L - P[0]) * w, P[1] + (A - P[1]) * w, P[2] + (B - P[2]) * w, d, i);
    }
    out.putImageData(img, f.x, f.y);
  }

  /** Lifts dark circles to the cheek's lightness and neutralises their colour. */
  private concealer({ product, a, out }: ProductArgs) {
    const { fw } = this.f;
    const ref = this.skin;
    if (!ref) return;
    const shade = hexLab(product.shade);
    for (const s of SIDES) {
      const lower = this.f.pick(s.lowerLid);
      const under = this.f.pick(s.underEye);
      // Push the lower edge down for a soft inverted triangle.
      const c0 = centroid(lower);
      const crescent = under.map((p) => add(p, sub(p, c0), 0.35));
      const poly = [...lower, ...crescent.reverse()];
      const mask = this.mask(
        boundsOf(poly),
        fw * 0.026,
        (c) => {
          c.beginPath();
          traceClosed(c, poly);
          c.fill();
        },
        {
          feather: fw * 0.006,
          draw: (c) => {
            c.beginPath();
            traceClosed(c, scaleAbout(this.f.pick(s.eye), 1.12));
            c.fill();
          },
        },
      );
      if (!mask) continue;
      const f = this.field(mask);
      const img = out.getImageData(f.x, f.y, f.w, f.h);
      const d = img.data;
      const broad = this.blurredData(f, fw * 0.02);
      const cov = Math.min(1, a * 1.15);
      const target = { L: ref.L + 2 + (shade.L - ref.L) * 0.25, a: ref.a + (shade.a - ref.a) * 0.3, b: ref.b + (shade.b - ref.b) * 0.3 };
      const P = new Float32Array(3);
      const G = new Float32Array(3);
      for (let p = 0; p < f.alpha.length; p++) {
        const w = f.alpha[p] * cov;
        if (w < 0.003) continue;
        const i = p * 4;
        toLab(d, i, P);
        toLab(broad, i, G);
        const lift = Math.max(0, target.L - G[0]) * 0.9;
        fromLab(
          P[0] + lift * w,
          P[1] + (target.a - G[1]) * 0.6 * w,
          P[2] + (target.b - G[2]) * 0.6 * w,
          d,
          i,
        );
      }
      out.putImageData(img, f.x, f.y);
    }
  }

  private contour({ product, a, style, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const mask = this.faceMask(fw * 0.02);
    if (!mask) return;
    const lines: Pt[][] = [];
    for (const s of SIDES) {
      const h = this.f.pick(s.hollow);
      lines.push([lerp(h[0], h[1], 0.35), h[1], h[2], lerp(h[2], h[3], 0.55)]);
      if (style !== "soft") {
        lines.push(this.f.pick(s.templeLine));
        lines.push(this.f.pick(s.jaw));
      }
    }
    const paint = (c: Ctx) =>
      this.softShapes(c, mask, fw * 0.045, (t) => {
        t.strokeStyle = "#fff";
        t.lineWidth = fw * 0.07;
        t.lineCap = "round";
        t.lineJoin = "round";
        for (const l of lines) {
          t.beginPath();
          traceOpen(t, l);
          t.stroke();
        }
      });
    // Contour only ever deepens; a shade lighter than the skin still shades a little.
    this.tint(out, this.field(mask, paint), hexLab(product.shade), {
      amount: a * 0.9,
      kL: 0.85,
      maxL: -7,
      kAB: 0.55,
      ref: this.skin ?? undefined,
    });
    if (product.finish !== "matte") this.roughen(rough, mask, roughFor(product.finish), a * 0.5);
  }

  private blush({ product, a, style, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const mask = this.faceMask(fw * 0.025);
    if (!mask) return;
    const blobs = SIDES.map((s) => {
      const A = this.f.at(s.cheekApple[0]);
      const B = this.f.at(s.cheekApple[1]);
      const T = this.f.at(s.temple);
      let C: Pt;
      let rx: number;
      let ry: number;
      if (style === "lifted") {
        C = lerp(lerp(A, B, 0.3), T, 0.18);
        rx = fw * 0.14;
        ry = fw * 0.075;
      } else if (style === "draped") {
        C = lerp(A, T, 0.38);
        rx = fw * 0.17;
        ry = fw * 0.07;
      } else {
        C = lerp(A, B, 0.45);
        rx = fw * 0.135;
        ry = fw * 0.1;
      }
      const angle = Math.atan2(T.y - C.y, T.x - C.x);
      return { C, rx, ry, angle };
    });
    const paint = (c: Ctx) => {
      for (const { C, rx, ry, angle } of blobs) {
        c.save();
        c.translate(C.x, C.y);
        c.rotate(angle);
        c.scale(1, ry / rx);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
        g.addColorStop(0, "rgba(255,255,255,0.9)");
        g.addColorStop(0.3, "rgba(255,255,255,0.7)");
        g.addColorStop(0.65, "rgba(255,255,255,0.28)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, rx, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    };
    const f = this.field(mask, paint);
    const shimmer = product.finish === "shimmer" || product.finish === "metallic";
    this.tint(out, f, hexLab(product.shade), {
      amount: a,
      kL: 0.6,
      kLup: 0.25,
      kAB: 0.95,
      ref: this.skin ?? undefined,
      sheen: shimmer ? 4 : 0,
      sparkle: shimmer ? 0.25 : 0,
    });
    if (shimmer) this.roughen(rough, mask, roughFor(product.finish), a * 0.6);
  }

  /** Light on the high points: brightens what's already lit, warmed by the shade. */
  private highlighter({ product, a, style, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const strokes: { pts: Pt[]; w: number }[] = [];
    const dots: { p: Pt; r: number }[] = [];
    for (const s of SIDES) {
      const cb = this.f.pick(s.cheekBone);
      // Sit slightly above the landmark row, on top of the cheekbone.
      strokes.push({ pts: cb.map((p) => add(p, this.up, fw * 0.012)), w: fw * 0.045 });
      dots.push({ p: lerp(this.f.at(s.innerCorner[0]), this.f.at(s.innerCorner[1]), 0.45), r: fw * 0.01 });
      if (style === "strobe") strokes.push({ pts: this.f.pick(s.browBone), w: fw * 0.03 });
    }
    if (style === "strobe") {
      strokes.push({ pts: this.f.pick(NOSE_BRIDGE.slice(0, 4)), w: fw * 0.025 });
      dots.push({ p: lerp(this.f.at(CUPIDS_BOW[0]), this.f.at(CUPIDS_BOW[1]), 0.4), r: fw * 0.012 });
      dots.push({ p: this.f.at(FOREHEAD_CENTER), r: fw * 0.045 });
    }
    const all = [...strokes.flatMap((s) => s.pts), ...dots.map((d) => d.p)];
    const mask = this.mask(boundsOf(all, fw * 0.06), fw * 0.028, (c) => {
      c.lineCap = "round";
      c.lineJoin = "round";
      for (const s of strokes) {
        c.lineWidth = s.w;
        c.beginPath();
        traceOpen(c, s.pts);
        c.stroke();
      }
      for (const d of dots) {
        c.beginPath();
        c.arc(d.p.x, d.p.y, d.r, 0, Math.PI * 2);
        c.fill();
      }
    });
    if (!mask) return;
    this.roughen(rough, mask, roughFor(product.finish), a);
    const f = this.field(mask);
    const shade = hexLab(product.shade);
    const ref = this.skin ?? meanLab(out.getImageData(f.x, f.y, f.w, f.h).data, f.alpha);
    if (!ref) return;
    const img = out.getImageData(f.x, f.y, f.w, f.h);
    const d = img.data;
    const lab = new Float32Array(3);
    const sparkle = product.finish === "satin" ? 0 : product.finish === "metallic" ? 0.35 : 0.25;
    for (let p = 0; p < f.alpha.length; p++) {
      const w = f.alpha[p] * a;
      if (w < 0.003) continue;
      const i = p * 4;
      toLab(d, i, lab);
      const lit = smooth(-10, 14, lab[0] - ref.L);
      let L = lab[0] + w * (7 + 9 * lit) * (1 - lab[0] / 108);
      if (sparkle) {
        const h = hash2(f.x + (p % f.w), f.y + ((p / f.w) | 0));
        if (h > 0.98) L += w * sparkle * ((h - 0.98) / 0.02) * (100 - L) * 0.6;
      }
      fromLab(L, lab[1] + (shade.a - lab[1]) * 0.18 * w, lab[2] + (shade.b - lab[2]) * 0.22 * w, d, i);
    }
    out.putImageData(img, f.x, f.y);
  }

  private brows({ product, a, out }: ProductArgs) {
    const { fw } = this.f;
    const rand = rng(7);
    const shade = hexLab(product.shade);
    for (const s of SIDES) {
      const poly = this.browPoly(s);
      const mask = this.mask(boundsOf(poly), fw * 0.007, (c) => {
        c.beginPath();
        traceClosed(c, scaleAbout(poly, 1.03));
        c.fill();
      });
      if (!mask) continue;
      // Fill: deepen toward the pencil colour, never lighten.
      this.tint(out, this.field(mask), shade, { amount: Math.min(1, a * 1.1), kL: 0.85, kLup: 0, kAB: 0.7 });
      const upper = resample(this.f.pick(s.browUpper).reverse(), 24); // inner → outer
      const lower = resample(this.f.pick(s.browLower).reverse(), 24);
      const hairs = (c: Ctx) => {
        c.strokeStyle = product.shade;
        c.lineCap = "round";
        c.lineWidth = Math.max(0.5, fw * 0.0015);
        for (let k = 0; k < 110; k++) {
          const t = rand();
          const across = rand();
          const i = Math.min(22, Math.floor(t * 23));
          const p = lerp(lerp(lower[i], upper[i], across), lerp(lower[i + 1], upper[i + 1], across), rand());
          const along = norm(sub(upper[i + 1], upper[i]));
          const lift = Math.max(0, 0.35 - t) * 2.2;
          const dir = norm(add(along, this.up, lift + 0.25));
          const len = fw * (0.016 + rand() * 0.012);
          c.beginPath();
          c.moveTo(p.x - dir.x * len * 0.5, p.y - dir.y * len * 0.5);
          c.lineTo(p.x + dir.x * len * 0.5, p.y + dir.y * len * 0.5);
          c.stroke();
        }
      };
      this.composite(out, mask, hairs, "multiply", a * 0.45);
    }
  }

  private eyeshadow({ product, a, style, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const N = 14;
    const height = style === "smoky" ? 2.25 : style === "extended" ? 1.95 : 1.6;
    const shade = hexLab(product.shade);
    const shimmer = product.finish === "shimmer" || product.finish === "metallic";

    for (const s of SIDES) {
      const rows = [s.upperLid, s.lidFold, s.crease, s.browLower].map((ids) => resample(this.f.pick(ids), N));
      const lid = rows[0];
      const rowAt = (h: number, i: number) => {
        const k = Math.min(2, Math.floor(h));
        return lerp(rows[k][i], rows[k + 1][i], h - k);
      };
      const shape = (h: number) => {
        const top = lid.map((_, i) => rowAt(h * (1 - 0.22 * (i / (N - 1))), i));
        const outward = sub(lid[0], lid[2]);
        const tipLen = style === "extended" ? 1.5 : 0.7;
        const tip = add(add(lid[0], outward, tipLen), this.up, style === "extended" ? fw * 0.025 : fw * 0.006);
        return [tip, ...lid, ...top.reverse()];
      };
      const eyeCut = {
        feather: fw * 0.003,
        draw: (c: Ctx) => {
          c.beginPath();
          traceClosed(c, this.f.pick(s.eye));
          c.fill();
        },
      };
      const region = (h: number, feather: number) => {
        const poly = shape(h);
        return this.mask(
          boundsOf(poly),
          feather,
          (c) => {
            c.beginPath();
            traceClosed(c, poly);
            c.fill();
          },
          eyeCut,
        );
      };
      // Colour is densest at the lash line and diffuses up toward the crease.
      const outerMask = region(height, fw * (style === "smoky" ? 0.03 : 0.022));
      if (!outerMask) continue;
      this.roughen(rough, outerMask, roughFor(product.finish), a * 0.9);
      const f = this.field(outerMask);
      const smoky = style === "smoky";
      for (let p = 0; p < f.alpha.length; p++) f.alpha[p] *= smoky ? 0.75 : 0.55;
      const innerMask = region(height * 0.5, fw * 0.014);
      if (innerMask) this.addField(f, this.field(innerMask), smoky ? 0.6 : 0.45);

      this.tint(out, f, shade, {
        amount: Math.min(1, a * (smoky ? 1.35 : 1.15)),
        kL: smoky ? 1 : 0.9,
        kLup: shimmer ? 0.55 : 0.35,
        kAB: 1,
        sheen: shimmer ? 7 : 0,
        sparkle: shimmer ? (product.finish === "metallic" ? 0.35 : 0.28) : 0,
      });

      if (style === "smoky") {
        const lower = this.f.pick(s.lowerLid).map((p) => add(p, this.up, -fw * 0.006));
        const smudge = this.mask(
          boundsOf(lower, fw * 0.02),
          fw * 0.009,
          (c) => {
            c.lineWidth = fw * 0.012;
            c.lineCap = "round";
            c.beginPath();
            traceOpen(c, lower.slice(0, 7));
            c.stroke();
          },
          eyeCut,
        );
        if (smudge) this.tint(out, this.field(smudge), shade, { amount: a * 0.8, kL: 0.9, kLup: 0.2 });
      }
    }
  }

  /** Lash-line curve, inner → outer, plus a unit normal pointing up off the eye. */
  private lashLine(ids: number[], n: number) {
    const line = resample(this.f.pick(ids), n).reverse();
    const normals = line.map((p, i) => {
      const prev = line[Math.max(0, i - 1)];
      const next = line[Math.min(n - 1, i + 1)];
      const t = norm(sub(next, prev));
      let nrm = { x: -t.y, y: t.x };
      if (nrm.x * this.up.x + nrm.y * this.up.y < 0) nrm = { x: -nrm.x, y: -nrm.y };
      return nrm;
    });
    return { line, normals };
  }

  private eyeliner({ product, a, style, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const thick = { tight: 0.028, classic: 0.055, wing: 0.065, cat: 0.08 }[style ?? "classic"] ?? 0.055;
    for (const s of SIDES) {
      const n = 18;
      const { line, normals } = this.lashLine(s.upperLid, n);
      const eyeW = dist(line[0], line[n - 1]);
      const top: Pt[] = [];
      const bottom: Pt[] = [];
      line.forEach((p, i) => {
        const t = i / (n - 1);
        const th = thick * eyeW * (0.25 + 0.75 * Math.pow(t, 0.8));
        top.push(add(p, normals[i], th));
        bottom.push(add(p, normals[i], -th * 0.18));
      });
      const outer = line[n - 1];
      const dir = norm(sub(outer, line[n - 3]));
      let tip: Pt;
      if (style === "wing" || style === "cat") {
        const lift = style === "cat" ? 0.62 : 0.45;
        const len = eyeW * (style === "cat" ? 0.42 : 0.3);
        tip = add(outer, norm(add(dir, this.up, lift)), len);
      } else {
        tip = add(outer, dir, eyeW * 0.05);
      }
      const poly = [...bottom, tip, ...top.reverse()];
      const mask = this.mask(boundsOf(poly), Math.max(0.6, fw * 0.0022), (c) => {
        c.beginPath();
        c.moveTo(poly[0].x, poly[0].y);
        for (const p of poly.slice(1)) c.lineTo(p.x, p.y);
        c.closePath();
        c.fill();
      });
      if (!mask) continue;
      this.composite(out, mask, this.solid(product.shade), "source-over", a * 0.95);
      this.roughen(rough, mask, roughFor(product.finish), a);
    }
  }

  /**
   * Mascara as it reads in a front-on photo: a darker, denser lash line and a
   * soft fringe of fine lashes in loose clumps, most of them short because
   * they curl toward the camera. A few longer ones at the outer corner.
   */
  private mascara({ product, a, style, out }: ProductArgs) {
    const { fw } = this.f;
    const cfg = {
      natural: { count: 70, len: 0.1, width: 0.0011, root: 0.0032 },
      volume: { count: 95, len: 0.13, width: 0.0014, root: 0.0042 },
      dramatic: { count: 120, len: 0.17, width: 0.0017, root: 0.005 },
    }[style ?? "volume"] ?? { count: 95, len: 0.13, width: 0.0014, root: 0.0042 };
    const rand = rng(31);

    for (const s of SIDES) {
      const upper = this.lashLine(s.upperLid, 60);
      const lower = this.lashLine(s.lowerLid, 40);
      const last = upper.line.length - 1;
      const eyeW = dist(upper.line[0], upper.line[last]);
      const outward = norm(sub(upper.line[last], upper.line[0]));
      const bounds = boundsOf(upper.line.concat(lower.line), eyeW * cfg.len * 1.8);
      const mask = this.mask(bounds, 0, (c) => c.fillRect(bounds.x, bounds.y, bounds.w, bounds.h));
      if (!mask) continue;

      /** One lash: a tapered curve, thick at the root and fine at the tip. */
      const lash = (c: Ctx, root: Pt, dir: Pt, curl: Pt, len: number, w: number) => {
        const tip = add(root, norm(add(dir, curl, 0.9)), len);
        const ctrl = add(root, dir, len * 0.5);
        const side = { x: -dir.y, y: dir.x };
        c.beginPath();
        c.moveTo(root.x + side.x * w, root.y + side.y * w);
        c.quadraticCurveTo(ctrl.x + side.x * w * 0.35, ctrl.y + side.y * w * 0.35, tip.x, tip.y);
        c.quadraticCurveTo(ctrl.x - side.x * w * 0.35, ctrl.y - side.y * w * 0.35, root.x - side.x * w, root.y - side.y * w);
        c.closePath();
        c.fill();
      };

      const upperLashes = (c: Ctx) =>
        this.softShapes(c, mask, Math.max(0.35, fw * 0.0009), (t) => {
          t.fillStyle = product.shade;
          t.strokeStyle = product.shade;
          t.lineCap = "round";
          t.lineJoin = "round";
          // Dense root line: most of what mascara does from the front.
          t.lineWidth = fw * cfg.root;
          t.beginPath();
          traceOpen(t, upper.line.slice(6));
          t.stroke();

          // Loose clumps: lashes gather around a few centres along the lid.
          const clumps = Math.round(cfg.count / 5);
          for (let k = 0; k < cfg.count; k++) {
            const clump = Math.floor(rand() * clumps);
            const centre = 0.12 + ((clump + 0.5) / clumps) * 0.88;
            const t01 = Math.max(0.1, Math.min(1, centre + (rand() - 0.5) * (0.9 / clumps)));
            const i = Math.min(last, Math.round(t01 * last));
            const nrm = upper.normals[i];
            // Inner lashes stand up; outer ones fan outward.
            const flare = (t01 - 0.35) * 1.6 + (rand() - 0.5) * 0.3;
            const dir = norm(add(nrm, outward, flare));
            const profile = 0.35 + 0.65 * Math.pow(t01, 1.4);
            const len = eyeW * cfg.len * profile * (0.55 + rand() * 0.6);
            lash(t, upper.line[i], dir, nrm, len, fw * cfg.width * (0.7 + rand() * 0.6));
          }
        });

      const lowerLashes = (c: Ctx) =>
        this.softShapes(c, mask, Math.max(0.35, fw * 0.0009), (t) => {
          t.fillStyle = product.shade;
          const lastL = lower.line.length - 1;
          for (let k = 0; k < 18; k++) {
            const t01 = 0.45 + rand() * 0.53;
            const i = Math.min(lastL, Math.round(t01 * lastL));
            const down = { x: -lower.normals[i].x, y: -lower.normals[i].y };
            const dir = norm(add(down, outward, (t01 - 0.3) * 1.4));
            const len = eyeW * cfg.len * 0.28 * (0.6 + rand() * 0.6);
            lash(t, lower.line[i], dir, down, len, fw * cfg.width * 0.5);
          }
        });

      this.composite(out, mask, upperLashes, "multiply", a * 0.7);
      this.composite(out, mask, upperLashes, "source-over", a * 0.55);
      this.composite(out, mask, lowerLashes, "multiply", a * 0.4);
    }
  }

  private lipMask(feather: number) {
    const { fw } = this.f;
    const outer = this.f.pick(LIPS_OUTER);
    return this.mask(
      boundsOf(outer),
      feather,
      (c) => {
        c.beginPath();
        traceClosed(c, outer);
        c.fill();
      },
      {
        feather: fw * 0.003,
        draw: (c) => {
          c.beginPath();
          traceClosed(c, this.f.pick(LIPS_INNER));
          c.fill();
        },
      },
    );
  }

  private lipHighlights = (ctx: Ctx) => {
    const f = this.f;
    const width = dist(f.at(61), f.at(291));
    const spots = [
      { c: lerp(f.at(17), f.at(14), 0.42), rx: width * 0.2, ry: width * 0.05 },
      { c: lerp(f.at(0), f.at(13), 0.45), rx: width * 0.1, ry: width * 0.03 },
    ];
    for (const { c, rx, ry } of spots) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, "rgba(255,255,255,0.95)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
    }
  };

  private lipliner({ product, a, out }: ProductArgs) {
    const { fw } = this.f;
    const outer = this.f.pick(LIPS_OUTER);
    const mask = this.mask(boundsOf(outer, fw * 0.02), fw * 0.004, (c) => {
      c.lineWidth = fw * 0.01;
      c.lineJoin = "round";
      c.beginPath();
      traceClosed(c, outer);
      c.stroke();
    });
    if (!mask) return;
    this.recolor(out, this.field(mask), hexLab(product.shade), { amount: a * 0.75, contrast: 0.8, highlightKeep: 0.5 });
  }

  private lipstick({ product, a, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const mask = this.lipMask(fw * 0.0035);
    if (!mask) return;
    const finish = product.finish;
    const glossy = finish === "gloss";
    const sparkly = finish === "shimmer" || finish === "metallic";
    this.recolor(out, this.field(mask), hexLab(product.shade), {
      amount: Math.min(1, a * 1.08),
      contrast: finish === "matte" ? 0.85 : 0.95,
      highlightKeep: finish === "matte" ? 0.45 : glossy ? 1 : 0.8,
      gloss: glossy ? 0.8 : finish === "satin" ? 0.2 : 0,
      sparkle: sparkly ? (finish === "metallic" ? 0.5 : 0.35) : 0,
    });
    if (glossy) this.composite(out, mask, this.lipHighlights, "screen", a * 0.3);
    this.roughen(rough, mask, roughFor(finish), a);
  }

  /** A clear or sheer top coat: a whisper of colour and a lot of shine. */
  private gloss({ product, a, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const mask = this.lipMask(fw * 0.004);
    if (!mask) return;
    const f = this.field(mask);
    const shade = hexLab(product.shade);
    const chroma = Math.hypot(shade.a, shade.b);
    if (chroma > 8) this.tint(out, f, shade, { amount: a * 0.45, kL: 0.4, kLup: 0.25, kAB: 0.7 });
    // Boost the lips' own highlights: that's what a wet coat does.
    const img = out.getImageData(f.x, f.y, f.w, f.h);
    const d = img.data;
    const mean = meanLab(d, f.alpha, 0.3);
    if (mean) {
      const lab = new Float32Array(3);
      const sparkle = product.finish === "shimmer";
      for (let p = 0; p < f.alpha.length; p++) {
        const w = f.alpha[p] * a;
        if (w < 0.003) continue;
        const i = p * 4;
        toLab(d, i, lab);
        let L = lab[0] + w * (Math.max(0, lab[0] - mean.L - 2) * 1.3 + 2.5);
        if (sparkle) {
          const h = hash2(f.x + (p % f.w), f.y + ((p / f.w) | 0));
          if (h > 0.975) L += w * 0.4 * ((h - 0.975) / 0.025) * (100 - L) * 0.5;
        }
        fromLab(Math.min(100, L), lab[1], lab[2], d, i);
      }
      out.putImageData(img, f.x, f.y);
    }
    this.composite(out, mask, this.lipHighlights, "screen", a * 0.45);
    this.roughen(rough, mask, 0.06, a);
  }

  // -------------------------------------------------------------------------
  // Brush strokes
  // -------------------------------------------------------------------------

  private drawStroke(target: Ctx, s: Stroke) {
    if (!this.face || s.points.length === 0) return;
    const { fw } = this.face;
    const pts = s.points.map(([u, v]) => ({ x: u * this.width, y: v * this.height }));
    const width = Math.max(1, s.size * fw);
    const soft = s.softness * width * 0.45;
    const mask = this.mask(boundsOf(pts, width / 2 + 2), soft, (c) => {
      c.lineCap = "round";
      c.lineJoin = "round";
      c.lineWidth = width;
      c.beginPath();
      if (pts.length === 1) {
        c.arc(pts[0].x, pts[0].y, width / 2, 0, Math.PI * 2);
        c.fill();
      } else {
        traceOpen(c, pts);
        c.stroke();
      }
    });
    if (!mask) return;
    if (s.erase) {
      this.composite(target, mask, (c) => c.drawImage(this.layered, 0, 0), "source-over", 1);
      return;
    }
    const shimmer = s.finish === "shimmer" || s.finish === "metallic";
    this.tint(target, this.field(mask), hexLab(s.color), {
      amount: s.opacity * 1.2,
      kL: 0.9,
      kLup: 0.4,
      kAB: 1,
      sheen: shimmer ? 5 : 0,
      sparkle: shimmer ? 0.3 : 0,
    });
  }
}

interface Field {
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: Float32Array;
}

interface TintOpts {
  amount: number;
  /** Share of a darkening shift to apply. */
  kL?: number;
  /** Share of a lightening shift to apply. */
  kLup?: number;
  /** Cap on the lightness shift (e.g. -7: always deepen at least this much). */
  maxL?: number;
  /** Share of the colour (a, b) shift to apply. */
  kAB?: number;
  /** Colour to shift from; defaults to the mean colour under the field. */
  ref?: Lab;
  /** Extra lift on already-bright areas (shimmer catching light). */
  sheen?: number;
  /** Fine glints. */
  sparkle?: number;
}

interface RecolorOpts {
  amount: number;
  /** How much of the lips' lightness variation to keep. */
  contrast: number;
  /** How much of the lips' highlights to keep (matte flattens them). */
  highlightKeep: number;
  gloss?: number;
  sparkle?: number;
}

interface ProductArgs {
  product: Product;
  a: number;
  style?: string;
  out: Ctx;
  rough: Ctx;
}

function ctx2d(c: HTMLCanvasElement): Ctx {
  return c.getContext("2d")!;
}

function gray(v: number) {
  const n = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `rgb(${n},${n},${n})`;
}
