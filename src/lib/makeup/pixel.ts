/**
 * Fast per-pixel colour math for the makeup renderer.
 *
 * Makeup is applied in CIELAB, the colour space that matches how we see
 * lightness and colour separately. That lets a product change the colour of
 * skin while keeping the photo's own lightness variation (pores, shading,
 * highlights), which is what makes it look like makeup on a face rather than
 * paint on a picture.
 */

export interface Lab {
  L: number;
  a: number;
  b: number;
}

const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const s = i / 255;
  LIN[i] = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

const ENC_N = 4096;
const ENC = new Uint8ClampedArray(ENC_N + 1);
for (let i = 0; i <= ENC_N; i++) {
  const v = i / ENC_N;
  ENC[i] = Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
}

/** Lab's f(t) via a lookup table over 0..1.2 (fast enough for every pixel of a face). */
const F_N = 8192;
const F_MAX = 1.2;
const FT = new Float32Array(F_N + 2);
for (let i = 0; i <= F_N + 1; i++) {
  const t = (i / F_N) * F_MAX;
  FT[i] = t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}
function f(t: number) {
  if (t <= 0) return 16 / 116;
  const x = (t / F_MAX) * F_N;
  if (x >= F_N) return Math.cbrt(t);
  const i = x | 0;
  const r = x - i;
  return FT[i] + (FT[i + 1] - FT[i]) * r;
}
const finv = (t: number) => {
  const t3 = t * t * t;
  return t3 > 0.008856 ? t3 : (t - 16 / 116) / 7.787;
};
const enc = (v: number) => (v <= 0 ? 0 : v >= 1 ? 255 : ENC[(v * ENC_N + 0.5) | 0]);

/** Convert the pixel at data[i..i+2] to Lab, writing into out[0..2]. */
export function toLab(data: Uint8ClampedArray, i: number, out: Float32Array) {
  const R = LIN[data[i]];
  const G = LIN[data[i + 1]];
  const B = LIN[data[i + 2]];
  const fx = f((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047);
  const fy = f(R * 0.2126 + G * 0.7152 + B * 0.0722);
  const fz = f((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  out[0] = 116 * fy - 16;
  out[1] = 500 * (fx - fy);
  out[2] = 200 * (fy - fz);
}

/** Write a Lab colour back to data[i..i+2] as sRGB. */
export function fromLab(L: number, a: number, b: number, data: Uint8ClampedArray, i: number) {
  const fy = (L + 16) / 116;
  const X = finv(fy + a / 500) * 0.95047;
  const Y = finv(fy);
  const Z = finv(fy - b / 200) * 1.08883;
  data[i] = enc(3.2406 * X - 1.5372 * Y - 0.4986 * Z);
  data[i + 1] = enc(-0.9689 * X + 1.8758 * Y + 0.0415 * Z);
  data[i + 2] = enc(0.0557 * X - 0.204 * Y + 1.057 * Z);
}

export function hexLab(hex: string): Lab {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h, 16);
  const px = new Uint8ClampedArray([(n >> 16) & 255, (n >> 8) & 255, n & 255]);
  const o = new Float32Array(3);
  toLab(px, 0, o);
  return { L: o[0], a: o[1], b: o[2] };
}

/** Alpha-weighted mean Lab of the pixels under a field. */
export function meanLab(data: Uint8ClampedArray, alpha: Float32Array, min = 0.05): Lab | null {
  const o = new Float32Array(3);
  let L = 0;
  let a = 0;
  let b = 0;
  let w = 0;
  for (let p = 0; p < alpha.length; p++) {
    const k = alpha[p];
    if (k < min) continue;
    toLab(data, p * 4, o);
    L += o[0] * k;
    a += o[1] * k;
    b += o[2] * k;
    w += k;
  }
  return w > 0 ? { L: L / w, a: a / w, b: b / w } : null;
}

/** Stable per-pixel noise in 0..1 (for fine shimmer that doesn't crawl between renders). */
export function hash2(x: number, y: number) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (e0: number, e1: number, v: number) => {
  const t = clamp01((v - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
