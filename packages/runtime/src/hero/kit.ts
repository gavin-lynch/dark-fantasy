// The hero mesh's modelling kit: rings and lofts of shaped polygons, fins and boxes, each vertex tied
// to one bone and mapped into a region of a page. heroKit(texSize) binds the region-mapping kit to
// one page size; the rings are plain point lists.
import { turnedCorners } from "@df/render/mesh/shapes.ts";
import type { Region } from "@df/render/texture/page.ts";
import { pageUV } from "@df/render/texture/page.ts";
import * as THREE from "three";
import {
  add,
  cross as crs,
  lerp3,
  mul,
  norm as nrm,
  sub,
} from "@df/core/math/vec3.ts";
import { ringAngle } from "@df/core/math/ring.ts";
import type { HeroMesh, Tuple3 } from "./rig.ts";
import { heroTri } from "./mesh.ts";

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
    const angle = ringAngle(k, n, 0, Math.PI / 2),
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
    const angle = ringAngle(k, n, 0, -Math.PI / 2),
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

/** one ring of a loft: its points, the bone they ride and the v they map to */
export interface LoftRing {
  pts: Tuple3[];
  bone: number;
  v: number;
}
export interface LoftOptions {
  capA?: boolean;
  capB?: boolean;
  shift?: number;
  smooth?: number;
  insideAt?: Point | null;
}
export const loftRing = (pts: Tuple3[], bone: number, v: number): LoftRing => ({
  pts,
  bone,
  v,
});

/** the region-mapping kit for one page size */
export function heroKit(texSize: number) {
  const regionUV = pageUV(texSize);
  // Loft through rings ({ pts, bone, v }). The front (ring point 0) lands in the middle of the region (shift 0.5).
  function loft(
    mesh: HeroMesh,
    rings: LoftRing[],
    reg: Region,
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
        inside =
          insideAt || lerp3(centroid(lower.pts), centroid(upper.pts), 0.5);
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
        heroTri(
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
        heroTri(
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
        heroTri(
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
  function fin(
    mesh: HeroMesh,
    base: number[],
    dir: Point,
    len: number,
    halfWidth: number,
    depth: number,
    bend: Point,
    bone: number,
    reg: Region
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
      heroTri(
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
      heroTri(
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
      heroTri(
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
  function box(
    mesh: HeroMesh,
    center: number[],
    halfSize: number[],
    rot: number[],
    reg: Region,
    bone: number
  ) {
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
    const corners = turnedCorners(center, halfSize, quat);
    for (const [a, b, c, d] of [
      [0, 1, 2, 3],
      [5, 4, 7, 6],
      [4, 0, 3, 7],
      [1, 5, 6, 2],
      [3, 2, 6, 7],
      [4, 5, 1, 0],
    ]) {
      heroTri(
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
      heroTri(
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
  return { regionUV, loft, fin, box };
}
