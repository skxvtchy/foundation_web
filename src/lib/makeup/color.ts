import type { Product } from "./catalog";
import { CHIN_CENTER, FacePoints, SIDES, FOREHEAD_CENTER, type NormLandmark } from "../face/landmarks";

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RGB {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const to = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

export const rgba = (hex: string, a: number) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};

/** Relative luminance, 0..1. */
export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export interface Lab {
  L: number;
  a: number;
  b: number;
}

export function rgbToLab({ r, g, b }: RGB): Lab {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return { L: 116 * f(y) - 16, a: 500 * (f(x) - f(y)), b: 200 * (f(y) - f(z)) };
}

export interface SkinAnalysis {
  /** Average visible skin colour. */
  skin: string;
  undertone: "cool" | "neutral" | "warm";
  /** Depth label for the skin tone. */
  depth: "fair" | "light" | "medium" | "tan" | "deep" | "rich";
  /** Closest foundation shades, best first. */
  matches: Product[];
  /** The closest shade in each foundation line, best line first. */
  byLine: Product[];
  /** Average colour of the darkest 15% of the brows (the hairs) (for picking a brow pencil). */
  brow: Lab | null;
}

/** Undertone of a shade from its hue, for shades whose name doesn't say. */
export function undertoneOf(hex: string): "cool" | "neutral" | "warm" {
  const lab = rgbToLab(hexToRgb(hex));
  const hue = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  return hue < 52 ? "cool" : hue > 62 ? "warm" : "neutral";
}

/** The product of a type closest to a target colour. */
export function closestTo(target: Lab, products: Product[]): Product | undefined {
  let best: Product | undefined;
  let bestD = Infinity;
  for (const p of products) {
    const lab = rgbToLab(hexToRgb(p.shade));
    const d = Math.hypot(lab.L - target.L, (lab.a - target.a) * 1.3, lab.b - target.b);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * Estimate skin tone from the forehead and cheeks of a scan and rank the
 * foundation shades by perceptual distance. Lighting shifts the result, so the
 * UI presents it as a starting point rather than a guarantee.
 */
export function analyzeSkin(
  image: HTMLCanvasElement,
  landmarks: NormLandmark[],
  foundations: Product[],
): SkinAnalysis | null {
  const ctx = image.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const pts = new FacePoints(landmarks, image.width, image.height);
  const r = Math.max(3, Math.round(pts.fw * 0.035));
  const centers = [
    pts.at(FOREHEAD_CENTER),
    pts.at(CHIN_CENTER),
    ...SIDES.map((s) => {
      const [a, b] = s.cheekApple.map(pts.at);
      return { x: a.x * 0.4 + b.x * 0.6, y: a.y * 0.4 + b.y * 0.6 };
    }),
  ];

  const samples: Lab[] = [];
  for (const c of centers) {
    const x0 = Math.max(0, Math.round(c.x - r));
    const y0 = Math.max(0, Math.round(c.y - r));
    const w = Math.min(image.width - x0, r * 2);
    const h = Math.min(image.height - y0, r * 2);
    if (w <= 0 || h <= 0) continue;
    const data = ctx.getImageData(x0, y0, w, h).data;
    for (let i = 0; i < data.length; i += 4 * 3) {
      samples.push(rgbToLab({ r: data[i], g: data[i + 1], b: data[i + 2] }));
    }
  }
  if (samples.length < 10) return null;

  // Trim shadows and specular highlights. Studio and daylight photos tend to
  // overexpose skin, so the window leans slightly toward the darker samples.
  samples.sort((p, q) => p.L - q.L);
  const kept = samples.slice(Math.floor(samples.length * 0.2), Math.ceil(samples.length * 0.65));
  const avg = kept.reduce(
    (acc, s) => ({ L: acc.L + s.L / kept.length, a: acc.a + s.a / kept.length, b: acc.b + s.b / kept.length }),
    { L: 0, a: 0, b: 0 },
  );

  // Average RGB for display.
  let rs = 0;
  let gs = 0;
  let bs = 0;
  let n = 0;
  for (const c of centers) {
    const d = ctx.getImageData(Math.round(c.x - r / 2), Math.round(c.y - r / 2), r, r).data;
    for (let i = 0; i < d.length; i += 4) {
      rs += d[i];
      gs += d[i + 1];
      bs += d[i + 2];
      n++;
    }
  }
  const skin = rgbToHex({ r: rs / n, g: gs / n, b: bs / n });

  const hue = (Math.atan2(avg.b, avg.a) * 180) / Math.PI;
  const undertone: SkinAnalysis["undertone"] = hue < 50 ? "cool" : hue > 62 ? "warm" : "neutral";

  const scored = foundations.map((p) => {
    const lab = rgbToLab(hexToRgb(p.shade));
    // Lightness is the channel lighting distorts most, so lean on redness and
    // yellowness (which track skin depth and undertone) more than on L.
    const de = Math.sqrt((0.6 * (lab.L - avg.L)) ** 2 + (1.6 * (lab.a - avg.a)) ** 2 + (lab.b - avg.b) ** 2);
    const toneBonus = (p.undertone ?? undertoneOf(p.shade)) === undertone ? -3 : 0;
    return { p, score: de + toneBonus };
  });
  scored.sort((x, y) => x.score - y.score);

  // Describe depth from the matched shade, which is less exposure-sensitive than raw pixels.
  const L = rgbToLab(hexToRgb(scored[0].p.shade)).L;
  const depth: SkinAnalysis["depth"] =
    L > 80 ? "fair" : L > 70 ? "light" : L > 61 ? "medium" : L > 50 ? "tan" : L > 38 ? "deep" : "rich";

  const byLine: Product[] = [];
  const seenLines = new Set<string>();
  for (const { p } of scored) {
    const line = p.line ?? p.id;
    if (seenLines.has(line)) continue;
    seenLines.add(line);
    byLine.push(p);
  }

  return { skin, undertone, depth, matches: scored.slice(0, 3).map((s) => s.p), byLine, brow: sampleBrows(ctx, pts) };
}

/** Darker half of the pixels inside both brows: the hair, not the skin between hairs. */
function sampleBrows(ctx: CanvasRenderingContext2D, pts: FacePoints): Lab | null {
  const samples: Lab[] = [];
  for (const s of SIDES) {
    const poly = [...pts.pick(s.browUpper), ...pts.pick(s.browLower).reverse()];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of poly) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const x0 = Math.max(0, Math.floor(minX));
    const y0 = Math.max(0, Math.floor(minY));
    const w = Math.min(ctx.canvas.width - x0, Math.ceil(maxX - minX));
    const h = Math.min(ctx.canvas.height - y0, Math.ceil(maxY - minY));
    if (w < 2 || h < 2) continue;
    const data = ctx.getImageData(x0, y0, w, h).data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!inside(poly, x0 + x + 0.5, y0 + y + 0.5)) continue;
        const i = (y * w + x) * 4;
        samples.push(rgbToLab({ r: data[i], g: data[i + 1], b: data[i + 2] }));
      }
    }
  }
  if (samples.length < 12) return null;
  samples.sort((p, q) => p.L - q.L);
  const kept = samples.slice(0, Math.max(6, Math.floor(samples.length * 0.15)));
  const n = kept.length;
  return kept.reduce((acc, s) => ({ L: acc.L + s.L / n, a: acc.a + s.a / n, b: acc.b + s.b / n }), { L: 0, a: 0, b: 0 });
}

function inside(poly: { x: number; y: number }[], x: number, y: number) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
