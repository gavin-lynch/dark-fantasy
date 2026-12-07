// The knight: about 1.8 m in dark steel plate with gold trim, a faceted helm with a
// pointed visor ridge, an eye slit his eyes glow through, a gold crest and a red
// horsehair plume; layered pauldrons, gauntlets, tassets, knee cops, pointed
// sabatons, a cream scarf, a teal cloak with a gold border and a longsword at his
// hip. Built the way PS1 lead characters were: one low-poly mesh of shaped
// polygons, every vertex tied to one bone (no blending), skinned on the CPU by the
// runtime's rig machinery, textured from two hand-painted 256x256 pages.
//
// This is CONTENT: the kit supplies the skeleton contract (bone names, the 2x3
// expression grid, the L/R symmetry) and the animation; this file decides what
// the hero LOOKS like. Pass KNIGHT to the runtime's makeHero and the rig assembles
// any such HeroShape definition.

import { lerp3 } from "@df/core/math/vec3.ts";
import { texFromCanvas } from "@df/render/texture/canvas.ts";
import { ps1Texture } from "@df/render/material/psx.ts";
import {
  add,
  cross as crs,
  dot,
  mul,
  norm as nrm,
  sub,
} from "@df/core/math/vec3.ts";
import { clamp } from "@df/core/math/scalar.ts";
import type { BoneDef, HeroMesh, Vec3 } from "@df/runtime/hero/hero.ts";
import * as THREE from "three";
import { KNIGHT_CLIPS } from "./knight-clips.ts";

const TEX_SIZE = 256;
// page A (armour and cloth) and page B (helm, crest, plume, glowing eyes) regions [x, y, w, h]
const PAGE_A = {
  torso: [0, 0, 128, 96],
  leg: [128, 0, 64, 96],
  arm: [192, 0, 64, 96],
  shaft: [128, 96, 64, 24],
  foot: [128, 120, 64, 40],
  gaunt: [192, 96, 64, 32],
  pauld: [192, 128, 64, 32],
  tasset: [192, 160, 64, 32],
  scarf: [0, 96, 64, 32],
  cloak: [0, 128, 64, 64],
  blade: [64, 96, 64, 32],
  scabbard: [64, 128, 64, 32],
  pouch: [64, 160, 32, 32],
  grip: [96, 160, 32, 32],
  gold: [64, 192, 32, 32],
  leather: [96, 192, 32, 32],
};
const PAGE_B = {
  helm: [0, 0, 256, 128],
  plume: [128, 128, 128, 32],
  crest: [0, 160, 128, 32],
  eyes: [128, 160, 64, 32],
};
// ---------- modelling kit ----------
/** a point or direction as [x, y, z] */
type Point = readonly number[];
/** a per-point tweak of a ring: point index k and its angle round the axis */
type RingPointFn = (k: number, angle: number) => number;
interface RingOptions {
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
function ring(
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
  const pts: Vec3[] = [],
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
function ringXY(
  n: number,
  z: number,
  halfWidth: number,
  top: number,
  bot: number,
  { sq: squareness = 2.6, cx: centerX = 0 } = {}
) {
  const pts: Vec3[] = [],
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
const edgeK = (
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
const bandK = (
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
const glowCol = (dist: number) => {
  if (dist < 0.3) {
    return "#fffaf0";
  }
  if (dist < 0.6) {
    return "#ffe0a0";
  }
  return "#ff9a4a";
};
const joyMask = (dy: number, r: number) => {
  if (dy > 0.5) {
    return 2;
  }
  if (Math.abs(r - 4) < 1.4) {
    return 0.5;
  }
  return 2;
};
const lameK = (row: number) => {
  if (row === 0) {
    return 1.25;
  }
  if (row === 6) {
    return 0.55;
  }
  return 1;
};
const chainK = (x: number, y: number) => {
  if (y === 54 || y === 59) {
    return 0.7;
  }
  if ((x + y) % 6 < 3) {
    return 1.1;
  }
  return 0.9;
};
// p: positions, uv, b: bone per vertex, s: smoothing group per vertex (0 = flat)
function makeMesh(): HeroMesh {
  return {
    p: [] as number[],
    uv: [] as number[],
    b: [] as number[],
    s: [] as number[],
  };
}
function tri(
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
const regionUV = (reg: number[], u: number, v: number) => [
  (reg[0] + u * reg[2]) / TEX_SIZE,
  1 - (reg[1] + v * reg[3]) / TEX_SIZE,
];
// Loft through rings ({ pts, bone, v }). The front (ring point 0) lands in the middle of the region (shift 0.5).
interface LoftRing {
  pts: Vec3[];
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
function loft(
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
function fin(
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
function box(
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
const loftRing = (pts: Vec3[], bone: number, v: number): LoftRing => ({
  pts,
  bone,
  v,
});

// ---------- the model (rest pose, feet at 0, facing +z; x > 0 is his left). About 1.82 m to the helm top.
const BONES: BoneDef[] = [
  ["hips", -1, [0, 0.94, 0]],
  ["torso", 0, [0, 0.1, 0]],
  ["head", 1, [0, 0.46, 0.01]],
  ["hair", 2, [0, 0.27, -0.2]],
  ["pack", 0, [0.235, 0.02, 0.03]],
  ["shL", 1, [0.235, 0.38, 0]],
  ["elL", 5, [0, -0.3, 0]],
  ["wrL", 6, [0, -0.26, 0]],
  ["shR", 1, [-0.235, 0.38, 0]],
  ["elR", 8, [0, -0.3, 0]],
  ["wrR", 9, [0, -0.26, 0]],
  ["thL", 0, [0.1, -0.02, 0]],
  ["knL", 11, [0, -0.42, 0]],
  ["ankL", 12, [0, -0.41, 0]],
  ["thR", 0, [-0.1, -0.02, 0]],
  ["knR", 14, [0, -0.42, 0]],
  ["ankR", 15, [0, -0.41, 0]],
];
const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const HELM_Y = 1.5; // the helm sits on the neck here

function buildModel() {
  const body = makeMesh(),
    head = makeMesh(),
    glow = makeMesh(),
    hilt = makeMesh();
  const torsoBone = BONE_INDEX.torso,
    hipsBone = BONE_INDEX.hips;
  // torso: a breastplate with squared shoulders and a chest that comes to a ridge, a flared fauld, belt, a mail skirt
  const torsoV = (y: number) => (1.53 - y) / 0.71;
  loft(
    body,
    [
      loftRing(
        ring(8, 1.53, 0.08, 0.075, 0.075, { sq: 2.4 }),
        torsoBone,
        torsoV(1.53)
      ),
      loftRing(
        ring(8, 1.48, 0.15, 0.11, 0.105, { sq: 3 }),
        torsoBone,
        torsoV(1.48)
      ),
      loftRing(
        ring(8, 1.42, 0.21, 0.135, 0.125, { sq: 4.2 }),
        torsoBone,
        torsoV(1.42)
      ),
      loftRing(
        ring(8, 1.32, 0.205, 0.16, 0.13, { sq: 3.6, front: 0.016 }),
        torsoBone,
        torsoV(1.32)
      ),
      loftRing(
        ring(8, 1.22, 0.186, 0.156, 0.124, { sq: 3.2, front: 0.012 }),
        torsoBone,
        torsoV(1.22)
      ),
      loftRing(
        ring(8, 1.12, 0.165, 0.136, 0.114, { sq: 3 }),
        torsoBone,
        torsoV(1.12)
      ),
      loftRing(
        ring(8, 1.06, 0.152, 0.122, 0.11, { sq: 2.8 }),
        torsoBone,
        torsoV(1.06)
      ),
      loftRing(
        ring(8, 1.025, 0.185, 0.15, 0.134, { sq: 3.4 }),
        torsoBone,
        torsoV(1.025)
      ),
      loftRing(
        ring(8, 0.995, 0.165, 0.126, 0.12, { sq: 2.8 }),
        hipsBone,
        torsoV(0.995)
      ),
      loftRing(
        ring(8, 0.95, 0.172, 0.13, 0.126, { sq: 3 }),
        hipsBone,
        torsoV(0.95)
      ),
      loftRing(
        ring(8, 0.88, 0.17, 0.125, 0.13, { sq: 2.8 }),
        hipsBone,
        torsoV(0.88)
      ),
      loftRing(
        ring(8, 0.82, 0.1, 0.08, 0.09, { sq: 2.4 }),
        hipsBone,
        torsoV(0.82)
      ),
    ],
    PAGE_A.torso,
    { capA: true, capB: true }
  );
  // the cream scarf wound round the neck (smooth, soft against the plate)
  loft(
    body,
    [
      loftRing(ring(10, 1.585, 0.09, 0.094, 0.09), torsoBone, 0),
      loftRing(ring(10, 1.545, 0.118, 0.124, 0.114), torsoBone, 0.4),
      loftRing(ring(10, 1.505, 0.135, 0.142, 0.13), torsoBone, 0.75),
      loftRing(ring(10, 1.48, 0.13, 0.138, 0.126), torsoBone, 1),
    ],
    PAGE_A.scarf,
    { smooth: 1 }
  );
  // a pouch at the back of the right hip
  loft(
    body,
    [
      loftRing(
        ring(4, 1.0, 0.04, 0.055, 0.05, {
          sq: 5,
          cx: -0.12,
          cz: -0.12,
          mirror: true,
        }),
        hipsBone,
        0
      ),
      loftRing(
        ring(4, 0.9, 0.044, 0.058, 0.054, {
          sq: 5,
          cx: -0.12,
          cz: -0.12,
          mirror: true,
        }),
        hipsBone,
        1
      ),
    ],
    PAGE_A.pouch,
    { capA: true, capB: true }
  );
  // the longsword in its scabbard, hanging from the left hip and swinging (the hanger bone)
  {
    const hangBone = BONE_INDEX.pack,
      hip = [0.235, 0.96, 0.03],
      rot = [0.5, 0, 0.05],
      quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
    const alongHang = (dist: number) =>
      new THREE.Vector3(0, dist, 0)
        .applyQuaternion(quat)
        .add(new THREE.Vector3(...hip))
        .toArray();
    box(
      body,
      alongHang(-0.35),
      [0.026, 0.35, 0.014],
      rot,
      PAGE_A.scabbard,
      hangBone
    );
    box(body, alongHang(-0.7), [0.03, 0.03, 0.017], rot, PAGE_A.gold, hangBone);
    box(
      body,
      alongHang(-0.02),
      [0.03, 0.025, 0.017],
      rot,
      PAGE_A.gold,
      hangBone
    );
    // the hilt is its own mesh: it hides while the sword is drawn (main.js shows the sword in his hand instead)
    box(
      hilt,
      alongHang(0.035),
      [0.085, 0.013, 0.018],
      rot,
      PAGE_A.gold,
      hangBone
    );
    box(
      hilt,
      alongHang(0.11),
      [0.015, 0.065, 0.015],
      rot,
      PAGE_A.grip,
      hangBone
    );
    box(
      hilt,
      alongHang(0.19),
      [0.024, 0.022, 0.024],
      rot,
      PAGE_A.gold,
      hangBone
    );
  }

  for (const side of [1, -1]) {
    const sideTag = side > 0 ? "L" : "R",
      thighBone = BONE_INDEX[`th${sideTag}`],
      kneeBone = BONE_INDEX[`kn${sideTag}`],
      ankleBone = BONE_INDEX[`ank${sideTag}`],
      shoulderBone = BONE_INDEX[`sh${sideTag}`],
      elbowBone = BONE_INDEX[`el${sideTag}`],
      wristBone = BONE_INDEX[`wr${sideTag}`];
    // pauldron: an upper shell and a lame below it, squared off
    const pauldX = side * 0.258,
      pauldRing = (
        y: number,
        w: number,
        dx: number,
        v: number,
        bone = shoulderBone
      ) =>
        loftRing(
          ring(6, y, w, w, w, { cx: pauldX + side * dx, sq: 3.6 }),
          bone,
          v
        );
    loft(
      body,
      [
        pauldRing(1.535, 0.06, 0, 0, torsoBone),
        pauldRing(1.495, 0.135, 0.01, 0.22, torsoBone),
        pauldRing(1.435, 0.16, 0.02, 0.45, torsoBone),
        pauldRing(1.405, 0.165, 0.025, 0.54, torsoBone),
      ],
      PAGE_A.pauld,
      { capA: true }
    );
    loft(
      body,
      [
        pauldRing(1.415, 0.152, 0.03, 0.56),
        pauldRing(1.36, 0.16, 0.045, 0.85),
        pauldRing(1.34, 0.163, 0.05, 1),
      ],
      PAGE_A.pauld
    );
    // arm: rerebrace, an elbow cop, the vambrace, a flared cuff
    const armX = side * 0.235,
      armV = (dy: number) => (0.04 - dy) / 0.6;
    const armRing = (
      dy: number,
      w: number,
      front: number,
      back: number,
      bone: number,
      opts: RingOptions = {}
    ) =>
      loftRing(
        ring(6, 1.42 + dy, w, front, back, { cx: armX, ...opts }),
        bone,
        armV(dy)
      );
    loft(
      body,
      [
        armRing(0.04, 0.055, 0.058, 0.058, shoulderBone),
        armRing(-0.04, 0.068, 0.07, 0.068, shoulderBone),
        armRing(-0.18, 0.062, 0.064, 0.062, shoulderBone),
        armRing(-0.27, 0.058, 0.06, 0.058, shoulderBone),
        armRing(-0.295, 0.064, 0.062, 0.082, shoulderBone),
        armRing(-0.315, 0.062, 0.06, 0.076, elbowBone),
        armRing(-0.34, 0.062, 0.064, 0.062, elbowBone),
        armRing(-0.5, 0.054, 0.056, 0.054, elbowBone),
        armRing(-0.53, 0.066, 0.068, 0.066, elbowBone),
        armRing(-0.56, 0.05, 0.052, 0.052, elbowBone),
      ],
      PAGE_A.arm,
      { capA: true }
    );
    // gauntlet: a plated mitten, thin across the palm, with a thumb
    const handY = 0.86,
      handV = (dy: number) => (0.01 - dy) / 0.16;
    const handRing = (dy: number, w: number, front: number, back: number) =>
      loftRing(
        ring(6, handY + dy, w, front, back, { cx: armX, sq: 3 }),
        wristBone,
        handV(dy)
      );
    loft(
      body,
      [
        handRing(0.01, 0.045, 0.058, 0.05),
        handRing(-0.04, 0.044, 0.08, 0.052),
        handRing(-0.09, 0.04, 0.076, 0.048),
        handRing(-0.125, 0.033, 0.06, 0.04),
        handRing(-0.15, 0.022, 0.038, 0.026),
      ],
      PAGE_A.gaunt,
      { capA: true, capB: true }
    );
    fin(
      body,
      [armX - side * 0.015, handY - 0.045, 0.06],
      [-side * 0.25, -0.5, 1],
      0.075,
      0.022,
      0.018,
      [0, -0.01, 0],
      wristBone,
      PAGE_A.gaunt
    );
    // leg: cuisse, a knee cop, greave
    const legX = side * 0.1,
      legV = (y: number) => (0.96 - y) / 0.79;
    const legRing = (
      y: number,
      w: number,
      front: number,
      back: number,
      bone: number,
      opts: RingOptions = {}
    ) =>
      loftRing(
        ring(6, y, w, front, back, { cx: legX, ...opts }),
        bone,
        legV(y)
      );
    loft(
      body,
      [
        legRing(0.96, 0.095, 0.097, 0.1, thighBone),
        legRing(0.86, 0.106, 0.11, 0.112, thighBone),
        legRing(0.7, 0.098, 0.102, 0.1, thighBone),
        legRing(0.57, 0.084, 0.09, 0.084, thighBone),
        legRing(0.535, 0.08, 0.086, 0.08, thighBone),
        legRing(0.505, 0.084, 0.09, 0.08, kneeBone, { front: 0.026 }),
        legRing(0.47, 0.078, 0.09, 0.078, kneeBone),
        legRing(0.36, 0.078, 0.08, 0.094, kneeBone),
        legRing(0.22, 0.066, 0.07, 0.072, kneeBone),
        legRing(0.17, 0.064, 0.068, 0.068, kneeBone),
      ],
      PAGE_A.leg,
      { capA: true }
    );
    // tassets: two plates over the front of the thigh
    box(
      body,
      [legX + side * 0.012, 0.92, 0.128],
      [0.085, 0.065, 0.011],
      [-0.14, 0, side * 0.1],
      PAGE_A.tasset,
      thighBone
    );
    box(
      body,
      [legX + side * 0.02, 0.815, 0.135],
      [0.08, 0.06, 0.011],
      [-0.2, 0, side * 0.13],
      PAGE_A.tasset,
      thighBone
    );
    // sabaton: a cuff, then a pointed foot of overlapping lames
    const sabatonV = (y: number) => (0.2 - y) / 0.1;
    loft(
      body,
      [
        loftRing(
          ring(8, 0.2, 0.076, 0.084, 0.084, { cx: legX, sq: 3 }),
          ankleBone,
          sabatonV(0.2)
        ),
        loftRing(
          ring(8, 0.17, 0.074, 0.082, 0.08, { cx: legX, sq: 3 }),
          ankleBone,
          sabatonV(0.17)
        ),
        loftRing(
          ring(8, 0.1, 0.076, 0.09, 0.084, { cx: legX, sq: 3 }),
          ankleBone,
          sabatonV(0.1)
        ),
      ],
      PAGE_A.shaft,
      { capA: true }
    );
    const footV = (z: number) => (z + 0.09) / 0.33;
    loft(
      body,
      [
        loftRing(
          ringXY(8, -0.09, 0.066, 0.11, 0.0, { cx: legX, sq: 3.6 }),
          ankleBone,
          footV(-0.09)
        ),
        loftRing(
          ringXY(8, -0.045, 0.076, 0.14, -0.004, { cx: legX, sq: 3.6 }),
          ankleBone,
          footV(-0.045)
        ),
        loftRing(
          ringXY(8, 0.04, 0.082, 0.125, -0.005, { cx: legX, sq: 3.6 }),
          ankleBone,
          footV(0.04)
        ),
        loftRing(
          ringXY(8, 0.12, 0.08, 0.095, -0.005, { cx: legX, sq: 3.6 }),
          ankleBone,
          footV(0.12)
        ),
        loftRing(
          ringXY(8, 0.19, 0.066, 0.07, 0.0, { cx: legX, sq: 3.6 }),
          ankleBone,
          footV(0.19)
        ),
        loftRing(
          ringXY(8, 0.24, 0.036, 0.05, 0.012, { cx: legX }),
          ankleBone,
          footV(0.24)
        ),
      ],
      PAGE_A.foot,
      { capA: true, capB: true, shift: 0 }
    );
  }

  // the helm: a faceted great helm with a proud brow, a pointed visor that comes to a prow down the front, and a
  // rim that flares out at the back over the neck
  const headBone = BONE_INDEX.head,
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
  loft(
    head,
    helm.map((row) => loftRing(helmRing(row[0]), headBone, helmV(row[0]))),
    PAGE_B.helm,
    { capA: true }
  );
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
    tri(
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
    tri(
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
  // the crest: a red horsehair brush from the brow over the top, raked back, on a gold base; the plume streams
  // from its back end (cloth, see makeHero)
  {
    const steps = 10,
      path: Vec3[] = [];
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
      lift(
        path[i],
        crestH[i] + (i % 2 ? 0.007 : -0.004),
        0,
        (0.035 * i) / steps
      );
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
  {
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
      tri(
        glow,
        A,
        B,
        C,
        regionUV(eyesReg, 0.5, 1),
        regionUV(eyesReg, uOuter, 1),
        regionUV(eyesReg, uOuter, 0),
        headBone,
        headBone,
        headBone,
        helmCenter
      );
      tri(
        glow,
        A,
        C,
        D,
        regionUV(eyesReg, 0.5, 1),
        regionUV(eyesReg, uOuter, 0),
        regionUV(eyesReg, 0.5, 0),
        headBone,
        headBone,
        headBone,
        helmCenter
      );
    }
  }
  return { body, head, glow, hilt };
}
// the longsword in his hand, in the right wrist's own frame: the grip through the fist, the blade straight ahead
// of it (when the wrist turns down, in line with the arm), a gold cross-guard and pommel, a point
export const SWORD = { base: [0, -0.075, 0.2], tip: [0, -0.075, 1.24] };
function swordGeometry() {
  const mesh = makeMesh(),
    y = -0.075;
  box(mesh, [0, y, 0.0], [0.022, 0.022, 0.09], [0, 0, 0], PAGE_A.grip, 0);
  box(mesh, [0, y, 0.11], [0.15, 0.021, 0.026], [0, 0, 0], PAGE_A.gold, 0);
  box(mesh, [0, y, -0.12], [0.034, 0.034, 0.034], [0, 0, 0], PAGE_A.gold, 0);
  box(mesh, [0, y, 0.6], [0.042, 0.009, 0.46], [0, 0, 0], PAGE_A.blade, 0);
  const tip = [0, y, 1.24],
    taper = [
      [-0.042, y - 0.009, 1.06],
      [0.042, y - 0.009, 1.06],
      [0.042, y + 0.009, 1.06],
      [-0.042, y + 0.009, 1.06],
    ];
  for (let i = 0; i < 4; i += 1) {
    tri(
      mesh,
      taper[i],
      taper[(i + 1) % 4],
      tip,
      regionUV(PAGE_A.blade, 0.1, i % 2),
      regionUV(PAGE_A.blade, 0.9, (i + 1) % 2),
      regionUV(PAGE_A.blade, 0.5, 0.5),
      0,
      0,
      0,
      [0, y, 1.1]
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(mesh.p, 3)
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(mesh.uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

// ---------- hand-painted textures ----------
const tint = (hex: THREE.ColorRepresentation, scale = 1) => {
  const color = new THREE.Color(hex).multiplyScalar(scale);
  return `rgb(${Math.trunc(Math.min(255, color.r * 255))},${Math.trunc(Math.min(255, color.g * 255))},${Math.trunc(
    Math.min(255, color.b * 255)
  )})`;
};
const bladeCol = (fromSpine: number, fromMid: number) => {
  if (fromSpine > 0.82 || fromMid > 0.9) {
    return "#f4f8ff";
  }
  if (fromSpine < 0.14) {
    return tint("#7a8498", 1);
  }
  return tint("#c4cee0", 1.05 - fromSpine * 0.35);
};
const mixc = (
  a: THREE.ColorRepresentation,
  b: THREE.ColorRepresentation,
  t: number
) =>
  "#" +
  new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1)).getHexString();
function painter(ctx: CanvasRenderingContext2D, seed = 1) {
  let rngState = seed;
  const rnd = () => {
    rngState = (rngState * 16_807) % 2_147_483_647;
    return (rngState - 1) / 2_147_483_646;
  };
  const plot = (x: number, y: number, col: string, w = 1, h = 1) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const ell = (cx: number, cy: number, rx: number, ry: number, col: string) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) {
          plot(x, y, col);
        }
      }
    }
  };
  return { px: plot, ell, rnd };
}
const lit = (u: number) => Math.cos((u - 0.58) * 6.283); // u in 0..1 round the part, lit from the front-left
const PAL = {
  steel: "#6e7d96",
  steelL: "#d2deec",
  steelD: "#2c3440",
  gold: "#d6a640",
  goldL: "#ffe08a",
  goldD: "#7a5418",
  leather: "#4a3020",
  leatherL: "#7a5232",
  trousers: "#262a3a",
  mail: "#3c4452",
  cloak: "#215a72",
  cloakD: "#123446",
  cream: "#ece0c2",
  creamD: "#c4b08a",
  plume: "#b01e22",
};
// polished plate: a cool base, a bright streak on the lit side, darker toward the edges and the plate's lower edge
const steelK = (u: number, v: number) => {
  const light = lit(u);
  return (
    0.6 +
    0.36 * (light * 0.5 + 0.5) +
    (light > 0.55 && light < 0.86
      ? 0.42 * (1 - Math.abs(light - 0.7) / 0.16)
      : 0) -
    0.14 * v
  );
};

function paintBody() {
  const canvas = document.createElement("canvas");
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("paintBody: no 2d canvas context");
  }
  const { px: plot, ell, rnd } = painter(ctx, 7);
  const plate = (
    reg: number[],
    y0: number,
    y1: number,
    { col = PAL.steel, trimTop = false, trimBot = false, u0 = 0, u1 = 1 } = {}
  ) => {
    const [regX, regY, regW] = reg;
    for (let y = y0; y < y1; y += 1) {
      for (let x = Math.floor(u0 * regW); x < Math.ceil(u1 * regW); x += 1) {
        const u = (x + 0.5) / regW,
          v = (y - y0) / Math.max(1, y1 - y0 - 1);
        plot(
          regX + x,
          regY + y,
          tint(col, steelK(u, v) * edgeK(y, y0, y1 - 1, 1.25, 0.6))
        );
      }
    }
    for (let x = Math.floor(u0 * regW); x < Math.ceil(u1 * regW); x += 1) {
      const shine = 0.75 + 0.4 * (lit((x + 0.5) / regW) * 0.5 + 0.5);
      if (trimTop) {
        plot(regX + x, regY + y0, tint(PAL.gold, shine * 1.2));
        plot(regX + x, regY + y0 + 1, tint(PAL.gold, shine * 0.85));
      }
      if (trimBot) {
        plot(regX + x, regY + y1 - 2, tint(PAL.gold, shine * 1.1));
        plot(regX + x, regY + y1 - 1, tint(PAL.goldD, shine));
      }
    }
  };
  const rivets = (reg: number[], y: number, step = 8) => {
    for (let x = 3; x < reg[2]; x += step) {
      plot(reg[0] + x, reg[1] + y, PAL.goldD, 2, 2);
      plot(reg[0] + x, reg[1] + y, PAL.goldL);
    }
  };
  const scratches = (reg: number[], y0: number, y1: number, n: number) => {
    for (let i = 0; i < n; i += 1) {
      const x = reg[0] + rnd() * reg[2],
        y = reg[1] + y0 + rnd() * (y1 - y0);
      for (let k = 0; k < 4; k += 1) {
        plot(x + k, y + k * 0.35, tint(PAL.steelL, 0.95));
      }
    }
  };
  const pbTorso = () => {
    // ----- torso: breastplate and backplate, gold-trimmed edges, a sunburst on the chest, fauld lames, belt, mail -----
    const { torso } = PAGE_A,
      ridgeX = torso[0] + 64;
    plate(torso, 0, 7, { trimBot: true });
    plate(torso, 7, 63, { trimTop: false });
    for (let y = 7; y < 63; y += 1) {
      plot(ridgeX, torso[1] + y, tint(PAL.steelL, 1.05));
      plot(ridgeX + 1, torso[1] + y, tint(PAL.steel, 0.55));
    } // the ridge
    for (let x = 0; x < 128; x += 1) {
      const k = 0.75 + 0.4 * (lit((x + 0.5) / 128) * 0.5 + 0.5);
      plot(torso[0] + x, torso[1] + 7, tint(PAL.gold, k * 1.15));
      plot(torso[0] + x, torso[1] + 8, tint(PAL.goldD, k));
      plot(torso[0] + x, torso[1] + 61, tint(PAL.gold, k));
      plot(torso[0] + x, torso[1] + 62, tint(PAL.goldD, k));
    }
    for (const side of [-1, 1]) {
      for (let y = 9; y < 61; y += 1) {
        plot(ridgeX + side * 37, torso[1] + y, tint(PAL.gold, 0.95));
        plot(ridgeX + side * 38, torso[1] + y, PAL.goldD);
      } // side seams
    }
    return { T: torso, tx: ridgeX };
  };
  const { T: torso, tx: ridgeX } = pbTorso();
  const pbSunburst = () => {
    for (let a = 0; a < 16; a += 1) {
      const angle = (a / 16) * 6.283,
        rayLen = a % 2 ? 6 : 10;
      for (let k = 0; k < rayLen; k += 1) {
        plot(
          ridgeX + Math.cos(angle) * k,
          torso[1] + 30 + Math.sin(angle) * k * 0.9,
          tint(PAL.gold, 1.1 - k * 0.03)
        );
      }
    }
    ell(ridgeX, torso[1] + 30, 3, 3, PAL.goldL);
    for (let y = 12; y < 60; y += 8) {
      for (const side of [-1, 1]) {
        plot(ridgeX + side * 33, torso[1] + y, PAL.goldD, 2, 2);
        plot(ridgeX + side * 33, torso[1] + y, PAL.goldL);
      }
    }
    scratches(torso, 10, 58, 18);
    for (let i = 0; i < 3; i += 1) {
      plate(torso, 63 + i * 3, 66 + i * 3, { trimBot: i === 2 });
    }
  };
  pbSunburst();
  const pbBelt = () => {
    for (let y = 72; y < 80; y += 1) {
      for (let x = 0; x < 128; x += 1) {
        plot(
          torso[0] + x,
          torso[1] + y,
          tint(
            PAL.leather,
            (y === 72 || y === 79 ? 0.6 : 1) *
              (0.8 + 0.3 * (lit((x + 0.5) / 128) * 0.5 + 0.5))
          )
        );
      }
    }
    for (let x = 2; x < 128; x += 6) {
      plot(torso[0] + x, torso[1] + 75, PAL.gold, 2, 2);
    }
    plot(ridgeX - 6, torso[1] + 72, PAL.goldD, 13, 8);
    plot(ridgeX - 5, torso[1] + 73, PAL.gold, 11, 6);
    plot(ridgeX - 3, torso[1] + 75, PAL.goldD, 7, 2);
    plot(ridgeX - 5, torso[1] + 73, PAL.goldL, 11, 1);
  };
  pbBelt();
  const pbMail = () => {
    for (let y = 80; y < 96; y += 1) {
      for (let x = 0; x < 128; x += 1) {
        const ring2 = (x + (y % 2) * 2) % 4 < 2 ? 1.15 : 0.75;
        plot(
          torso[0] + x,
          torso[1] + y,
          tint(
            PAL.mail,
            ring2 * (0.75 + 0.35 * (lit((x + 0.5) / 128) * 0.5 + 0.5))
          )
        );
      }
    }
  };
  pbMail();
  const pbLegs = () => {
    // ----- legs: cuisse on the front over dark trousers, a bright knee cop with a gold boss, the greave -----
    const { leg } = PAGE_A;
    for (let y = 0; y < 96; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        plot(
          leg[0] + x,
          leg[1] + y,
          tint(PAL.trousers, 0.75 + 0.3 * (lit((x + 0.5) / 64) * 0.5 + 0.5))
        );
      }
    }
    plate(leg, 0, 50, { u0: 0.22, u1: 0.78, trimBot: true });
    plate(leg, 50, 60, { trimTop: true });
    ell(leg[0] + 32, leg[1] + 55, 3, 3, PAL.gold);
    plot(leg[0] + 31, leg[1] + 53, PAL.goldL, 2, 2);
    plate(leg, 60, 96, { trimTop: true, trimBot: true });
    for (const y of [70, 82]) {
      for (let x = 0; x < 64; x += 1) {
        plot(leg[0] + x, leg[1] + y, tint(PAL.steel, 0.5));
      }
    }
    scratches(leg, 4, 90, 10);
  };
  pbLegs();
  const pbArms = () => {
    // ----- arms: rerebrace over a dark gambeson, elbow cop, vambrace with gold bands, the cuff -----
    const { arm } = PAGE_A;
    for (let y = 0; y < 96; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        plot(
          arm[0] + x,
          arm[1] + y,
          tint("#3a3442", 0.75 + 0.3 * (lit((x + 0.5) / 64) * 0.5 + 0.5))
        );
      }
    }
    plate(arm, 0, 50, { u0: 0.15, u1: 0.85, trimBot: true });
    plate(arm, 50, 58, {});
    plate(arm, 60, 90, { trimTop: true, trimBot: true });
    plate(arm, 90, 96, { trimTop: true });
    for (let i = 0; i < 4; i += 1) {
      plot(arm[0] + 8 + i * 14, arm[1] + 54, PAL.goldL, 2, 2);
    }
  };
  pbArms();
  const pbGaunt = () => {
    // ----- gauntlets: finger lames -----
    plate(PAGE_A.gaunt, 0, 32, {});
    for (let y = 0; y < 6; y += 1) {
      plot(
        PAGE_A.gaunt[0],
        PAGE_A.gaunt[1] + y,
        tint(PAL.gold, y < 2 ? 1.15 : 0.85),
        64,
        1
      );
    }
    for (let y = 14; y < 32; y += 4) {
      for (let x = 0; x < 64; x += 1) {
        plot(PAGE_A.gaunt[0] + x, PAGE_A.gaunt[1] + y, tint(PAL.steel, 0.45));
      }
    }
  };
  pbGaunt();
  const pbSabaton = () => {
    // ----- sabatons: overlapping lames, a gold tip, dark soles -----
    plate(PAGE_A.shaft, 0, 24, { trimTop: true });
    const { foot } = PAGE_A;
    for (let y = 0; y < 40; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const lame = Math.floor(y / 7),
          lameRow = y % 7;
        plot(
          foot[0] + x,
          foot[1] + y,
          tint(
            PAL.steel,
            steelK((x + 0.5) / 64, 0) * lameK(lameRow) * (1 - lame * 0.02)
          )
        );
      }
    }
    for (let y = 0; y < 40; y += 1) {
      plot(foot[0], foot[1] + y, "#1a1a20", 8, 1);
      plot(foot[0] + 56, foot[1] + y, "#1a1a20", 8, 1);
    }
    for (let y = 34; y < 40; y += 1) {
      plot(
        foot[0] + 10,
        foot[1] + y,
        tint(PAL.gold, y === 34 ? 1.25 : 1),
        44,
        1
      );
    }
  };
  pbSabaton();
  const pbPauld = () => {
    // ----- pauldrons and tassets: plates with gold edges and rivets -----
    plate(PAGE_A.pauld, 0, 18, { trimBot: true });
    plate(PAGE_A.pauld, 18, 32, { trimTop: true, trimBot: true });
    rivets(PAGE_A.pauld, 12, 10);
    rivets(PAGE_A.pauld, 25, 10);
    plate(PAGE_A.tasset, 0, 32, { trimTop: true, trimBot: true });
    for (let y = 0; y < 32; y += 1) {
      plot(PAGE_A.tasset[0], PAGE_A.tasset[1] + y, PAL.gold, 2, 1);
      plot(PAGE_A.tasset[0] + 62, PAGE_A.tasset[1] + y, PAL.goldD, 2, 1);
    }
    rivets(PAGE_A.tasset, 5, 12);
  };
  pbPauld();
  const pbScarf = () => {
    // ----- scarf, cloak -----
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        plot(
          PAGE_A.scarf[0] + x,
          PAGE_A.scarf[1] + y,
          tint(
            PAL.cream,
            (0.82 + 0.22 * (lit((x + 0.5) / 64) * 0.5 + 0.5)) *
              (x % 4 === 0 ? 0.9 : 1)
          )
        );
      }
    }
    for (let x = 0; x < 64; x += 3) {
      plot(PAGE_A.scarf[0] + x, PAGE_A.scarf[1] + 26, PAL.creamD, 2, 6);
      plot(PAGE_A.scarf[0] + x + 2, PAGE_A.scarf[1] + 28, PAL.cream, 1, 4);
    }
  };
  pbScarf();
  const pbCloak = () => {
    const { cloak } = PAGE_A;
    for (let y = 0; y < 64; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const fold = Math.sin((x / 64) * Math.PI * 6 + y * 0.04);
        plot(
          cloak[0] + x,
          cloak[1] + y,
          tint(PAL.cloak, 0.78 + 0.22 * fold - 0.12 * (y / 64))
        );
      }
    }
    for (let x = 0; x < 64; x += 1) {
      for (let y = 54; y < 60; y += 1) {
        plot(cloak[0] + x, cloak[1] + y, tint(PAL.gold, chainK(x, y)));
      }
    }
    for (let y = 0; y < 60; y += 1) {
      plot(cloak[0], cloak[1] + y, PAL.gold, 2, 1);
      plot(cloak[0] + 62, cloak[1] + y, PAL.gold, 2, 1);
    }
    for (let x = 0; x < 64; x += 1) {
      const hem = 61 + Math.round(1.5 * Math.sin(x * 1.7));
      ctx.clearRect(cloak[0] + x, cloak[1] + hem, 1, 64 - hem);
    }
    for (let x = 0; x < 64; x += 1) {
      plot(cloak[0] + x, cloak[1], tint(PAL.cloakD, 0.9), 1, 3);
    }
  };
  pbCloak();
  const pbSmallA = () => {
    // ----- small things -----
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        plot(
          PAGE_A.scabbard[0] + x,
          PAGE_A.scabbard[1] + y,
          tint("#2a1c14", 0.8 + 0.35 * (lit((x + 0.5) / 64) * 0.5 + 0.5))
        );
      }
    }
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const fromSpine = Math.abs(y - 15.5) / 16,
          fromMid = Math.abs(x - 31.5) / 32;
        plot(
          PAGE_A.blade[0] + x,
          PAGE_A.blade[1] + y,
          bladeCol(fromSpine, fromMid)
        );
      }
    }
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        plot(
          PAGE_A.gold[0] + x,
          PAGE_A.gold[1] + y,
          tint(PAL.gold, 0.75 + 0.45 * (lit((x + 0.5) / 32) * 0.5 + 0.5))
        );
      }
    }
  };
  pbSmallA();
  const pbSmallB = () => {
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        plot(
          PAGE_A.grip[0] + x,
          PAGE_A.grip[1] + y,
          tint(PAL.leather, (x + y) % 6 < 3 ? 1.2 : 0.7)
        );
      }
    }
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        plot(
          PAGE_A.pouch[0] + x,
          PAGE_A.pouch[1] + y,
          tint(PAL.leather, 0.8 + 0.3 * (lit((x + 0.5) / 32) * 0.5 + 0.5))
        );
      }
    }
  };
  pbSmallB();
  const pbSmallC = () => {
    plot(PAGE_A.pouch[0], PAGE_A.pouch[1] + 10, PAL.leatherL, 32, 2);
    plot(PAGE_A.pouch[0] + 13, PAGE_A.pouch[1] + 12, PAL.gold, 5, 4);
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        plot(
          PAGE_A.leather[0] + x,
          PAGE_A.leather[1] + y,
          tint(PAL.leather, 0.9)
        );
      }
    }
  };
  pbSmallC();
  ps1Texture(ctx, TEX_SIZE, TEX_SIZE, {
    colors: 128,
    mottle: 0.015,
    dither: 3,
    seed: 3,
  });
  return texFromCanvas(canvas, false);
}

// page B: the helm, its crest, the plume, and the glowing eyes in six moods
function paintHead() {
  const canvas = document.createElement("canvas");
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("paintHead: no 2d canvas context");
  }
  const { px: plot, rnd } = painter(ctx, 23);
  const helmReg = PAGE_B.helm;
  const [, , helmW, helmH] = helmReg;
  const phDome = () => {
    // rows: the dome (0..36), a gold brow band (37..41), the brow (42..62), the eye slit (63..72), the visor (73..115), a gold rim (115..128)
    for (let y = 0; y < helmH; y += 1) {
      for (let x = 0; x < helmW; x += 1) {
        const u = (x + 0.5) / helmW,
          v = y / helmH;
        const shade = steelK(u, 0) * (0.9 + 0.12 * Math.sin(v * 3.14));
        plot(
          helmReg[0] + x,
          helmReg[1] + y,
          tint(mixc(PAL.steel, "#4a5668", 1 - v), shade)
        );
      }
    }
  };
  phDome();
  const phColumns = () => {
    // the gold bands, the eye slit and the visor's vents, a column at a time
    const bands = (x: number, shade: number) => {
      for (let y = 37; y < 42; y += 1) {
        plot(
          helmReg[0] + x,
          helmReg[1] + y,
          tint(PAL.gold, shade * edgeK(y, 37, 41, 1.25, 0.7))
        );
      }
      for (let y = 115; y < 128; y += 1) {
        plot(
          helmReg[0] + x,
          helmReg[1] + y,
          tint(PAL.gold, shade * bandK(y, 115, 125, 1.3, 0.65))
        );
      }
    };
    const slit = (x: number, front: number) => {
      // the eye slit, with a lit bevel above and a shadow below
      const top = 63 + Math.round(front * 6),
        bot = 72 - Math.round(front * 4);
      plot(helmReg[0] + x, helmReg[1] + top - 1, tint(PAL.steelL, 1.1));
      for (let y = top; y < bot; y += 1) {
        plot(helmReg[0] + x, helmReg[1] + y, "#07080c");
      }
      plot(helmReg[0] + x, helmReg[1] + bot, tint(PAL.steel, 0.4));
    };
    const vents = (x: number) => {
      for (let y = 84; y < 110; y += 5) {
        if ((x + Math.floor(y / 5)) % 4 === 0) {
          plot(helmReg[0] + x, helmReg[1] + y, "#0c0e14", 1, 2);
          plot(helmReg[0] + x, helmReg[1] + y + 2, tint(PAL.steelL, 0.8));
        }
      }
    };
    for (let x = 0; x < helmW; x += 1) {
      const u = (x + 0.5) / helmW,
        shade = 0.75 + 0.42 * (lit(u) * 0.5 + 0.5),
        front = Math.abs(u - 0.5);
      bands(x, shade);
      if (front < 0.21) {
        slit(x, front);
      }
      if (front > 0.035 && front < 0.15) {
        vents(x);
      }
    }
  };
  phColumns();
  const phProw = () => {
    for (let y = 42; y < helmH; y += 1) {
      if (y < 62 || y > 73) {
        plot(
          helmReg[0] + helmW / 2 - 1,
          helmReg[1] + y,
          tint(PAL.gold, 1.1),
          2,
          1
        );
      } // gold down the prow
    }
  };
  phProw();
  const phRivets = () => {
    for (let x = 6; x < helmW; x += 12) {
      plot(helmReg[0] + x, helmReg[1] + 120, PAL.goldD, 2, 2);
      plot(helmReg[0] + x, helmReg[1] + 120, PAL.goldL);
      plot(helmReg[0] + x + 6, helmReg[1] + 39, PAL.goldD, 2, 2);
    }
  };
  phRivets();
  const phScratch = () => {
    for (let i = 0; i < 24; i += 1) {
      const x = helmReg[0] + rnd() * helmW,
        y = helmReg[1] + rnd() * 110;
      for (let k = 0; k < 4; k += 1) {
        plot(x + k, y + k * 0.4, tint(PAL.steelL, 0.95));
      }
    }
  };
  phScratch();
  const phCrest = () => {
    // crest: gold with a darker edge; plume: red horsehair, deep at the root, brighter streaks, frayed tips
    const { crest } = PAGE_B;
    for (let y = 0; y < crest[3]; y += 1) {
      for (let x = 0; x < crest[2]; x += 1) {
        plot(
          crest[0] + x,
          crest[1] + y,
          tint(
            PAL.gold,
            (y < 3 ? 1.3 : 0.85 + 0.25 * Math.sin(x * 0.3)) * (y > 28 ? 0.6 : 1)
          )
        );
      }
    }
  };
  phCrest();
  const phPlume = () => {
    const { plume } = PAGE_B;
    for (let y = 0; y < plume[3]; y += 1) {
      for (let x = 0; x < plume[2]; x += 1) {
        const strand = Math.sin(x * 1.9) * 0.5 + Math.sin(x * 0.7 + 1) * 0.5,
          shade = 0.7 + 0.35 * strand + 0.15 * (y / plume[3]);
        plot(plume[0] + x, plume[1] + y, tint(PAL.plume, shade));
      }
    }
    for (let x = 0; x < plume[2]; x += 2) {
      const fray = 26 + Math.round(rnd() * 5);
      ctx.clearRect(plume[0] + x, plume[1] + fray, 2, plume[3] - fray);
    }
  };
  phPlume();
  const phEyes = () => {
    // the eyes: a glow in each half of a cell (left eye, right eye), six moods
    const { eyes } = PAGE_B;
    ctx.clearRect(eyes[0], eyes[1], 128, 96);
    const glow = (
      cx: number,
      cy: number,
      shape: (dx: number, dy: number) => number
    ) => {
      for (let dy = -6; dy <= 6; dy += 1) {
        for (let dx = -12; dx <= 12; dx += 1) {
          const dist = shape(dx, dy);
          if (dist > 1) {
            continue;
          }
          plot(cx + dx, cy + dy, glowCol(dist));
        }
      }
    };
    const moodShape = {
      neutral: () => (dx: number, dy: number) =>
        (dx / 9) ** 2 + (dy / 4.5) ** 2,
      blink: () => (dx: number, dy: number) => (dx / 9) ** 2 + (dy / 1.2) ** 2,
      determined: (inner: number) => (dx: number, dy: number) =>
        dy < -2 + inner * dx * 0.35 ? 2 : (dx / 9) ** 2 + (dy / 4.5) ** 2,
      surprised: () => (dx: number, dy: number) =>
        (dx / 7) ** 2 + (dy / 6) ** 2,
      joy: () => (dx: number, dy: number) => {
        const r = Math.hypot(dx * 0.7, dy);
        return joyMask(dy, r);
      },
      effort: (inner: number) => (dx: number, dy: number) =>
        Math.abs(Math.abs(dy) - (inner * dx + 6) * 0.45) < 1 && Math.abs(dx) < 8
          ? 0.5
          : 2,
    };
    (
      ["neutral", "blink", "determined", "surprised", "joy", "effort"] as const
    ).forEach((mood, i) => {
      const cellX = eyes[0] + (i % 2) * 64,
        cellY = eyes[1] + Math.floor(i / 2) * 32;
      for (const side of [-1, 1]) {
        const cx = cellX + 32 + side * 16,
          cy = cellY + 16,
          inner = -side; // the inner end points toward the ridge
        glow(cx, cy, moodShape[mood](inner));
      }
    });
    return { E: eyes };
  };
  const { E: eyes } = phEyes();
  const eyesImage = ctx.getImageData(eyes[0], eyes[1], 128, 96);
  ps1Texture(ctx, TEX_SIZE, 160, {
    colors: 96,
    mottle: 0.012,
    dither: 3,
    seed: 9,
  });
  ps1Texture(ctx, 128, 32, {
    colors: 24,
    mottle: 0,
    dither: 3,
    seed: 11,
    x0: 0,
    y0: 160,
  });
  ctx.putImageData(eyesImage, eyes[0], eyes[1]);
  return texFromCanvas(canvas, false);
}

// ---------- the knight as a HeroShape ----------
// Everything the runtime's rig machinery needs to assemble this hero: the bone
// tree, the two paint pages, the mesh, the sword's hit geometry, and its
// motion clips (knight-clips.ts). The animation's pose keys (thL/knL/shL/helm...) name bones from BONES.
export const KNIGHT = {
  ts: TEX_SIZE,
  ra: PAGE_A,
  rb: PAGE_B,
  bones: BONES,
  sword: SWORD,
  buildModel,
  swordGeometry,
  paintBody,
  paintHead,
  clips: KNIGHT_CLIPS,
};
