// The knight's great helm: the frame its faces hang on (rows of facets round
// the head bone, a point on the surface, a quad wound out from the centre),
// the helm itself, the red crest on top and the eyes glowing in the slit.
import { add, lerp3, mul, norm as nrm } from "@df/core/math/vec3.ts";
import type { HeroMesh, Tuple3 } from "@df/runtime/hero/rig.ts";
import { BIPED_INDEX } from "@df/runtime/hero/rig.ts";
import { PAGE_B } from "./knight-atlas.ts";
import type { Point } from "./knight-kit.ts";
import { loft, loftRing, regionUV, ring } from "./knight-kit.ts";
import { heroTri } from "@df/runtime/hero/mesh.ts";

export const HELM_Y = 1.5; // the helm sits on the neck here

// the helm: a faceted great helm with a proud brow, a pointed visor that comes to a prow down the front, and a
// rim that flares out at the back over the neck
export function helmFrame() {
  const headBone = BIPED_INDEX.head,
    helmTop = 0.36,
    HBOT = 0.015,
    helmV = (rel: number) => (helmTop - rel) / (helmTop - HBOT);
  // [height above HB, half-width, front depth, back depth, extra at the front point]
  const helm = [
    [0.36, 0.035, 0.03, 0.045, 0],
    [0.34, 0.08, 0.075, 0.095, 0],
    [0.3, 0.112, 0.108, 0.125, 0],
    [0.25, 0.126, 0.125, 0.135, 0.016],
    [0.21, 0.13, 0.135, 0.135, 0.03],
    [0.18, 0.124, 0.13, 0.132, 0.03],
    [0.15, 0.126, 0.14, 0.13, 0.05],
    [0.1, 0.12, 0.138, 0.128, 0.064],
    [0.05, 0.112, 0.124, 0.134, 0.04],
    [0.015, 0.116, 0.122, 0.152, 0.014],
  ];
  const helmRing = (rel: number) => {
    const row = helm.find((entry) => Math.abs(entry[0] - rel) < 1e-6);
    if (!row) {
      throw new Error(`helm: no row at ${rel}`);
    }
    return ring(12, HELM_Y + rel, row[1], row[2], row[3], {
      sq: 2.5,
      front: row[4],
    });
  };
  // a point on the helm's surface at height y, a fraction t of the way from the front point to ring point kn
  const onHelm = (t: number, y: number, facet: number) => {
    const rows = helm.map((row) => row[0]).sort((a, b) => a - b),
      rel = y - HELM_Y;
    let i = 0;
    while (i < rows.length - 2 && rows[i + 1] < rel) {
      i += 1;
    }
    const below = helmRing(rows[i]),
      above = helmRing(rows[i + 1]),
      frac = (rel - rows[i]) / (rows[i + 1] - rows[i]);
    return lerp3(
      lerp3(below[0], below[facet], t),
      lerp3(above[0], above[facet], t),
      frac
    );
  };
  const helmCenter = [0, HELM_Y + 0.18, 0];
  const quad = (
    mesh: HeroMesh,
    A: Point,
    B: Point,
    C: Point,
    D: Point,
    reg: number[],
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    inside = helmCenter
  ) => {
    heroTri(
      mesh,
      A,
      B,
      C,
      regionUV(reg, u0, v1),
      regionUV(reg, u1, v1),
      regionUV(reg, u1, v0),
      headBone,
      headBone,
      headBone,
      inside
    );
    heroTri(
      mesh,
      A,
      C,
      D,
      regionUV(reg, u0, v1),
      regionUV(reg, u1, v0),
      regionUV(reg, u0, v0),
      headBone,
      headBone,
      headBone,
      inside
    );
  };
  return { headBone, helm, helmV, helmRing, onHelm, helmCenter, quad };
}
export type HelmFrame = ReturnType<typeof helmFrame>;

export function buildHelm(
  head: HeroMesh,
  { headBone, helm, helmV, helmRing }: HelmFrame
) {
  loft(
    head,
    helm.map((row) => loftRing(helmRing(row[0]), headBone, helmV(row[0]))),
    PAGE_B.helm,
    { capA: true }
  );
}

// the crest: a red horsehair brush from the brow over the top, raked back, on a gold base; the plume streams
// from its back end (cloth, see makeHero)
export function buildCrest(head: HeroMesh, { helmCenter, quad }: HelmFrame) {
  const steps = 10,
    path: Tuple3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = 0.55 + (i / steps) * 2.2;
    path.push([0, helmCenter[1] + Math.sin(a) * 0.185, Math.cos(a) * 0.14]);
  }
  const out = (point: number[]) =>
    nrm([0, point[1] - helmCenter[1], point[2] - helmCenter[2]]);
  const lift = (point: number[], height: number, x: number, back = 0) => {
    const normal = out(point);
    return [
      x,
      point[1] + normal[1] * height,
      point[2] + normal[2] * height - back,
    ];
  };
  const crestH = [
    0.03, 0.06, 0.088, 0.108, 0.122, 0.13, 0.132, 0.128, 0.115, 0.095, 0.065,
  ];
  const top = (i: number) =>
    lift(path[i], crestH[i] + (i % 2 ? 0.007 : -0.004), 0, (0.035 * i) / steps);
  const plumeReg = PAGE_B.plume,
    crestReg = PAGE_B.crest;
  for (let i = 0; i < steps; i += 1) {
    const u0 = i / steps,
      u1 = (i + 1) / steps,
      a = path[i],
      b = path[i + 1],
      topA = top(i),
      topB = top(i + 1);
    for (const x of [-1, 1]) {
      const baseW = 0.017 * x,
        topW = 0.008 * x;
      quad(
        head,
        lift(a, -0.006, baseW),
        lift(b, -0.006, baseW),
        [topW, topB[1], topB[2]],
        [topW, topA[1], topA[2]],
        plumeReg,
        u0,
        u1,
        0.02,
        0.8
      );
      quad(
        head,
        lift(a, -0.012, 0.021 * x),
        lift(b, -0.012, 0.021 * x),
        lift(b, 0.014, 0.021 * x),
        lift(a, 0.014, 0.021 * x),
        crestReg,
        u0,
        u1,
        0.1,
        0.9
      );
    }
    quad(
      head,
      [-0.008, topA[1], topA[2]],
      [-0.008, topB[1], topB[2]],
      [0.008, topB[1], topB[2]],
      [0.008, topA[1], topA[2]],
      plumeReg,
      u0,
      u1,
      0,
      0.06
    );
    quad(
      head,
      lift(a, 0.014, -0.021),
      lift(b, 0.014, -0.021),
      lift(b, 0.014, 0.021),
      lift(a, 0.014, 0.021),
      crestReg,
      u0,
      u1,
      0,
      0.1
    );
  }
  for (const i of [0, steps]) {
    const endTop = top(i);
    quad(
      head,
      lift(path[i], -0.006, -0.017),
      lift(path[i], -0.006, 0.017),
      [0.008, endTop[1], endTop[2]],
      [-0.008, endTop[1], endTop[2]],
      plumeReg,
      0.4,
      0.6,
      0.02,
      0.8,
      [0, helmCenter[1], i ? 0.1 : -0.1]
    );
  }
}

// the eyes: two glowing patches on the visor facets either side of the ridge, inside the slit
export function buildEyes(glow: HeroMesh, { onHelm, quad }: HelmFrame) {
  const slitLow = HELM_Y + 0.169,
    slitHigh = HELM_Y + 0.187,
    eyesReg = PAGE_B.eyes;
  for (const side of [1, -1]) {
    const facet = side > 0 ? 11 : 1; // the facet from the ridge to the next point round
    const visorPt = (t: number, y: number) => {
      const point = onHelm(t, y, facet);
      return add(point, mul(nrm([point[0], 0, point[2]]), 0.004));
    };
    const A = visorPt(0.18, slitLow),
      B = visorPt(0.8, slitLow),
      C = visorPt(0.8, slitHigh),
      D = visorPt(0.18, slitHigh),
      uOuter = side > 0 ? 1 : 0;
    quad(glow, A, B, C, D, eyesReg, 0.5, uOuter, 0, 1);
  }
}
