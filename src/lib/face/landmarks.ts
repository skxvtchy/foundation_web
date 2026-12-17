import { MIRROR } from "./topology";

/** A landmark in pixel space (z shares the x scale). */
export interface Pt {
  x: number;
  y: number;
  z?: number;
}

/** A landmark normalised to its image: x and y in 0..1, z relative to image width. */
export interface NormLandmark {
  x: number;
  y: number;
  z: number;
}

const mirror = (ids: readonly number[]) => ids.map((i) => MIRROR[i]);

/*
 * Index sets below are written for the subject's right side (the left of an
 * unmirrored photo) and mirrored for the other side with MIRROR, so both
 * sides always use matching points.
 */

export const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152,
  148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

export const LIPS_OUTER = [
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185,
];
export const LIPS_INNER = [
  78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191,
];
/** Lower-lip centre, used for gloss highlights. */
export const LOWER_LIP_CENTER = [17, 14];

export interface SideRegions {
  /** Full eye opening, closed loop. */
  eye: number[];
  /** Upper lid lash line, outer corner → inner corner. */
  upperLid: number[];
  /** Lower lid lash line, outer corner → inner corner. */
  lowerLid: number[];
  /** Row just above the lid fold, outer → inner. */
  lidFold: number[];
  /** Crease row, outer → inner. */
  crease: number[];
  /** Brow, lower edge outer → inner. */
  browLower: number[];
  /** Brow, upper edge outer → inner. */
  browUpper: number[];
  /** Under-eye crescent below the lower lid, outer → inner. */
  underEye: number[];
  irisCenter: number;
  /** Cheek reference points. */
  cheekApple: [number, number];
  cheekBone: number[];
  temple: number;
  hollow: number[];
  templeLine: number[];
  jaw: number[];
  ear: number;
  mouthCorner: number;
  browBone: [number, number];
  innerCorner: [number, number];
}

const RIGHT: SideRegions = {
  eye: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
  upperLid: [33, 246, 161, 160, 159, 158, 157, 173, 133],
  lowerLid: [33, 7, 163, 144, 145, 153, 154, 155, 133],
  lidFold: [130, 247, 30, 29, 27, 28, 56, 190, 243],
  crease: [113, 225, 224, 223, 222, 221, 189],
  browLower: [46, 53, 52, 65, 55],
  browUpper: [70, 63, 105, 66, 107],
  underEye: [226, 31, 228, 229, 230, 231, 232, 233, 244],
  irisCenter: 468,
  cheekApple: [50, 205],
  cheekBone: [118, 117, 116, 143],
  temple: 127,
  hollow: [93, 137, 147, 187],
  templeLine: [71, 139, 34],
  jaw: [58, 172, 136, 150, 149],
  ear: 234,
  mouthCorner: 61,
  browBone: [224, 223],
  innerCorner: [133, 244],
};

const mirrorSide = (s: SideRegions): SideRegions => ({
  eye: mirror(s.eye),
  upperLid: mirror(s.upperLid),
  lowerLid: mirror(s.lowerLid),
  lidFold: mirror(s.lidFold),
  crease: mirror(s.crease),
  browLower: mirror(s.browLower),
  browUpper: mirror(s.browUpper),
  underEye: mirror(s.underEye),
  irisCenter: 473,
  cheekApple: mirror(s.cheekApple) as [number, number],
  cheekBone: mirror(s.cheekBone),
  temple: MIRROR[s.temple],
  hollow: mirror(s.hollow),
  templeLine: mirror(s.templeLine),
  jaw: mirror(s.jaw),
  ear: MIRROR[s.ear],
  mouthCorner: MIRROR[s.mouthCorner],
  browBone: mirror(s.browBone) as [number, number],
  innerCorner: mirror(s.innerCorner) as [number, number],
});

/** Regions for both sides of the face. */
export const SIDES: readonly SideRegions[] = [RIGHT, mirrorSide(RIGHT)];

export const NOSE_BRIDGE = [168, 6, 197, 195, 5];
export const CUPIDS_BOW: [number, number] = [0, 164];
export const FOREHEAD_CENTER = 151;
export const CHIN_CENTER = 199;
export const NOSE_TIP = 1;

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

export const lerp = (a: Pt, b: Pt, t: number): Pt => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export const centroid = (pts: Pt[]): Pt => {
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return { x: x / pts.length, y: y / pts.length };
};

/** Scale points about their centroid. */
export const scaleAbout = (pts: Pt[], s: number, c: Pt = centroid(pts)): Pt[] =>
  pts.map((p) => ({ x: c.x + (p.x - c.x) * s, y: c.y + (p.y - c.y) * s }));

/** Resample a polyline to n points evenly spaced by arc length. */
export function resample(pts: Pt[], n: number): Pt[] {
  if (pts.length < 2) return Array.from({ length: n }, () => ({ ...pts[0] }));
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + dist(pts[i - 1], pts[i]));
  const total = lens[lens.length - 1] || 1;
  const out: Pt[] = [];
  let seg = 1;
  for (let k = 0; k < n; k++) {
    const target = (k / (n - 1)) * total;
    while (seg < pts.length - 1 && lens[seg] < target) seg++;
    const span = lens[seg] - lens[seg - 1] || 1;
    out.push(lerp(pts[seg - 1], pts[seg], (target - lens[seg - 1]) / span));
  }
  return out;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function boundsOf(pts: Pt[], pad = 0): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

/** Trace a smooth closed curve through points (midpoint quadratic smoothing). */
export function traceClosed(ctx: CanvasRenderingContext2D | Path2D, pts: Pt[]) {
  const n = pts.length;
  if (n < 3) return;
  const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const start = mid(pts[n - 1], pts[0]);
  ctx.moveTo(start.x, start.y);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    ctx.quadraticCurveTo(p.x, p.y, m.x, m.y);
  }
  ctx.closePath();
}

/** Trace a smooth open curve through points. */
export function traceOpen(ctx: CanvasRenderingContext2D | Path2D, pts: Pt[]) {
  if (pts.length < 2) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const m = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 };
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

/** Pixel-space view of a face's landmarks. */
export class FacePoints {
  readonly p: Pt[];
  /** Ear-to-ear face width in pixels; most sizes scale from it. */
  readonly fw: number;

  constructor(landmarks: NormLandmark[], width: number, height: number) {
    this.p = landmarks.map((l) => ({ x: l.x * width, y: l.y * height, z: l.z * width }));
    this.fw = Math.max(1, dist(this.p[234], this.p[454]));
  }

  at = (i: number) => this.p[i];
  pick = (ids: readonly number[]) => ids.map((i) => this.p[i]);
}
