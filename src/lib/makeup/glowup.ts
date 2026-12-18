/**
 * "What products get me there?" — compares a glow-up photo (AI-generated, or
 * any "after" or inspiration photo) with the user's bare scan, region by
 * region, and turns each visible change into the closest real product.
 *
 * Every region is measured relative to that photo's own skin, so a photo
 * that is brighter or warmer overall doesn't read as "more blush", and an
 * inspiration photo of someone else still gives sensible suggestions.
 */
import {
  FACE_OVAL,
  CHIN_CENTER,
  FOREHEAD_CENTER,
  FacePoints,
  LIPS_INNER,
  LIPS_OUTER,
  SIDES,
  lerp,
  type NormLandmark,
  type Pt,
} from "../face/landmarks";
import { LAYER_ORDER, TYPES, type Layers, type Product, type ProductType } from "./catalog";
import { hexLab, toLab, type Lab } from "./pixel";
import type { SkinAnalysis } from "./color";

export interface FacePhoto {
  image: HTMLCanvasElement;
  landmarks: NormLandmark[];
}

export interface Recommendation {
  type: ProductType;
  product: Product;
  intensity: number;
  style?: string;
  /** Plain-language reason, e.g. "Your lips go from … to a rosy nude." */
  why: string;
}

interface Stats extends Lab {
  /** Mean colour of the middle of the lightness range (ignores lashes, liner, glare). */
  mid: Lab;
  /** 90th-percentile lightness (shine). */
  p90: number;
  /** Mean of the darkest third (hair, lashes). */
  dark: number;
  n: number;
}

type Shape = (c: CanvasRenderingContext2D, f: FacePoints) => void;

/** Mean colour of the pixels a shape covers. */
function measure(photo: FacePhoto, shape: Shape, cut?: Shape): Stats | null {
  const { image } = photo;
  const f = new FacePoints(photo.landmarks, image.width, image.height);
  const m = document.createElement("canvas");
  m.width = image.width;
  m.height = image.height;
  const mc = m.getContext("2d", { willReadFrequently: true })!;
  mc.fillStyle = "#fff";
  mc.strokeStyle = "#fff";
  mc.beginPath();
  shape(mc, f);
  mc.fill();
  if (cut) {
    mc.globalCompositeOperation = "destination-out";
    mc.beginPath();
    cut(mc, f);
    mc.fill();
  }
  const mask = mc.getImageData(0, 0, m.width, m.height).data;
  const px = image.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, image.width, image.height).data;
  const lab = new Float32Array(3);
  const all: [number, number, number][] = [];
  let L = 0;
  let a = 0;
  let b = 0;
  for (let i = 0; i < mask.length; i += 4) {
    if (mask[i + 3] < 128) continue;
    toLab(px, i, lab);
    L += lab[0];
    a += lab[1];
    b += lab[2];
    all.push([lab[0], lab[1], lab[2]]);
  }
  const n = all.length;
  if (n < 6) return null;
  all.sort((x, y) => x[0] - y[0]);
  const third = Math.max(1, Math.floor(n / 3));
  let dark = 0;
  for (let i = 0; i < third; i++) dark += all[i][0] / third;
  const lo = Math.floor(n * 0.3);
  const hi = Math.max(lo + 1, Math.floor(n * 0.9));
  const mid = { L: 0, a: 0, b: 0 };
  for (let i = lo; i < hi; i++) {
    mid.L += all[i][0] / (hi - lo);
    mid.a += all[i][1] / (hi - lo);
    mid.b += all[i][2] / (hi - lo);
  }
  return { L: L / n, a: a / n, b: b / n, mid, p90: all[Math.floor(n * 0.9)][0], dark, n };
}

const poly = (c: CanvasRenderingContext2D, pts: Pt[]) => {
  c.moveTo(pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) c.lineTo(p.x, p.y);
  c.closePath();
};
const circle = (c: CanvasRenderingContext2D, p: Pt, r: number) => {
  c.moveTo(p.x + r, p.y);
  c.arc(p.x, p.y, r, 0, Math.PI * 2);
};

const REGIONS: Record<string, { shape: Shape; cut?: Shape }> = {
  // Reference skin: forehead and chin, where colour products rarely go.
  skin: {
    shape: (c, f) => {
      circle(c, f.at(FOREHEAD_CENTER), f.fw * 0.05);
      circle(c, f.at(CHIN_CENTER), f.fw * 0.03);
    },
  },
  lips: {
    shape: (c, f) => poly(c, f.pick(LIPS_OUTER)),
    cut: (c, f) => poly(c, f.pick(LIPS_INNER)),
  },
  cheeks: {
    shape: (c, f) => {
      for (const s of SIDES) circle(c, lerp(f.at(s.cheekApple[0]), f.at(s.cheekApple[1]), 0.45), f.fw * 0.055);
    },
  },
  cheekbones: {
    shape: (c, f) => {
      for (const s of SIDES) for (const p of f.pick(s.cheekBone).slice(1, 3)) circle(c, p, f.fw * 0.018);
    },
  },
  hollows: {
    shape: (c, f) => {
      for (const s of SIDES) {
        const h = f.pick(s.hollow);
        circle(c, lerp(h[1], h[2], 0.5), f.fw * 0.025);
      }
    },
  },
  lids: {
    shape: (c, f) => {
      // Between the lid fold and the crease: where shadow shows above liner and lashes.
      for (const s of SIDES) {
        const fold = f.pick(s.lidFold);
        const crease = f.pick(s.crease);
        poly(c, [...fold, ...crease.map((p, i) => lerp(fold[Math.round((i / (crease.length - 1)) * (fold.length - 1))], p, 0.7)).reverse()]);
      }
    },
  },
  underEyes: {
    shape: (c, f) => {
      for (const s of SIDES) poly(c, [...f.pick(s.lowerLid), ...f.pick(s.underEye).reverse()]);
    },
    cut: (c, f) => {
      for (const s of SIDES) poly(c, f.pick(s.eye));
    },
  },
  lashLine: {
    // A thin band just above the upper lash line: darker = liner and mascara.
    shape: (c, f) => {
      for (const s of SIDES) {
        const lid = f.pick(s.upperLid);
        const fold = f.pick(s.lidFold);
        const band = lid.map((p, i) => lerp(p, fold[Math.min(fold.length - 1, i)], 0.3));
        poly(c, [...lid, ...band.reverse()]);
      }
    },
    cut: (c, f) => {
      for (const s of SIDES) poly(c, f.pick(s.eye));
    },
  },
  brows: {
    shape: (c, f) => {
      for (const s of SIDES) poly(c, [...f.pick(s.browUpper), ...f.pick(s.browLower).reverse()]);
    },
  },
  face: { shape: (c, f) => poly(c, f.pick(FACE_OVAL)) },
};

type Measured = Record<keyof typeof REGIONS, Stats | null>;

function measureAll(photo: FacePhoto): Measured {
  const out = {} as Measured;
  for (const [k, r] of Object.entries(REGIONS)) out[k] = measure(photo, r.shape, r.cut);
  return out;
}

/** A region's colour relative to that photo's skin. */
const rel = (m: Measured, k: string, useMid = false): Lab | null => {
  const r = m[k];
  const s = m.skin;
  if (!r || !s) return null;
  const v = useMid ? r.mid : r;
  return { L: v.L - s.mid.L, a: v.a - s.mid.a, b: v.b - s.mid.b };
};
const diff = (p: Lab, q: Lab): Lab => ({ L: p.L - q.L, a: p.a - q.a, b: p.b - q.b });
const norm3 = (v: Lab, kL = 1) => Math.hypot(v.L * kL, v.a, v.b);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function closest(target: Lab, items: Product[], kL = 1): Product | undefined {
  let best: Product | undefined;
  let bestD = Infinity;
  for (const p of items) {
    const lab = hexLab(p.shade);
    const d = Math.hypot((lab.L - target.L) * kL, lab.a - target.a, lab.b - target.b);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * The sheer product whose colour, laid over this skin, pushes it most nearly
 * in the direction the photo changed.
 */
function bestDirection(change: Lab, skin: Lab, items: Product[]): { product: Product; strength: number } | null {
  const mag = norm3(change, 0.6);
  if (!mag) return null;
  let best: { product: Product; strength: number } | null = null;
  let bestScore = -Infinity;
  for (const p of items) {
    const dir = diff(hexLab(p.shade), skin);
    const dm = norm3(dir, 0.6);
    if (!dm) continue;
    const cos = (change.L * dir.L * 0.36 + change.a * dir.a + change.b * dir.b) / (mag * dm);
    // How far along this product's direction the change went.
    const strength = (mag * cos) / dm;
    const score = cos - Math.abs(Math.log(Math.max(0.05, strength / 0.35))) * 0.08;
    if (score > bestScore) {
      bestScore = score;
      best = { product: p, strength };
    }
  }
  return best && bestScore > 0.35 ? best : null;
}

const describe = (lab: Lab) => {
  const hue = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  const chroma = Math.hypot(lab.a, lab.b);
  const depth = lab.L > 70 ? "soft " : lab.L < 35 ? "deep " : "";
  if (chroma < 10) return lab.L < 30 ? "deep brown-black" : "neutral taupe";
  if (hue < 15) return `${depth}berry`;
  if (hue < 30) return `${depth}rosy red`;
  if (hue < 45) return lab.L > 55 ? "rosy nude" : `${depth}red`;
  if (hue < 60) return lab.L > 55 ? "peachy nude" : `${depth}terracotta`;
  return lab.L > 60 ? "golden nude" : `${depth}bronze`;
};

/**
 * Compare the bare scan with an "after" photo and list the products that
 * recreate the difference, in the order you'd apply them.
 */
export function recommendProducts(
  bare: FacePhoto,
  after: FacePhoto,
  products: Product[],
  skin: SkinAnalysis | null,
): Recommendation[] {
  const B = measureAll(bare);
  const A = measureAll(after);
  if (!B.skin || !A.skin) return [];
  const catalog = products.filter((p) => !p.custom);
  const of = (t: ProductType) => catalog.filter((p) => p.type === t);
  const recs: Recommendation[] = [];
  const add = (type: ProductType, product: Product | undefined, intensity: number, why: string, style?: string) => {
    if (!product) return;
    recs.push({ type, product, intensity: clamp(intensity, 0.15, 1), why, style: style ?? TYPES[type].styles?.[0].id });
  };

  // Base: always start from the foundation matched to the user's own bare skin.
  const foundation = skin?.byLine[0] ?? skin?.matches[0];
  if (foundation) {
    // Smoother skin in the "after" photo = more coverage.
    const evenness = B.face && A.face ? clamp((B.face.p90 - B.face.L - (A.face.p90 - A.face.L)) / 6, 0, 0.3) : 0;
    add("foundation", foundation, 0.45 + evenness, "Matched to your bare skin, so it evens your tone without a mask line.");
  }

  // Concealer: under-eyes brighter (relative to the skin) than before.
  const ueB = rel(B, "underEyes");
  const ueA = rel(A, "underEyes");
  if (ueB && ueA && foundation && ueA.L - ueB.L > 2) {
    const base = hexLab(foundation.shade);
    add(
      "concealer",
      closest({ ...base, L: base.L + 4 }, of("concealer")),
      0.35 + (ueA.L - ueB.L) / 12,
      "A shade lighter than your foundation brightens under the eyes.",
    );
  }

  // Contour/bronzer: hollows deeper.
  const hB = rel(B, "hollows");
  const hA = rel(A, "hollows");
  if (hB && hA && hA.L - hB.L < -1.5) {
    const sk = B.skin;
    add(
      "contour",
      closest({ L: sk.L - 16, a: sk.a + 4, b: sk.b + 6 }, of("contour")),
      0.3 + (hB.L - hA.L) / 12,
      "Soft shadow under the cheekbones for more definition.",
      "sculpt",
    );
  }

  // Blush: cheeks rosier or warmer.
  const cB = rel(B, "cheeks", true);
  const cA = rel(A, "cheeks", true);
  if (cB && cA && B.cheeks) {
    const change = diff(cA, cB);
    if (Math.hypot(change.a, change.b) > 2.5 && change.a > 0.5) {
      const pick = bestDirection(change, B.cheeks.mid, of("blush"));
      if (pick) add("blush", pick.product, 0.25 + pick.strength * 0.9, "Adds the flush of colour on your cheeks.", "apples");
    }
  }

  // Highlighter: cheekbones brighter.
  const kB = rel(B, "cheekbones");
  const kA = rel(A, "cheekbones");
  if (kB && kA && A.cheekbones && kA.L - kB.L > 3) {
    add(
      "highlighter",
      closest({ L: 88, a: A.cheekbones.a * 0.6, b: A.cheekbones.b * 0.8 }, of("highlighter"), 0.3),
      0.25 + (kA.L - kB.L) / 14,
      "Catches the light on your cheekbones for a lit-from-within glow.",
      "cheeks",
    );
  }

  // Brows: darker, fuller.
  if (B.brows && A.brows && A.skin && B.skin) {
    const dB = B.brows.dark - B.skin.L;
    const dA = A.brows.dark - A.skin.L;
    if (dA - dB < -3) {
      add(
        "brows",
        closest({ L: A.brows.dark + 6, a: A.brows.a, b: A.brows.b }, of("brows")),
        0.3 + (dB - dA) / 20,
        "Fills in and defines your brows.",
      );
    }
  }

  // Eyeshadow: lids changed colour.
  const lB = rel(B, "lids", true);
  const lA = rel(A, "lids", true);
  if (lB && lA && B.lids) {
    const change = diff(lA, lB);
    if (norm3(change, 0.7) > 2.6) {
      const pick = bestDirection(change, B.lids.mid, of("eyeshadow"));
      if (pick) add("eyeshadow", pick.product, 0.3 + pick.strength * 0.8, "Gives your lids the colour and depth in the glow-up.", "lid");
    }
  }

  // Liner and mascara: the lash line got darker.
  const eB = rel(B, "lashLine");
  const eA = rel(A, "lashLine");
  if (eB && eA && A.lashLine) {
    const darker = eB.L - eA.L;
    if (darker > 9) {
      const brown = Math.hypot(A.lashLine.a, A.lashLine.b) > 9 && A.lashLine.dark > 22;
      add(
        "eyeliner",
        of("eyeliner").find((p) => p.name === (brown ? "Mad Max Brown" : "Trooper Black")),
        0.6 + darker / 40,
        "Defines your lash line so your eyes look bigger.",
        "classic",
      );
    }
    if (darker > 3) {
      add(
        "mascara",
        of("mascara").find((p) => p.name === "Very Black"),
        0.5 + darker / 30,
        "Darker, fuller lashes open up your eyes.",
        darker > 12 ? "volume" : "natural",
      );
    }
  }

  // Lips: new colour, and shine.
  if (B.lips && A.lips && B.skin && A.skin) {
    // Re-express the glow-up's lip colour against the user's own skin.
    const lip: Lab = {
      L: A.lips.L - A.skin.L + B.skin.L,
      a: A.lips.a - A.skin.a + B.skin.a,
      b: A.lips.b - A.skin.b + B.skin.b,
    };
    const change = Math.hypot(lip.L - B.lips.L, lip.a - B.lips.a, lip.b - B.lips.b);
    if (change > 4) {
      add(
        "lipstick",
        closest(lip, of("lipstick"), 0.8),
        0.45 + change / 40,
        `Your lips go to a ${describe(lip)} shade.`,
      );
    }
    const shineB = B.lips.p90 - B.lips.L;
    const shineA = A.lips.p90 - A.lips.L;
    if (shineA - shineB > 2.5) {
      const clear = change <= 4;
      add(
        "gloss",
        clear ? of("gloss").find((p) => p.name === "Glass Slipper") : closest(lip, of("gloss"), 0.5),
        0.35 + (shineA - shineB) / 12,
        "A glossy top coat for that juicy shine.",
      );
    }
  }

  return recs.sort((x, y) => LAYER_ORDER.indexOf(x.type) - LAYER_ORDER.indexOf(y.type));
}

/** Turn recommendations into makeup layers for the user's model. */
export function recommendationsToLayers(recs: Recommendation[]): Layers {
  const layers: Layers = {};
  for (const r of recs) {
    layers[r.type] = { productId: r.product.id, intensity: Math.round(r.intensity * 100) / 100, visible: true, style: r.style };
  }
  return layers;
}

/**
 * Make sure each focus area the user picked has a product in the list, even
 * if the photo comparison didn't pick it up (e.g. concealer for dark circles).
 */
export function ensureFocusProducts(
  recs: Recommendation[],
  focus: { label: string; types: readonly ProductType[] }[],
  products: Product[],
  skin: SkinAnalysis | null,
): Recommendation[] {
  const out = [...recs];
  const have = new Set(out.map((r) => r.type));
  const catalog = products.filter((p) => !p.custom);
  const of = (t: ProductType) => catalog.filter((p) => p.type === t);
  const named = (t: ProductType, name: string) => of(t).find((p) => p.name === name);
  const foundation = out.find((r) => r.type === "foundation")?.product ?? skin?.byLine[0] ?? skin?.matches[0];
  const base = foundation ? hexLab(foundation.shade) : null;
  const lip = out.find((r) => r.type === "lipstick")?.product;

  const pick = (t: ProductType): { product?: Product; intensity: number; style?: string } => {
    switch (t) {
      case "foundation":
        return { product: foundation, intensity: 0.5 };
      case "concealer":
        return { product: base ? closest({ ...base, L: base.L + 4 }, of("concealer")) : of("concealer")[0], intensity: 0.55 };
      case "contour":
        return { product: base ? closest({ L: base.L - 16, a: base.a + 4, b: base.b + 6 }, of("contour")) : undefined, intensity: 0.4, style: "sculpt" };
      case "blush":
        return { product: named("blush", "Joy"), intensity: 0.4, style: "apples" };
      case "highlighter":
        return { product: named("highlighter", "Champagne Pop"), intensity: 0.45, style: "cheeks" };
      case "brows":
        return {
          product: skin?.brow ? closest({ ...skin.brow, L: skin.brow.L + 4 }, of("brows")) : named("brows", "Soft Brown"),
          intensity: 0.5,
        };
      case "mascara":
        return { product: named("mascara", "Very Black"), intensity: 0.7, style: "volume" };
      case "eyeliner":
        return { product: named("eyeliner", "Mad Max Brown"), intensity: 0.7, style: "tight" };
      case "lipliner":
        return { product: lip ? closest(hexLab(lip.shade), of("lipliner")) : named("lipliner", "Spice"), intensity: 0.55 };
      default:
        return { intensity: 0.5 };
    }
  };

  for (const area of focus) {
    for (const t of area.types) {
      if (have.has(t)) continue;
      // Lipstick is a choice, not a fix: liner alone defines the lips.
      if (t === "lipstick") continue;
      const { product, intensity, style } = pick(t);
      if (!product) continue;
      out.push({ type: t, product, intensity, style: style ?? TYPES[t].styles?.[0].id, why: `For your focus area: ${area.label.toLowerCase()}.` });
      have.add(t);
    }
  }
  return out.sort((x, y) => LAYER_ORDER.indexOf(x.type) - LAYER_ORDER.indexOf(y.type));
}

/**
 * How to apply each product, in plain words, so a glow-up becomes a routine
 * anyone can follow at home. Tailored to the style where it matters.
 */
export function howToApply(type: ProductType, style?: string): string {
  switch (type) {
    case "foundation":
      return "Start on clean, moisturised skin. Dot a little on your forehead, cheeks and chin, then blend outward with a damp sponge or brush. Build thin layers only where you need more coverage.";
    case "concealer":
      return "Draw a small upside-down triangle under each eye and dab on any spots. Wait 30 seconds, then tap to blend with your ring finger or a sponge. Don't rub.";
    case "contour":
      return style === "soft"
        ? "Sweep a little into the hollows under your cheekbones, from your ear toward the corner of your mouth, stopping halfway. Blend up and out."
        : "Sweep under your cheekbones from ear toward mouth (stop halfway), along your temples and just under your jawline. Blend upward until there's no line.";
    case "blush":
      return style === "lifted"
        ? "Smile, then place blush on the top of your cheeks and blend up toward your temples for a lifted look."
        : style === "draped"
          ? "Sweep from the top of your cheek up to your temple in a soft C shape, blending into your contour."
          : "Smile and tap blush onto the apples of your cheeks, then blend outward. Start with a little: it's easier to add than take away.";
    case "highlighter":
      return style === "strobe"
        ? "Tap onto the tops of your cheekbones, brow bones, down your nose bridge and on your cupid's bow, wherever light naturally hits."
        : "Tap onto the tops of your cheekbones and the inner corners of your eyes with a fingertip or small brush.";
    case "brows":
      return "Brush brows up with a spoolie. Fill sparse spots with light, hair-like strokes in the direction of growth, keeping the front softest. Brush through again to blend.";
    case "eyeshadow":
      return style === "smoky"
        ? "Pack the colour on your lid close to the lashes, then blend it up into the crease with small circles. Smudge a little along the lower lash line and keep blending until the edges are soft."
        : style === "extended"
          ? "Press colour onto your lid, then blend it out and slightly up past the outer corner toward the end of your brow for a winged shape."
          : "Press colour all over your lid with a flat brush, then soften the top edge with a clean fluffy brush.";
    case "eyeliner":
      return style === "wing" || style === "cat"
        ? "Draw a short line from your outer corner toward the end of your brow, then connect it back to your lash line. Fill in, keeping the line thin at the inner corner."
        : style === "tight"
          ? "Gently lift your upper lid and press liner into the roots of your lashes for definition without a visible line."
          : "Draw a thin line as close to your upper lashes as you can, from the outer corner inward, in short strokes.";
    case "mascara":
      return "Curl your lashes first if you like. Wiggle the wand at the roots, then sweep up to the tips. Add a second coat while the first is still wet, and lightly coat the lower lashes.";
    case "lipliner":
      return "Line your lips following your natural shape (or just outside it at the centre for a fuller look), then fill in a little toward the middle so lipstick wears evenly.";
    case "lipstick":
      return "Apply from the centre of your lips outward. Blot with a tissue and apply a second coat for colour that lasts.";
    case "gloss":
      return "Dab gloss onto the centre of your lips last and press them together. Use a little: a touch catches the most light.";
  }
}
