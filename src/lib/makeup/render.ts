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
import { luminance, rgba } from "./color";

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
 * Every product is drawn as a soft-edged region (a feathered mask) filled with
 * colour through a blend mode that keeps the skin's texture, the same way
 * makeup sits on skin rather than covering it like paint. The renderer also
 * produces a roughness map so glossy and shimmery products catch the light on
 * the 3D model.
 */
export class MakeupRenderer {
  readonly output: HTMLCanvasElement;
  readonly roughness: HTMLCanvasElement;
  readonly base: HTMLCanvasElement;
  private readonly blurred: HTMLCanvasElement;
  /** Base + product layers, before any brush strokes. */
  private readonly layered: HTMLCanvasElement;
  /** Base + layers + committed strokes. */
  private readonly committed: HTMLCanvasElement;
  private readonly pool: HTMLCanvasElement[] = [];
  private sparkle: CanvasPattern | null = null;
  private face: FacePoints | null = null;
  private up: Pt = { x: 0, y: -1 };
  private width = 0;
  private height = 0;
  private listeners = new Set<() => void>();

  constructor() {
    const make = () => document.createElement("canvas");
    this.output = make();
    this.roughness = make();
    this.base = make();
    this.blurred = make();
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
      for (const c of [this.output, this.roughness, this.base, this.blurred, this.layered, this.committed]) {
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

    const blur = ctx2d(this.blurred);
    blur.clearRect(0, 0, width, height);
    this.blurDraw(blur, this.base, this.face.fw * 0.012);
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

  private sparkles = (ctx: Ctx) => {
    if (!this.sparkle) this.sparkle = makeSparkle(ctx);
    if (!this.sparkle) return;
    ctx.fillStyle = this.sparkle;
    ctx.fillRect(0, 0, this.width, this.height);
  };

  /** Photo highlights only (for wet-look gloss). */
  private specular = (ctx: Ctx) => {
    if (!canvasFilterSupported()) return;
    ctx.filter = "grayscale(1) brightness(0.86) contrast(4.2)";
    ctx.drawImage(this.base, 0, 0);
    ctx.filter = "none";
  };

  private roughen(rough: Ctx, mask: Mask, value: number, alpha: number) {
    this.composite(rough, mask, this.solid(gray(value)), "source-over", alpha);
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
    this.composite(out, mask, (c) => c.drawImage(this.blurred, 0, 0), "source-over", a * 0.6);
    this.composite(out, mask, this.solid(product.shade), "source-over", a * 0.26);
    this.composite(out, mask, this.solid(product.shade), "soft-light", a * 0.4);
    this.roughen(rough, mask, roughFor(product.finish), a * 0.8);
  }

  private concealer({ product, a, out }: ProductArgs) {
    const { fw } = this.f;
    for (const s of SIDES) {
      const lower = this.f.pick(s.lowerLid);
      const under = this.f.pick(s.underEye);
      // Push the lower edge down a touch for a soft crescent.
      const c0 = centroid(lower);
      const crescent = under.map((p) => add(p, sub(p, c0), 0.15));
      const poly = [...lower, ...crescent.reverse()];
      const mask = this.mask(
        boundsOf(poly),
        fw * 0.022,
        (c) => {
          c.beginPath();
          traceClosed(c, poly);
          c.fill();
        },
        {
          feather: fw * 0.004,
          draw: (c) => {
            c.beginPath();
            traceClosed(c, scaleAbout(this.f.pick(s.eye), 1.05));
            c.fill();
          },
        },
      );
      if (!mask) continue;
      this.composite(out, mask, (c) => c.drawImage(this.blurred, 0, 0), "source-over", a * 0.5);
      this.composite(out, mask, this.solid(product.shade), "source-over", a * 0.3);
      this.composite(out, mask, this.solid(product.shade), "soft-light", a * 0.4);
      this.composite(out, mask, this.solid(product.shade), "screen", a * 0.12);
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
      this.softShapes(c, mask, fw * 0.04, (t) => {
        t.strokeStyle = product.shade;
        t.lineWidth = fw * 0.075;
        t.lineCap = "round";
        t.lineJoin = "round";
        for (const l of lines) {
          t.beginPath();
          traceOpen(t, l);
          t.stroke();
        }
      });
    this.composite(out, mask, paint, "multiply", a * 0.65);
    this.composite(out, mask, paint, "source-over", a * 0.14);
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
        rx = fw * 0.105;
        ry = fw * 0.085;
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
        g.addColorStop(0, rgba(product.shade, 1));
        g.addColorStop(0.45, rgba(product.shade, 0.7));
        g.addColorStop(1, rgba(product.shade, 0));
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, rx, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    };
    this.composite(out, mask, paint, "multiply", a * 0.42);
    this.composite(out, mask, paint, "soft-light", a * 0.55);
    this.composite(out, mask, paint, "source-over", a * 0.2);
    if (product.finish === "shimmer" || product.finish === "metallic") {
      const glowMask = this.mask(mask, 0, (c) => {
        paint(c);
      });
      if (glowMask) {
        this.composite(out, glowMask, this.sparkles, "screen", a * 0.3);
        this.roughen(rough, glowMask, roughFor(product.finish), a * 0.6);
      }
    }
  }

  private highlighter({ product, a, style, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const strokes: { pts: Pt[]; w: number }[] = [];
    const dots: { p: Pt; r: number }[] = [];
    for (const s of SIDES) {
      const cb = this.f.pick(s.cheekBone);
      // Sit slightly above the landmark row, on top of the cheekbone.
      strokes.push({ pts: cb.map((p) => add(p, this.up, fw * 0.01)), w: fw * 0.05 });
      dots.push({ p: lerp(this.f.at(s.innerCorner[0]), this.f.at(s.innerCorner[1]), 0.45), r: fw * 0.012 });
      if (style === "strobe") {
        strokes.push({ pts: this.f.pick(s.browBone), w: fw * 0.03 });
      }
    }
    if (style === "strobe") {
      strokes.push({ pts: this.f.pick(NOSE_BRIDGE.slice(0, 4)), w: fw * 0.03 });
      dots.push({ p: lerp(this.f.at(CUPIDS_BOW[0]), this.f.at(CUPIDS_BOW[1]), 0.4), r: fw * 0.014 });
      dots.push({ p: this.f.at(FOREHEAD_CENTER), r: fw * 0.05 });
    }
    const all = [...strokes.flatMap((s) => s.pts), ...dots.map((d) => d.p)];
    const mask = this.mask(boundsOf(all, fw * 0.06), fw * 0.025, (c) => {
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
    this.composite(out, mask, this.solid(product.shade), "screen", a * 0.42);
    this.composite(out, mask, this.solid(product.shade), "soft-light", a * 0.5);
    if (product.finish !== "satin") this.composite(out, mask, this.sparkles, "screen", a * 0.55);
    this.roughen(rough, mask, roughFor(product.finish), a);
  }

  private brows({ product, a, out }: ProductArgs) {
    const { fw } = this.f;
    const rand = rng(7);
    for (const s of SIDES) {
      const poly = this.browPoly(s);
      const mask = this.mask(boundsOf(poly), fw * 0.006, (c) => {
        c.beginPath();
        traceClosed(c, scaleAbout(poly, 1.04));
        c.fill();
      });
      if (!mask) continue;
      const upper = resample(this.f.pick(s.browUpper).reverse(), 24); // inner → outer
      const lower = resample(this.f.pick(s.browLower).reverse(), 24);
      const hairs = (c: Ctx) => {
        c.strokeStyle = product.shade;
        c.lineCap = "round";
        c.lineWidth = Math.max(0.6, fw * 0.0018);
        for (let k = 0; k < 90; k++) {
          const t = rand();
          const across = rand();
          const i = Math.min(22, Math.floor(t * 23));
          const p = lerp(lerp(lower[i], upper[i], across), lerp(lower[i + 1], upper[i + 1], across), rand());
          const along = norm(sub(upper[i + 1], upper[i]));
          const lift = Math.max(0, 0.35 - t) * 2.2;
          const dir = norm(add(along, this.up, lift + 0.25));
          const len = fw * (0.018 + rand() * 0.012);
          c.beginPath();
          c.moveTo(p.x - dir.x * len * 0.5, p.y - dir.y * len * 0.5);
          c.lineTo(p.x + dir.x * len * 0.5, p.y + dir.y * len * 0.5);
          c.stroke();
        }
      };
      this.composite(out, mask, this.solid(product.shade), "multiply", a * 0.55);
      this.composite(out, mask, this.solid(product.shade), "source-over", a * 0.16);
      this.composite(out, mask, hairs, "source-over", a * 0.5);
    }
  }

  private eyeshadow({ product, a, style, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const N = 14;
    const height = style === "smoky" ? 2.25 : style === "extended" ? 1.95 : 1.6;
    const lum = luminance(product.shade);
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
      const poly = shape(height);
      const eyeCut = {
        feather: fw * 0.003,
        draw: (c: Ctx) => {
          c.beginPath();
          traceClosed(c, this.f.pick(s.eye));
          c.fill();
        },
      };
      const mask = this.mask(
        boundsOf(poly),
        fw * (style === "smoky" ? 0.026 : 0.018),
        (c) => {
          c.beginPath();
          traceClosed(c, poly);
          c.fill();
        },
        eyeCut,
      );
      if (!mask) continue;
      const fill = this.solid(product.shade);
      if (lum < 0.3) {
        this.composite(out, mask, fill, "multiply", a * 0.75);
        this.composite(out, mask, fill, "source-over", a * 0.22);
      } else {
        this.composite(out, mask, fill, "soft-light", a * 0.65);
        this.composite(out, mask, fill, "multiply", a * 0.25);
        this.composite(out, mask, fill, "source-over", a * 0.2);
      }
      if (shimmer) {
        this.composite(out, mask, this.sparkles, "screen", a * (product.finish === "metallic" ? 0.55 : 0.45));
        if (product.finish === "metallic") this.composite(out, mask, fill, "screen", a * 0.12);
      }
      this.roughen(rough, mask, roughFor(product.finish), a * 0.9);

      // Deepen near the lash line for smoky and winged looks.
      if (style === "smoky" || style === "extended") {
        const inner = shape(height * 0.45);
        const deep = this.mask(
          boundsOf(inner),
          fw * 0.014,
          (c) => {
            c.beginPath();
            traceClosed(c, inner);
            c.fill();
          },
          eyeCut,
        );
        if (deep) this.composite(out, deep, fill, "multiply", a * 0.4);
      }
      if (style === "smoky") {
        const lower = this.f.pick(s.lowerLid).map((p) => add(p, this.up, -fw * 0.006));
        const smudge = this.mask(
          boundsOf(lower, fw * 0.02),
          fw * 0.008,
          (c) => {
            c.lineWidth = fw * 0.012;
            c.lineCap = "round";
            c.beginPath();
            traceOpen(c, lower.slice(0, 7));
            c.stroke();
          },
          eyeCut,
        );
        if (smudge) this.composite(out, smudge, fill, "multiply", a * 0.55);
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

  private mascara({ product, a, style, out }: ProductArgs) {
    const { fw } = this.f;
    const cfg = {
      natural: { count: 30, len: 0.15, width: 0.0019 },
      volume: { count: 40, len: 0.2, width: 0.0025 },
      dramatic: { count: 50, len: 0.27, width: 0.003 },
    }[style ?? "volume"] ?? { count: 40, len: 0.2, width: 0.0025 };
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

      /** A lash as a filled, tapered, curling sliver: thick at the root, fine at the tip. */
      const lash = (c: Ctx, root: Pt, dir: Pt, curl: Pt, len: number, w: number) => {
        const tip = add(root, norm(add(dir, curl, 0.75)), len);
        const ctrl = add(root, dir, len * 0.55);
        const side = { x: -dir.y, y: dir.x };
        const a1 = add(root, side, w);
        const a2 = add(root, side, -w);
        c.beginPath();
        c.moveTo(a1.x, a1.y);
        c.quadraticCurveTo(ctrl.x + side.x * w * 0.4, ctrl.y + side.y * w * 0.4, tip.x, tip.y);
        c.quadraticCurveTo(ctrl.x - side.x * w * 0.4, ctrl.y - side.y * w * 0.4, a2.x, a2.y);
        c.closePath();
        c.fill();
      };

      const paint = (c: Ctx) =>
        this.softShapes(c, mask, Math.max(0.25, fw * 0.0007), (t) => {
          t.fillStyle = product.shade;
          t.strokeStyle = product.shade;
          t.lineCap = "round";
          // Darken the root line so the lashes look dense.
          t.lineWidth = fw * 0.0035;
          t.beginPath();
          traceOpen(t, upper.line.slice(8));
          t.stroke();

          for (let k = 0; k < cfg.count; k++) {
            // Clump lashes slightly by jittering their roots.
            const tt = 0.14 + ((k + (rand() - 0.5) * 0.8) / (cfg.count - 1)) * 0.86;
            const t01 = Math.max(0.1, Math.min(1, tt));
            const i = Math.min(last, Math.round(t01 * last));
            const nrm = upper.normals[i];
            // Inner lashes point up and slightly in; outer ones sweep outward.
            const flare = (t01 - 0.4) * 1.5 + (rand() - 0.5) * 0.25;
            const dir = norm(add(nrm, outward, flare));
            const profile = 0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.15 + t01 * 0.75));
            const len = eyeW * cfg.len * profile * (0.8 + rand() * 0.35);
            lash(t, upper.line[i], dir, nrm, len, fw * cfg.width * (0.75 + rand() * 0.5));
          }
        });

      const lowerLashes = (c: Ctx) =>
        this.softShapes(c, mask, Math.max(0.25, fw * 0.0007), (t) => {
          t.fillStyle = product.shade;
          const lastL = lower.line.length - 1;
          for (let k = 0; k < 14; k++) {
            const t01 = 0.4 + (k / 13) * 0.58;
            const i = Math.min(lastL, Math.round(t01 * lastL));
            const down = { x: -lower.normals[i].x, y: -lower.normals[i].y };
            const dir = norm(add(down, outward, (t01 - 0.35) * 1.2));
            const len = eyeW * cfg.len * 0.3 * (0.7 + rand() * 0.5);
            lash(t, lower.line[i], dir, down, len, fw * cfg.width * 0.55);
          }
        });

      this.composite(out, mask, paint, "source-over", a * 0.95);
      this.composite(out, mask, lowerLashes, "source-over", a * 0.5);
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
    const mask = this.mask(boundsOf(outer, fw * 0.02), fw * 0.005, (c) => {
      c.lineWidth = fw * 0.012;
      c.lineJoin = "round";
      c.beginPath();
      traceClosed(c, outer);
      c.stroke();
    });
    if (!mask) return;
    this.composite(out, mask, this.solid(product.shade), "multiply", a * 0.55);
    this.composite(out, mask, this.solid(product.shade), "source-over", a * 0.4);
  }

  private lipstick({ product, a, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const mask = this.lipMask(fw * 0.004);
    if (!mask) return;
    const fill = this.solid(product.shade);
    const matte = product.finish === "matte";
    const glossy = product.finish === "gloss";
    this.composite(out, mask, fill, "color", a * 0.85);
    this.composite(out, mask, fill, "soft-light", a * 0.6);
    this.composite(out, mask, fill, "source-over", a * (matte ? 0.45 : glossy ? 0.22 : 0.32));
    if (luminance(product.shade) < 0.12) this.composite(out, mask, fill, "multiply", a * 0.3);
    if (glossy) {
      this.composite(out, mask, this.specular, "screen", a * 0.4);
      this.composite(out, mask, this.lipHighlights, "screen", a * 0.55);
    }
    if (product.finish === "shimmer" || product.finish === "metallic") {
      this.composite(out, mask, this.sparkles, "screen", a * 0.45);
      this.composite(out, mask, this.lipHighlights, "screen", a * 0.25);
    }
    this.roughen(rough, mask, roughFor(product.finish), a);
  }

  private gloss({ product, a, out, rough }: ProductArgs) {
    const { fw } = this.f;
    const mask = this.lipMask(fw * 0.005);
    if (!mask) return;
    this.composite(out, mask, this.solid(product.shade), "soft-light", a * 0.45);
    this.composite(out, mask, this.solid(product.shade), "source-over", a * 0.1);
    this.composite(out, mask, this.specular, "screen", a * 0.5);
    this.composite(out, mask, this.lipHighlights, "screen", a * 0.75);
    if (product.finish === "shimmer") this.composite(out, mask, this.sparkles, "screen", a * 0.5);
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
    this.composite(target, mask, this.solid(s.color), "multiply", s.opacity * 0.3);
    this.composite(target, mask, this.solid(s.color), "source-over", s.opacity * 0.75);
    if (s.finish === "shimmer" || s.finish === "metallic") {
      this.composite(target, mask, this.sparkles, "screen", s.opacity * 0.5);
    }
  }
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

function makeSparkle(ctx: Ctx): CanvasPattern | null {
  const c = document.createElement("canvas");
  c.width = 192;
  c.height = 192;
  const g = c.getContext("2d")!;
  const rand = rng(99);
  for (let i = 0; i < 520; i++) {
    const x = rand() * 192;
    const y = rand() * 192;
    const r = 0.35 + rand() * rand() * 1.4;
    const al = 0.25 + rand() * 0.75;
    g.fillStyle = `rgba(255,${235 + Math.round(rand() * 20)},${215 + Math.round(rand() * 40)},${al})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  return ctx.createPattern(c, "repeat");
}
