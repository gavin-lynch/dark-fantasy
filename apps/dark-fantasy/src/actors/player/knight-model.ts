// The knight's model: the bone tree, the body, head, glow and hilt meshes built with the kit in the
// rest pose, and the longsword's geometry in the right wrist's frame.
import * as THREE from "three";
import { add, lerp3, mul, norm as nrm } from "@df/core/math/vec3.ts";
import type { BoneDef, HeroMesh, Tuple3 } from "@df/runtime/hero/rig.ts";
import { PAGE_A, PAGE_B } from "./knight-atlas.ts";
import type { Point, RingOptions } from "./knight-kit.ts";
import {
  box,
  fin,
  loft,
  loftRing,
  makeMesh,
  regionUV,
  ring,
  ringXY,
  tri,
} from "./knight-kit.ts";

// ---------- the model (rest pose, feet at 0, facing +z; x > 0 is his left). About 1.82 m to the helm top.
export const BONES: BoneDef[] = [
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

export function buildModel() {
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
export function swordGeometry() {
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
