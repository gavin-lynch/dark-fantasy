// The knight's modelling kit: rings and lofts of shaped polygons, fins and boxes, each vertex tied
// to one bone and mapped into a region of a page, plus the masks that pick the trim and the glow.
import * as THREE from "three";
import {
  add,
  cross as crs,
  dot,
  lerp3,
  mul,
  norm as nrm,
  sub,
} from "@df/core/math/vec3.ts";
import type { HeroMesh, Tuple3 } from "@df/runtime/hero/rig.ts";
import { TEX_SIZE } from "./knight-atlas.ts";

// ---------- modelling kit ----------
/** a point or direction as [x, y, z] */
export type Point = readonly number[];
/** a per-point tweak of a ring: point index k and its angle round the axis */
type RingPointFn = (k: number, angle: number) => number;
export interface RingOptions {
  sq?: number;
  cx?: number;
  cz?: number;
  front?: number;
  yfn?: RingPointFn | null;
  rfn?: RingPointFn | null;
  mirror?: boolean;
}
// A ring of n points round a vertical axis: a superellipse (sq > 2 is boxier) with separate front/back depth.
// Point 0 is the front (+z); front pushes it out (a visor ridge, a knee cop).
export function ring(
  n: number,
  y: number,
  halfWidth: number,
  frontDepth: number,
  backDepth: number,
  {
    sq: squareness = 2.4,
    cx: centerX = 0,
    cz: centerZ = 0,
    front = 0,
    yfn = null,
    rfn = null,
    mirror = false,
  }: RingOptions = {}
) {
  const pts: Tuple3[] = [],
    exponent = 2 / squareness;
  for (let k = 0; k < n; k += 1) {
    const angle = Math.PI / 2 + (k / n) * Math.PI * 2,
      cos = Math.cos(angle),
      sin = Math.sin(angle);
    let x = Math.sign(cos) * Math.abs(cos) ** exponent * halfWidth,
      z =
        Math.sign(sin) *
        Math.abs(sin) ** exponent *
        (sin > 0 ? frontDepth : backDepth);
    if (k === 0) {
      z += front;
    }
    if (rfn) {
      const r = rfn(k, angle);
      x *= r;
      z *= r;
    }
    if (mirror) {
      x = -x;
      z = -z;
    }
    pts.push([x + centerX, y + (yfn ? yfn(k, angle) : 0), z + centerZ]);
  }
  return pts;
}
// a ring in the x-y plane at depth z (sabatons), point 0 at the bottom
export function ringXY(
  n: number,
  z: number,
  halfWidth: number,
  top: number,
  bot: number,
  { sq: squareness = 2.6, cx: centerX = 0 } = {}
) {
  const pts: Tuple3[] = [],
    exponent = 2 / squareness,
    centerY = (top + bot) / 2,
    halfHeight = (top - bot) / 2;
  for (let k = 0; k < n; k += 1) {
    const angle = -Math.PI / 2 + (k / n) * Math.PI * 2,
      cos = Math.cos(angle),
      sin = Math.sin(angle);
    pts.push([
      centerX + Math.sign(cos) * Math.abs(cos) ** exponent * halfWidth,
      centerY + Math.sign(sin) * Math.abs(sin) ** exponent * halfHeight,
      z,
    ]);
  }
  return pts;
}
const centroid = (pts: readonly Point[]) =>
  pts.reduce(
    (a: number[], p) => [
      a[0] + p[0] / pts.length,
      a[1] + p[1] / pts.length,
      a[2] + p[2] / pts.length,
    ],
    [0, 0, 0]
  );
export const edgeK = (
  y: number,
  y0: number,
  y1: number,
  k0: number,
  k1: number,
  mid = 1
) => {
  if (y === y0) {
    return k0;
  }
  if (y === y1) {
    return k1;
  }
  return mid;
};
export const bandK = (
  y: number,
  a: number,
  b: number,
  ka: number,
  kb: number,
  mid = 1
) => {
  if (y === a) {
    return ka;
  }
  if (y > b) {
    return kb;
  }
  return mid;
};
export const glowCol = (dist: number) => {
  if (dist < 0.3) {
    return "#fffaf0";
  }
  if (dist < 0.6) {
    return "#ffe0a0";
  }
  return "#ff9a4a";
};
export const joyMask = (dy: number, r: number) => {
  if (dy > 0.5) {
    return 2;
  }
  if (Math.abs(r - 4) < 1.4) {
    return 0.5;
  }
  return 2;
};
export const lameK = (row: number) => {
  if (row === 0) {
    return 1.25;
  }
  if (row === 6) {
    return 0.55;
  }
  return 1;
};
export const chainK = (x: number, y: number) => {
  if (y === 54 || y === 59) {
    return 0.7;
  }
  if ((x + y) % 6 < 3) {
    return 1.1;
  }
  return 0.9;
};
// p: positions, uv, b: bone per vertex, s: smoothing group per vertex (0 = flat)
export function makeMesh(): HeroMesh {
  return {
    p: [] as number[],
    uv: [] as number[],
    b: [] as number[],
    s: [] as number[],
  };
}
export function tri(
  mesh: HeroMesh,
  A: Point,
  B: Point,
  C: Point,
  uvA: number[],
  uvB: number[],
  uvC: number[],
  boneA: number,
  boneB: number,
  boneC: number,
  inside: Point,
  smoothGroup = 0
) {
  let B2 = B,
    C2 = C,
    ub2 = uvB,
    uc2 = uvC,
    bb2 = boneB,
    bc2 = boneC;
  const normal = crs(sub(B2, A), sub(C2, A)),
    mid = [
      (A[0] + B2[0] + C2[0]) / 3,
      (A[1] + B2[1] + C2[1]) / 3,
      (A[2] + B2[2] + C2[2]) / 3,
    ];
  if (inside && dot(normal, sub(mid, inside)) < 0) {
    B2 = C;
    C2 = B;
    ub2 = uvC;
    uc2 = uvB;
    bb2 = boneC;
    bc2 = boneB;
  }
  mesh.p.push(...A, ...B2, ...C2);
  mesh.uv.push(...uvA, ...ub2, ...uc2);
  mesh.b.push(boneA, bb2, bc2);
  mesh.s.push(smoothGroup, smoothGroup, smoothGroup);
}
export const regionUV = (reg: number[], u: number, v: number) => [
  (reg[0] + u * reg[2]) / TEX_SIZE,
  1 - (reg[1] + v * reg[3]) / TEX_SIZE,
];
// Loft through rings ({ pts, bone, v }). The front (ring point 0) lands in the middle of the region (shift 0.5).
interface LoftRing {
  pts: Tuple3[];
  bone: number;
  v: number;
}
interface LoftOptions {
  capA?: boolean;
  capB?: boolean;
  shift?: number;
  smooth?: number;
  insideAt?: Point | null;
}
export function loft(
  mesh: HeroMesh,
  rings: LoftRing[],
  reg: number[],
  {
    capA = false,
    capB = false,
    shift = 0.5,
    smooth = 0,
    insideAt = null,
  }: LoftOptions = {}
) {
  const n = rings[0].pts.length,
    shiftSteps = Math.round(shift * n),
    base = (k: number) => ((((k + shiftSteps) % n) + n) % n) / n;
  for (let r = 0; r < rings.length - 1; r += 1) {
    const lower = rings[r],
      upper = rings[r + 1],
      inside = insideAt || lerp3(centroid(lower.pts), centroid(upper.pts), 0.5);
    for (let k = 0; k < n; k += 1) {
      const kNext = (k + 1) % n,
        a = lower.pts[k],
        b = lower.pts[kNext],
        c = upper.pts[kNext],
        d = upper.pts[k];
      const u0 = base(k),
        u1 = base(k) + 1 / n;
      const uvA = regionUV(reg, u0, lower.v),
        uvB = regionUV(reg, u1, lower.v),
        uvC = regionUV(reg, u1, upper.v),
        uvD = regionUV(reg, u0, upper.v);
      tri(
        mesh,
        a,
        b,
        c,
        uvA,
        uvB,
        uvC,
        lower.bone,
        lower.bone,
        upper.bone,
        inside,
        smooth
      );
      tri(
        mesh,
        a,
        c,
        d,
        uvA,
        uvC,
        uvD,
        lower.bone,
        upper.bone,
        upper.bone,
        inside,
        smooth
      );
    }
  }
  const cap = (capRing: LoftRing, other: LoftRing) => {
    const center = centroid(capRing.pts),
      inside = insideAt || sub(center, sub(center, centroid(other.pts)));
    for (let k = 0; k < n; k += 1) {
      tri(
        mesh,
        center,
        capRing.pts[k],
        capRing.pts[(k + 1) % n],
        regionUV(reg, base(k) + 0.5 / n, capRing.v),
        regionUV(reg, base(k), capRing.v),
        regionUV(reg, base(k) + 1 / n, capRing.v),
        capRing.bone,
        capRing.bone,
        capRing.bone,
        inside,
        smooth
      );
    }
  };
  if (capA) {
    cap(rings[0], rings[1]);
  }
  if (capB) {
    const last = rings.at(-1),
      beforeLast = rings.at(-2);
    if (!(last && beforeLast)) {
      throw new Error("loft: capB needs at least two rings");
    }
    cap(last, beforeLast);
  }
}
// a curved three-sided fin (the thumb)
export function fin(
  mesh: HeroMesh,
  base: number[],
  dir: Point,
  len: number,
  halfWidth: number,
  depth: number,
  bend: Point,
  bone: number,
  reg: number[]
) {
  const axis = nrm(dir),
    up0 = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const side = nrm(crs(axis, up0)),
    thick = nrm(crs(side, axis));
  const basePts = [
    add(base, mul(side, halfWidth)),
    add(base, mul(side, -halfWidth)),
    add(base, mul(thick, depth)),
  ];
  const mid = basePts.map((p) =>
    add(lerp3(p, base, 0.2), add(mul(axis, len * 0.5), mul(bend, 0.5)))
  );
  const tip = add(base, add(mul(axis, len), bend)),
    inside = lerp3(base, tip, 0.3);
  for (let k = 0; k < 3; k += 1) {
    const kNext = (k + 1) % 3,
      u0 = k / 3,
      u1 = (k + 1) / 3;
    tri(
      mesh,
      basePts[k],
      basePts[kNext],
      mid[kNext],
      regionUV(reg, u0, 0.98),
      regionUV(reg, u1, 0.98),
      regionUV(reg, u1, 0.5),
      bone,
      bone,
      bone,
      inside
    );
    tri(
      mesh,
      basePts[k],
      mid[kNext],
      mid[k],
      regionUV(reg, u0, 0.98),
      regionUV(reg, u1, 0.5),
      regionUV(reg, u0, 0.5),
      bone,
      bone,
      bone,
      inside
    );
    tri(
      mesh,
      mid[k],
      mid[kNext],
      tip,
      regionUV(reg, u0, 0.5),
      regionUV(reg, u1, 0.5),
      regionUV(reg, (u0 + u1) / 2, 0.03),
      bone,
      bone,
      bone,
      inside
    );
  }
}
// a box turned by a rotation and moved (tassets, the sword and scabbard)
export function box(
  mesh: HeroMesh,
  center: number[],
  halfSize: number[],
  rot: number[],
  reg: number[],
  bone: number
) {
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    place = (x: number, y: number, z: number) =>
      new THREE.Vector3(x, y, z)
        .applyQuaternion(quat)
        .add(new THREE.Vector3(...center))
        .toArray();
  const corners = [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ].map(([x, y, z]) =>
    place(x * halfSize[0], y * halfSize[1], z * halfSize[2])
  );
  for (const [a, b, c, d] of [
    [0, 1, 2, 3],
    [5, 4, 7, 6],
    [4, 0, 3, 7],
    [1, 5, 6, 2],
    [3, 2, 6, 7],
    [4, 5, 1, 0],
  ]) {
    tri(
      mesh,
      corners[a],
      corners[b],
      corners[c],
      regionUV(reg, 0, 1),
      regionUV(reg, 1, 1),
      regionUV(reg, 1, 0),
      bone,
      bone,
      bone,
      center
    );
    tri(
      mesh,
      corners[a],
      corners[c],
      corners[d],
      regionUV(reg, 0, 1),
      regionUV(reg, 1, 0),
      regionUV(reg, 0, 0),
      bone,
      bone,
      bone,
      center
    );
  }
}
export const loftRing = (pts: Tuple3[], bone: number, v: number): LoftRing => ({
  pts,
  bone,
  v,
});
