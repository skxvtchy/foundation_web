import { FACE_OVAL, type NormLandmark } from "./landmarks";
import { FACE_TRIANGLES } from "./topology";

/**
 * Turns 468 face landmarks into a smooth, textured 3D surface.
 *
 * Positions are in "face widths" (ear to ear = 1), y up, z toward the viewer.
 * Texture coordinates project the scan photo straight onto the surface, so the
 * makeup painted on the photo lands exactly where it belongs on the model.
 */
export interface FaceMeshData {
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  /** The raw landmark mesh (before smoothing), for the wireframe overlay. */
  rawPositions: Float32Array;
  rawIndices: Uint32Array;
  /** Per-vertex 0..1 opacity that feathers the mask's outline (hides stretched texture). */
  edgeFade: Float32Array;
  /** Map face-space x/y back to normalised photo coordinates. */
  toPhoto: (x: number, y: number) => { u: number; v: number };
}

const TARGET_DEPTH = 0.6; // nose tip to ear, in face widths (anatomical average)

export function buildFaceMesh(landmarks: NormLandmark[], subdivisions = 2): FaceMeshData {
  const lm = landmarks.slice(0, 468);
  const earR = lm[234];
  const earL = lm[454];
  const fw = Math.hypot(earR.x - earL.x, earR.y - earL.y) || 1;

  let cx = 0;
  let cy = 0;
  for (const l of lm) {
    cx += l.x;
    cy += l.y;
  }
  cx /= lm.length;
  cy /= lm.length;

  // Normalise depth so every scan has a believable profile.
  const nose = lm[1];
  const measured = ((earR.z + earL.z) / 2 - nose.z) / fw;
  const depthScale = measured > 0.01 ? Math.min(2.6, Math.max(0.7, TARGET_DEPTH / measured)) : 1.6;
  const cz = nose.z + (measured * fw) / 2;

  const raw = new Float32Array(lm.length * 3);
  lm.forEach((l, i) => {
    raw[i * 3] = (l.x - cx) / fw;
    raw[i * 3 + 1] = -(l.y - cy) / fw;
    raw[i * 3 + 2] = (-(l.z - cz) / fw) * depthScale;
  });

  let indices = Uint32Array.from(FACE_TRIANGLES);
  // Make triangles face the viewer (+z) whatever the photo's handedness.
  let facing = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3;
    const b = indices[t + 1] * 3;
    const c = indices[t + 2] * 3;
    facing +=
      (raw[b] - raw[a]) * (raw[c + 1] - raw[a + 1]) - (raw[b + 1] - raw[a + 1]) * (raw[c] - raw[a]);
  }
  if (facing < 0) {
    for (let t = 0; t < indices.length; t += 3) {
      const tmp = indices[t + 1];
      indices[t + 1] = indices[t + 2];
      indices[t + 2] = tmp;
    }
  }
  const rawIndices = indices.slice();

  let positions: Float32Array = raw.slice();
  for (let s = 0; s < subdivisions; s++) {
    const next = loopSubdivide(positions, indices);
    positions = next.positions;
    indices = next.indices;
  }

  const toPhoto = (x: number, y: number) => ({ u: x * fw + cx, v: cy - y * fw });
  const uvs = new Float32Array((positions.length / 3) * 2);
  for (let i = 0, j = 0; i < positions.length; i += 3, j += 2) {
    const { u, v } = toPhoto(positions[i], positions[i + 1]);
    uvs[j] = u;
    uvs[j + 1] = 1 - v; // three.js textures have v pointing up
  }

  // Feather the outline: steep sides near the ears stretch the photo, so fade them.
  const oval = FACE_OVAL.map((i) => [raw[i * 3], raw[i * 3 + 1]] as const);
  const edgeFade = new Float32Array(positions.length / 3);
  for (let v = 0; v < edgeFade.length; v++) {
    const d = distToPolyline(positions[v * 3], positions[v * 3 + 1], oval);
    const t = Math.min(1, d / EDGE_FEATHER);
    edgeFade[v] = t * t * (3 - 2 * t);
  }

  return { positions, uvs, indices, rawPositions: raw, rawIndices, edgeFade, toPhoto };
}

const EDGE_FEATHER = 0.055;

function distToPolyline(x: number, y: number, pts: readonly (readonly [number, number])[]) {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
    const d = Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
    if (d < best) best = d;
  }
  return best;
}

/** One step of Loop subdivision with boundary rules (keeps the outline crisp). */
function loopSubdivide(pos: Float32Array, idx: Uint32Array) {
  const nv = pos.length / 3;
  const edges = new Map<number, { id: number; a: number; b: number; opp: number[] }>();
  const key = (a: number, b: number) => (a < b ? a * nv + b : b * nv + a);
  const neighbors: Set<number>[] = Array.from({ length: nv }, () => new Set<number>());
  let nextId = nv;

  for (let t = 0; t < idx.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = idx[t + e];
      const b = idx[t + ((e + 1) % 3)];
      const c = idx[t + ((e + 2) % 3)];
      neighbors[a].add(b);
      neighbors[b].add(a);
      const k = key(a, b);
      const edge = edges.get(k);
      if (edge) edge.opp.push(c);
      else edges.set(k, { id: nextId++, a, b, opp: [c] });
    }
  }

  const out = new Float32Array(nextId * 3);
  const boundaryNbrs: number[][] = Array.from({ length: nv }, () => []);

  for (const { id, a, b, opp } of edges.values()) {
    for (let k = 0; k < 3; k++) {
      out[id * 3 + k] =
        opp.length === 2
          ? 0.375 * (pos[a * 3 + k] + pos[b * 3 + k]) +
            0.125 * (pos[opp[0] * 3 + k] + pos[opp[1] * 3 + k])
          : 0.5 * (pos[a * 3 + k] + pos[b * 3 + k]);
    }
    if (opp.length === 1) {
      boundaryNbrs[a].push(b);
      boundaryNbrs[b].push(a);
    }
  }

  for (let v = 0; v < nv; v++) {
    const bn = boundaryNbrs[v];
    for (let k = 0; k < 3; k++) {
      const p = pos[v * 3 + k];
      if (bn.length >= 2) {
        out[v * 3 + k] = 0.75 * p + 0.125 * (pos[bn[0] * 3 + k] + pos[bn[1] * 3 + k]);
      } else {
        const n = neighbors[v].size;
        const beta = n === 3 ? 3 / 16 : 3 / (8 * n);
        let sum = 0;
        for (const w of neighbors[v]) sum += pos[w * 3 + k];
        out[v * 3 + k] = (1 - n * beta) * p + beta * sum;
      }
    }
  }

  const tris = new Uint32Array(idx.length * 4);
  let o = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t];
    const b = idx[t + 1];
    const c = idx[t + 2];
    const ab = edges.get(key(a, b))!.id;
    const bc = edges.get(key(b, c))!.id;
    const ca = edges.get(key(c, a))!.id;
    tris.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], o);
    o += 12;
  }
  return { positions: out, indices: tris };
}
