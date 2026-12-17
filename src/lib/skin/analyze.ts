/**
 * Skin check: six friendly, photo-based estimates of how skin is doing.
 *
 * Everything is measured relative to the face itself (one region against
 * another, or detail against the local average), never against an "ideal"
 * skin tone, so deep and fair skin are scored the same way. Lighting, camera
 * smoothing and makeup all move these numbers, so they are estimates for
 * tracking your own skin over time, not a diagnosis.
 *
 * Speed: the face is resampled so it's about 300 px wide, then every
 * blur is a box filter read from summed-area tables, so the whole check is a
 * few passes over ~150k pixels.
 */
import {
  CHIN_CENTER,
  FACE_OVAL,
  FOREHEAD_CENTER,
  FacePoints,
  LIPS_OUTER,
  NOSE_BRIDGE,
  NOSE_TIP,
  SIDES,
  boundsOf,
  lerp,
  type NormLandmark,
  type Pt,
} from "../face/landmarks";
import { toLab } from "../makeup/pixel";

export type MetricKey = "evenness" | "redness" | "shine" | "texture" | "underEye" | "glow";

export interface Metric {
  key: MetricKey;
  label: string;
  /** 0–100, higher is better. */
  score: number;
  /** One friendly sentence about what we saw. */
  detail: string;
  /** What the number measures, in plain words. */
  about: string;
}

export interface SkinReport {
  overall: number;
  metrics: Record<MetricKey, Metric>;
  /** Weakest metrics first: what to focus on. */
  focus: MetricKey[];
  /** A skin type guess from shine and texture, used if onboarding didn't ask. */
  guessedType: "dry" | "oily" | "combination" | "normal";
  /** How long the analysis took, ms. */
  ms: number;
  /** Raw measurements, for debugging and calibration. */
  raw: Record<string, number>;
}

export const METRIC_ORDER: MetricKey[] = ["evenness", "redness", "shine", "texture", "underEye", "glow"];

export const METRIC_INFO: Record<MetricKey, { label: string; about: string }> = {
  evenness: { label: "Even tone", about: "How even your colour is across cheeks and forehead (spots, patches, marks)." },
  redness: { label: "Calm skin", about: "How much redder your cheeks and nose sides are than your forehead and chin." },
  shine: { label: "Oil balance", about: "How much bright, shiny spots show on your T-zone compared with your cheeks." },
  texture: { label: "Smoothness", about: "Fine detail like bumps, pores and flakes, after evening out the lighting." },
  underEye: { label: "Bright eyes", about: "How your under-eye area compares with your cheeks (dark circles)." },
  glow: { label: "Glow", about: "How smooth and luminous the light looks across your whole face." },
};

interface Scan {
  image: HTMLCanvasElement;
  landmarks: NormLandmark[];
}

const TARGET_FW = 300;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
/** Map a raw value to a score: `good` → 92, `bad` → 40, softly clamped to 38–97. */
function toScore(v: number, good: number, bad: number): number {
  const t = (v - good) / (bad - good);
  const s = 92 - t * 52;
  // Soft knee so extremes never read as 0 or 100.
  const soft = s > 90 ? 90 + (s - 90) * 0.4 : s < 45 ? 45 - (45 - s) * 0.5 : s;
  return Math.round(clamp(soft, 38, 97));
}

/** Summed-area table of a single-channel image (size (w+1)*(h+1)). */
function integral(src: Float32Array, w: number, h: number, mask?: Uint8Array): Float64Array {
  const W = w + 1;
  const out = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    const o = (y + 1) * W;
    const p = y * W;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      row += mask ? (mask[i] ? src[i] : 0) : src[i];
      out[o + x + 1] = out[p + x + 1] + row;
    }
  }
  return out;
}

function boxSum(sat: Float64Array, w: number, h: number, x: number, y: number, r: number): number {
  const W = w + 1;
  const x0 = x - r < 0 ? 0 : x - r;
  const y0 = y - r < 0 ? 0 : y - r;
  const x1 = x + r + 1 > w ? w : x + r + 1;
  const y1 = y + r + 1 > h ? h : y + r + 1;
  return sat[y1 * W + x1] - sat[y0 * W + x1] - sat[y1 * W + x0] + sat[y0 * W + x0];
}

type Draw = (c: CanvasRenderingContext2D, f: FacePoints) => void;

const poly = (c: CanvasRenderingContext2D, pts: Pt[]) => {
  c.moveTo(pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) c.lineTo(p.x, p.y);
  c.closePath();
};
const circle = (c: CanvasRenderingContext2D, p: Pt, r: number) => {
  c.moveTo(p.x + r, p.y);
  c.arc(p.x, p.y, r, 0, Math.PI * 2);
};
const ellipse = (c: CanvasRenderingContext2D, p: Pt, rx: number, ry: number) => {
  c.moveTo(p.x + rx, p.y);
  c.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
};

const cheekCenter = (f: FacePoints, s: (typeof SIDES)[number]) => lerp(f.at(s.cheekApple[0]), f.at(s.cheekApple[1]), 0.45);

/** Regions, drawn in working-image pixels. Each becomes one bit of the mask. */
const REGIONS: Record<string, { draw: Draw; cut?: Draw }> = {
  cheeks: { draw: (c, f) => SIDES.forEach((s) => circle(c, cheekCenter(f, s), f.fw * 0.07)) },
  forehead: {
    draw: (c, f) => {
      // Centre the patch a little below landmark 151 to stay clear of hairlines and bangs.
      const brow = lerp(f.at(SIDES[0].browUpper[4]), f.at(SIDES[1].browUpper[4]), 0.5);
      ellipse(c, lerp(brow, f.at(FOREHEAD_CENTER), 0.75), f.fw * 0.13, f.fw * 0.045);
    },
  },
  chin: { draw: (c, f) => ellipse(c, f.at(CHIN_CENTER), f.fw * 0.06, f.fw * 0.03) },
  nose: {
    draw: (c, f) => {
      circle(c, f.at(NOSE_TIP), f.fw * 0.035);
      for (const i of NOSE_BRIDGE.slice(2)) circle(c, f.at(i), f.fw * 0.022);
    },
  },
  noseSides: {
    draw: (c, f) => SIDES.forEach((s) => circle(c, lerp(cheekCenter(f, s), f.at(NOSE_TIP), 0.5), f.fw * 0.035)),
  },
  underEye: {
    draw: (c, f) =>
      SIDES.forEach((s) => {
        // The crescent between lower lash line and the under-eye row, pushed slightly down
        // so lashes don't count as "dark".
        const lid = f.pick(s.lowerLid).slice(1, -1);
        const under = f.pick(s.underEye).slice(1, -1);
        const top = lid.map((p, i) => lerp(p, under[Math.round((i / (lid.length - 1)) * (under.length - 1))], 0.3));
        poly(c, [...top, ...under.reverse()]);
      }),
    cut: (c, f) => SIDES.forEach((s) => poly(c, f.pick(s.eye))),
  },
  face: {
    draw: (c, f) => {
      // Inner face: the oval shrunk toward the nose so hair and background stay out.
      const ctr = f.at(NOSE_TIP);
      poly(c, f.pick(FACE_OVAL).map((p) => lerp(ctr, p, 0.86)));
    },
    cut: (c, f) => {
      for (const s of SIDES) {
        const eye = f.pick(s.eye);
        const ec = eye.reduce((a, p) => ({ x: a.x + p.x / eye.length, y: a.y + p.y / eye.length }), { x: 0, y: 0 });
        poly(c, eye.map((p) => lerp(ec, p, 1.6)));
        poly(c, [...f.pick(s.browUpper), ...f.pick(s.browLower).reverse()]);
      }
      const lips = f.pick(LIPS_OUTER);
      const lc = lips.reduce((a, p) => ({ x: a.x + p.x / lips.length, y: a.y + p.y / lips.length }), { x: 0, y: 0 });
      poly(c, lips.map((p) => lerp(lc, p, 1.25)));
    },
  },
};
const REGION_KEYS = Object.keys(REGIONS);
const BIT = Object.fromEntries(REGION_KEYS.map((k, i) => [k, 1 << i])) as Record<string, number>;

interface Acc {
  n: number;
  sum: number;
  sum2: number;
}
const acc = (): Acc => ({ n: 0, sum: 0, sum2: 0 });
const add = (a: Acc, v: number) => {
  a.n++;
  a.sum += v;
  a.sum2 += v * v;
};
const mean = (a: Acc) => (a.n ? a.sum / a.n : 0);
const std = (a: Acc) => (a.n > 1 ? Math.sqrt(Math.max(0, a.sum2 / a.n - (a.sum / a.n) ** 2)) : 0);

/** Robust mean: average of the 20th–80th percentile, so stray hair, glare and shadow don't count. */
function trimmedMean(vals: number[]): number {
  if (!vals.length) return 0;
  const s = Float32Array.from(vals).sort();
  const lo = Math.floor(s.length * 0.2);
  const hi = Math.max(lo + 1, Math.ceil(s.length * 0.8));
  let t = 0;
  for (let i = lo; i < hi; i++) t += s[i];
  return t / (hi - lo);
}

/** Analyse skin in a face scan. Browser only (uses canvas). */
export function analyzeSkinHealth(scan: Scan): SkinReport {
  const t0 = performance.now();
  const { image } = scan;
  const full = new FacePoints(scan.landmarks, image.width, image.height);

  // Crop to the face and resample so the face is ~TARGET_FW wide.
  const box = boundsOf(full.pick(FACE_OVAL), full.fw * 0.02);
  const s = Math.min(1.5, TARGET_FW / full.fw);
  const w = Math.max(8, Math.round(box.w * s));
  const h = Math.max(8, Math.round(box.h * s));
  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const wc = work.getContext("2d", { willReadFrequently: true })!;
  wc.imageSmoothingQuality = "high";
  wc.drawImage(image, box.x, box.y, box.w, box.h, 0, 0, w, h);
  const px = wc.getImageData(0, 0, w, h).data;

  // Landmarks in working pixels.
  const f = new FacePoints(
    scan.landmarks.map((l) => ({
      x: ((l.x * image.width - box.x) * s) / w,
      y: ((l.y * image.height - box.y) * s) / h,
      z: l.z,
    })),
    w,
    h,
  );

  // One mask, one bit per region.
  const mcv = document.createElement("canvas");
  mcv.width = w;
  mcv.height = h;
  const mc = mcv.getContext("2d", { willReadFrequently: true })!;
  const mask = new Uint8Array(w * h);
  for (const k of REGION_KEYS) {
    const r = REGIONS[k];
    mc.globalCompositeOperation = "source-over";
    mc.clearRect(0, 0, w, h);
    mc.fillStyle = "#fff";
    mc.beginPath();
    r.draw(mc, f);
    mc.fill();
    if (r.cut) {
      mc.globalCompositeOperation = "destination-out";
      mc.beginPath();
      r.cut(mc, f);
      mc.fill();
    }
    const md = mc.getImageData(0, 0, w, h).data;
    const bit = BIT[k];
    for (let p = 0, i = 3; p < mask.length; p++, i += 4) if (md[i] > 127) mask[p] |= bit;
  }

  // Lab planes.
  const N = w * h;
  const L = new Float32Array(N);
  const A = new Float32Array(N);
  const B = new Float32Array(N);
  const lab = new Float32Array(3);
  for (let p = 0, i = 0; p < N; p++, i += 4) {
    if (!mask[p]) continue;
    toLab(px, i, lab);
    L[p] = lab[0];
    A[p] = lab[1];
    B[p] = lab[2];
  }

  // Blurs at three scales (fine, medium, lighting), restricted to the inner face so
  // background and hair don't bleed into the averages near the edges.
  const faceMask = new Uint8Array(N);
  for (let p = 0; p < N; p++) faceMask[p] = mask[p] & BIT.face ? 1 : 0;
  const ones = new Float32Array(N).fill(1);
  const satN = integral(ones, w, h, faceMask);
  const satL = integral(L, w, h, faceMask);
  const satA = integral(A, w, h, faceMask);
  const rFine = 1;
  const rMid = Math.max(2, Math.round(f.fw * 0.012));
  const rLight = Math.max(6, Math.round(f.fw * 0.06));

  const blurAt = (sat: Float64Array, x: number, y: number, r: number) => {
    const n = boxSum(satN, w, h, x, y, r);
    return n > 0 ? boxSum(sat, w, h, x, y, r) / n : 0;
  };

  // Per-region accumulators.
  const midTone = acc(); // mid-frequency L variation (spots, patches)
  const midRed = acc(); // mid-frequency a* variation (red marks)
  const fine = acc(); // high-pass energy (texture)
  const lightAll = acc(); // low-frequency L over the whole inner face (glow uniformity)
  const lightCheeks = acc();
  let tzoneSpec = 0;
  let tzoneN = 0;
  let cheekSpec = 0;
  let cheekN = 0;
  const aCheek: number[] = [];
  const aRef: number[] = [];
  const lUnder: number[] = [];
  const lCheek: number[] = [];
  const lFace: number[] = [];
  const chroma: number[] = [];
  let sheen = 0;
  let sheenN = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const m = mask[p];
      if (!m) continue;
      const l = L[p];
      const inFace = (m & BIT.face) !== 0;
      const isCheek = (m & BIT.cheeks) !== 0;
      const isFore = (m & BIT.forehead) !== 0;
      const isT = (m & (BIT.forehead | BIT.nose | BIT.chin)) !== 0;

      if (m & BIT.underEye) lUnder.push(l);
      if (isCheek) {
        lCheek.push(l);
        aCheek.push(A[p]);
      }
      if (m & BIT.noseSides) aCheek.push(A[p]);
      if (isFore || m & BIT.chin) aRef.push(A[p]);
      if (!inFace) continue;

      const lightL = blurAt(satL, x, y, rLight);
      const c = Math.hypot(A[p], B[p]);
      lFace.push(l);
      chroma.push(c);
      add(lightAll, lightL);
      if (isCheek) add(lightCheeks, lightL);

      // Near-specular: well above the local lighting and less colourful than skin.
      const spec = l - lightL > 9 && l > 35 ? 1 : 0;
      if (isT) {
        tzoneSpec += spec;
        tzoneN++;
      } else if (isCheek) {
        cheekSpec += spec;
        cheekN++;
      }
      // Soft sheen: gently brighter than the lighting, but not glare.
      const d = l - lightL;
      if (d > 2.5 && d < 9) sheen++;
      sheenN++;

      if (isCheek || isFore) {
        if (spec) continue;
        const midL = blurAt(satL, x, y, rMid);
        const fineL = blurAt(satL, x, y, rFine);
        const dl = midL - lightL;
        // Large dark/bright structures are mostly shadows of facial shape: clip them.
        add(midTone, clamp(dl, -12, 12));
        add(midRed, clamp(blurAt(satA, x, y, rMid) - blurAt(satA, x, y, rLight), -8, 8));
        add(fine, Math.abs(clamp(l - fineL, -10, 10)));
      }
    }
  }

  // --- Raw measurements -----------------------------------------------------
  const raw: Record<string, number> = {};
  raw.midToneStd = std(midTone);
  raw.midRedStd = std(midRed);
  raw.fineMean = mean(fine);
  raw.redDiff = trimmedMean(aCheek) - trimmedMean(aRef);
  raw.tzoneSpec = tzoneN ? tzoneSpec / tzoneN : 0;
  raw.cheekSpec = cheekN ? cheekSpec / cheekN : 0;
  raw.underDiff = lUnder.length && lCheek.length ? trimmedMean(lUnder) - trimmedMean(lCheek) : 0;
  const faceL = trimmedMean(lFace);
  raw.faceL = faceL;
  raw.lightCv = faceL > 0 ? std(lightAll) / faceL : 0;
  raw.cheekLightCv = faceL > 0 ? std(lightCheeks) / faceL : 0;
  raw.sheen = sheenN ? sheen / sheenN : 0;
  raw.chroma = trimmedMean(chroma);

  // --- Scores ---------------------------------------------------------------
  // Calibration: "good" is what clear skin in soft light measures; "bad" is a
  // clearly visible concern. Values in between scale linearly.
  const evenness = toScore(raw.midToneStd * 0.75 + raw.midRedStd * 0.9, 0.8, 4);
  // Cheeks are naturally a little pinker than the forehead, so a small difference is normal.
  const redness = toScore(raw.redDiff, 2.5, 11);
  const shineVal = Math.max(0, raw.tzoneSpec - raw.cheekSpec * 0.5) + raw.tzoneSpec * 0.3;
  const shine = toScore(shineVal, 0.01, 0.12);
  const texture = toScore(raw.fineMean, 0.25, 1.3);
  // Eye sockets are always a little shadowed; only a big gap reads as dark circles.
  const underEye = toScore(-raw.underDiff, 5, 30);
  // Glow: even lighting across the face plus a soft natural sheen. Never absolute
  // lightness, so deep skin tones aren't scored lower.
  const glowVal = raw.lightCv * 100 - clamp(raw.sheen, 0, 0.25) * 12;
  const glow = toScore(glowVal, 6, 20);

  const make = (key: MetricKey, score: number, detail: string): Metric => ({
    key,
    score,
    detail,
    label: METRIC_INFO[key].label,
    about: METRIC_INFO[key].about,
  });
  const band = (v: number, hi: string, mid: string, lo: string) => (v >= 78 ? hi : v >= 62 ? mid : lo);

  const metrics: Record<MetricKey, Metric> = {
    evenness: make(
      "evenness",
      evenness,
      band(evenness, "Your tone looks lovely and even.", "Mostly even, with a few marks or patches showing.", "Some spots or patches stand out — very common and very treatable."),
    ),
    redness: make(
      "redness",
      redness,
      band(redness, "Your skin looks calm, with little redness.", "A little flush around the cheeks or nose.", "Your cheeks and nose look a bit red — soothing ingredients can help."),
    ),
    shine: make(
      "shine",
      shine,
      band(shine, "Oil looks well balanced.", "A bit of shine on your T-zone.", "Your T-zone looks shiny — oil control can make it last longer matte."),
    ),
    texture: make(
      "texture",
      texture,
      band(texture, "Skin looks smooth.", "A little texture showing (pores, small bumps).", "Some texture is showing — gentle exfoliation helps over a few weeks."),
    ),
    underEye: make(
      "underEye",
      underEye,
      band(underEye, "Under-eyes look bright.", "A touch of shadow under your eyes.", "Under-eyes look darker than your cheeks — sleep, SPF and caffeine can help a bit."),
    ),
    glow: make(
      "glow",
      glow,
      band(glow, "You're glowing.", "Nice healthy glow, with room to boost.", "Skin looks a little dull here — hydration and vitamin C bring the glow."),
    ),
  };

  // Overall: weighted mean, gently compressed so typical photos land ~55–85 and
  // nobody is told their skin is "100" or "40".
  const weights: Record<MetricKey, number> = { evenness: 1.2, redness: 1, shine: 0.8, texture: 1.1, underEye: 0.7, glow: 1.1 };
  let tw = 0;
  let ts = 0;
  for (const k of METRIC_ORDER) {
    ts += metrics[k].score * weights[k];
    tw += weights[k];
  }
  const overall = Math.round(clamp(48 + (ts / tw - 48) * 0.88, 45, 94));

  const focus = METRIC_ORDER.filter((k) => metrics[k].score < 82)
    .sort((a, b) => metrics[a].score - metrics[b].score)
    .slice(0, 3);

  const guessedType: SkinReport["guessedType"] =
    shine < 58 && raw.cheekSpec > 0.03 ? "oily" : shine < 66 ? "combination" : texture < 60 && glow < 65 ? "dry" : "normal";

  return { overall, metrics, focus, guessedType, ms: performance.now() - t0, raw };
}
