// The knight: about 1.8 m in dark steel plate with gold trim, a faceted helm with a
// pointed visor ridge, an eye slit his eyes glow through, a gold crest and a red
// horsehair plume; layered pauldrons, gauntlets, tassets, knee cops, pointed
// sabatons, a cream scarf, a teal cloak with a gold border and a longsword at his
// hip. Built the way PS1 lead characters were: one low-poly mesh of shaped
// polygons, every vertex tied to one bone (no blending), skinned on the CPU by the
// kit's rig machinery, textured from two hand-painted 256x256 pages.
//
// This is CONTENT: the kit supplies the skeleton contract (bone names, the 2x3
// expression grid, the L/R symmetry) and the animation; this file decides what
// the hero LOOKS like. Pass KNIGHT to the kit's makeHero and the rig assembles
// any such HeroShape definition.
import * as THREE from "three";
import { ps1Texture, texFromCanvas } from "@df/engine/ps1.ts";
import { lerpV } from "@df/engine/motion.ts";
import {
  add,
  clamp,
  cross as crs,
  dot,
  mul,
  norm as nrm,
  sub,
} from "@df/engine/v3.ts";
import type { BoneDef, Vec3 } from "@df/kit/hero.ts";
import { KNIGHT_CLIPS } from "./knight-clips.ts";

const TS = 256;
// page A (armour and cloth) and page B (helm, crest, plume, glowing eyes) regions [x, y, w, h]
const RA = {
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
const RB = {
  helm: [0, 0, 256, 128],
  plume: [128, 128, 128, 32],
  crest: [0, 160, 128, 32],
  eyes: [128, 160, 64, 32],
};
// ---------- modelling kit ----------
// A ring of n points round a vertical axis: a superellipse (sq > 2 is boxier) with separate front/back depth.
// Point 0 is the front (+z); front pushes it out (a visor ridge, a knee cop).
function ring(
  n,
  y,
  w,
  f,
  b,
  {
    sq = 2.4,
    cx = 0,
    cz = 0,
    front = 0,
    yfn = null,
    rfn = null,
    mirror = false,
  } = {}
) {
  const pts: Vec3[] = [],
    e = 2 / sq;
  for (let k = 0; k < n; k += 1) {
    const th = Math.PI / 2 + (k / n) * Math.PI * 2,
      c = Math.cos(th),
      s = Math.sin(th);
    let x = Math.sign(c) * Math.abs(c) ** e * w,
      z = Math.sign(s) * Math.abs(s) ** e * (s > 0 ? f : b);
    if (k === 0) {
      z += front;
    }
    if (rfn) {
      const r = rfn(k, th);
      x *= r;
      z *= r;
    }
    if (mirror) {
      x = -x;
      z = -z;
    }
    pts.push([x + cx, y + (yfn ? yfn(k, th) : 0), z + cz]);
  }
  return pts;
}
// a ring in the x-y plane at depth z (sabatons), point 0 at the bottom
function ringXY(n, z, w, top, bot, { sq = 2.6, cx = 0 } = {}) {
  const pts: Vec3[] = [],
    e = 2 / sq,
    cy = (top + bot) / 2,
    h = (top - bot) / 2;
  for (let k = 0; k < n; k += 1) {
    const th = -Math.PI / 2 + (k / n) * Math.PI * 2,
      c = Math.cos(th),
      s = Math.sin(th);
    pts.push([
      cx + Math.sign(c) * Math.abs(c) ** e * w,
      cy + Math.sign(s) * Math.abs(s) ** e * h,
      z,
    ]);
  }
  return pts;
}
const cen = (r) =>
  r.reduce(
    (a, p) => [
      a[0] + p[0] / r.length,
      a[1] + p[1] / r.length,
      a[2] + p[2] / r.length,
    ],
    [0, 0, 0]
  );
const edgeK = (y, y0, y1, k0, k1, mid = 1) => {
  if (y === y0) {
    return k0;
  }
  if (y === y1) {
    return k1;
  }
  return mid;
};
const bandK = (y, a, b, ka, kb, mid = 1) => {
  if (y === a) {
    return ka;
  }
  if (y > b) {
    return kb;
  }
  return mid;
};
const glowCol = (d) => {
  if (d < 0.3) {
    return "#fffaf0";
  }
  if (d < 0.6) {
    return "#ffe0a0";
  }
  return "#ff9a4a";
};
const joyMask = (dy, r) => {
  if (dy > 0.5) {
    return 2;
  }
  if (Math.abs(r - 4) < 1.4) {
    return 0.5;
  }
  return 2;
};
const lameK = (yy) => {
  if (yy === 0) {
    return 1.25;
  }
  if (yy === 6) {
    return 0.55;
  }
  return 1;
};
const chainK = (x, y) => {
  if (y === 54 || y === 59) {
    return 0.7;
  }
  if ((x + y) % 6 < 3) {
    return 1.1;
  }
  return 0.9;
};
// p: positions, uv, b: bone per vertex, s: smoothing group per vertex (0 = flat)
function makeMesh() {
  return {
    p: [] as number[],
    uv: [] as number[],
    b: [] as number[],
    s: [] as number[],
  };
}
function tri(M, A, B, C, ua, ub, uc, ba, bb, bc, inside, sm = 0) {
  let B2 = B,
    C2 = C,
    ub2 = ub,
    uc2 = uc,
    bb2 = bb,
    bc2 = bc;
  const n = crs(sub(B2, A), sub(C2, A)),
    mid = [
      (A[0] + B2[0] + C2[0]) / 3,
      (A[1] + B2[1] + C2[1]) / 3,
      (A[2] + B2[2] + C2[2]) / 3,
    ];
  if (inside && dot(n, sub(mid, inside)) < 0) {
    B2 = C;
    C2 = B;
    ub2 = uc;
    uc2 = ub;
    bb2 = bc;
    bc2 = bb;
  }
  M.p.push(...A, ...B2, ...C2);
  M.uv.push(...ua, ...ub2, ...uc2);
  M.b.push(ba, bb2, bc2);
  M.s.push(sm, sm, sm);
}
const UV = (reg, u, v) => [
  (reg[0] + u * reg[2]) / TS,
  1 - (reg[1] + v * reg[3]) / TS,
];
// Loft through rings ({ pts, bone, v }). The front (ring point 0) lands in the middle of the region (shift 0.5).
function loft(
  M,
  rings,
  reg,
  { capA = false, capB = false, shift = 0.5, smooth = 0, insideAt = null } = {}
) {
  const n = rings[0].pts.length,
    sh = Math.round(shift * n),
    base = (k) => ((((k + sh) % n) + n) % n) / n;
  for (let r = 0; r < rings.length - 1; r += 1) {
    const R0 = rings[r],
      R1 = rings[r + 1],
      inside = insideAt || lerpV(cen(R0.pts), cen(R1.pts), 0.5);
    for (let k = 0; k < n; k += 1) {
      const k1 = (k + 1) % n,
        a = R0.pts[k],
        b = R0.pts[k1],
        c = R1.pts[k1],
        d = R1.pts[k];
      const u0 = base(k),
        u1 = base(k) + 1 / n;
      const ua = UV(reg, u0, R0.v),
        ub = UV(reg, u1, R0.v),
        uc = UV(reg, u1, R1.v),
        ud = UV(reg, u0, R1.v);
      tri(M, a, b, c, ua, ub, uc, R0.bone, R0.bone, R1.bone, inside, smooth);
      tri(M, a, c, d, ua, uc, ud, R0.bone, R1.bone, R1.bone, inside, smooth);
    }
  }
  const cap = (Rg, other) => {
    const c = cen(Rg.pts),
      inside = insideAt || sub(c, sub(c, cen(other.pts)));
    for (let k = 0; k < n; k += 1) {
      tri(
        M,
        c,
        Rg.pts[k],
        Rg.pts[(k + 1) % n],
        UV(reg, base(k) + 0.5 / n, Rg.v),
        UV(reg, base(k), Rg.v),
        UV(reg, base(k) + 1 / n, Rg.v),
        Rg.bone,
        Rg.bone,
        Rg.bone,
        inside,
        smooth
      );
    }
  };
  if (capA) {
    cap(rings[0], rings[1]);
  }
  if (capB) {
    cap(rings.at(-1), rings.at(-2));
  }
}
// a curved three-sided fin (the thumb)
function fin(M, base, dir, len, w, th, bend, bone, reg) {
  const d = nrm(dir),
    up0 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const side = nrm(crs(d, up0)),
    thick = nrm(crs(side, d));
  const B = [
    add(base, mul(side, w)),
    add(base, mul(side, -w)),
    add(base, mul(thick, th)),
  ];
  const mid = B.map((p) =>
    add(lerpV(p, base, 0.2), add(mul(d, len * 0.5), mul(bend, 0.5)))
  );
  const tip = add(base, add(mul(d, len), bend)),
    inside = lerpV(base, tip, 0.3);
  for (let k = 0; k < 3; k += 1) {
    const k1 = (k + 1) % 3,
      u0 = k / 3,
      u1 = (k + 1) / 3;
    tri(
      M,
      B[k],
      B[k1],
      mid[k1],
      UV(reg, u0, 0.98),
      UV(reg, u1, 0.98),
      UV(reg, u1, 0.5),
      bone,
      bone,
      bone,
      inside
    );
    tri(
      M,
      B[k],
      mid[k1],
      mid[k],
      UV(reg, u0, 0.98),
      UV(reg, u1, 0.5),
      UV(reg, u0, 0.5),
      bone,
      bone,
      bone,
      inside
    );
    tri(
      M,
      mid[k],
      mid[k1],
      tip,
      UV(reg, u0, 0.5),
      UV(reg, u1, 0.5),
      UV(reg, (u0 + u1) / 2, 0.03),
      bone,
      bone,
      bone,
      inside
    );
  }
}
// a box turned by a rotation and moved (tassets, the sword and scabbard)
function box(M, c, h, rot, reg, bone) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    P = (x, y, z) =>
      new THREE.Vector3(x, y, z)
        .applyQuaternion(q)
        .add(new THREE.Vector3(...c))
        .toArray();
  const v = [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ].map(([x, y, z]) => P(x * h[0], y * h[1], z * h[2]));
  for (const [a, b, cc, d] of [
    [0, 1, 2, 3],
    [5, 4, 7, 6],
    [4, 0, 3, 7],
    [1, 5, 6, 2],
    [3, 2, 6, 7],
    [4, 5, 1, 0],
  ]) {
    tri(
      M,
      v[a],
      v[b],
      v[cc],
      UV(reg, 0, 1),
      UV(reg, 1, 1),
      UV(reg, 1, 0),
      bone,
      bone,
      bone,
      c
    );
    tri(
      M,
      v[a],
      v[cc],
      v[d],
      UV(reg, 0, 1),
      UV(reg, 1, 0),
      UV(reg, 0, 0),
      bone,
      bone,
      bone,
      c
    );
  }
}
const R = (pts, bone, v) => ({ pts, bone, v });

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
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const HB = 1.5; // the helm sits on the neck here

function buildModel() {
  const body = makeMesh(),
    head = makeMesh(),
    glow = makeMesh(),
    hilt = makeMesh();
  const T = BI.torso,
    H = BI.hips;
  // torso: a breastplate with squared shoulders and a chest that comes to a ridge, a flared fauld, belt, a mail skirt
  const tv = (y) => (1.53 - y) / 0.71;
  loft(
    body,
    [
      R(ring(8, 1.53, 0.08, 0.075, 0.075, { sq: 2.4 }), T, tv(1.53)),
      R(ring(8, 1.48, 0.15, 0.11, 0.105, { sq: 3 }), T, tv(1.48)),
      R(ring(8, 1.42, 0.21, 0.135, 0.125, { sq: 4.2 }), T, tv(1.42)),
      R(
        ring(8, 1.32, 0.205, 0.16, 0.13, { sq: 3.6, front: 0.016 }),
        T,
        tv(1.32)
      ),
      R(
        ring(8, 1.22, 0.186, 0.156, 0.124, { sq: 3.2, front: 0.012 }),
        T,
        tv(1.22)
      ),
      R(ring(8, 1.12, 0.165, 0.136, 0.114, { sq: 3 }), T, tv(1.12)),
      R(ring(8, 1.06, 0.152, 0.122, 0.11, { sq: 2.8 }), T, tv(1.06)),
      R(ring(8, 1.025, 0.185, 0.15, 0.134, { sq: 3.4 }), T, tv(1.025)),
      R(ring(8, 0.995, 0.165, 0.126, 0.12, { sq: 2.8 }), H, tv(0.995)),
      R(ring(8, 0.95, 0.172, 0.13, 0.126, { sq: 3 }), H, tv(0.95)),
      R(ring(8, 0.88, 0.17, 0.125, 0.13, { sq: 2.8 }), H, tv(0.88)),
      R(ring(8, 0.82, 0.1, 0.08, 0.09, { sq: 2.4 }), H, tv(0.82)),
    ],
    RA.torso,
    { capA: true, capB: true }
  );
  // the cream scarf wound round the neck (smooth, soft against the plate)
  loft(
    body,
    [
      R(ring(10, 1.585, 0.09, 0.094, 0.09), T, 0),
      R(ring(10, 1.545, 0.118, 0.124, 0.114), T, 0.4),
      R(ring(10, 1.505, 0.135, 0.142, 0.13), T, 0.75),
      R(ring(10, 1.48, 0.13, 0.138, 0.126), T, 1),
    ],
    RA.scarf,
    { smooth: 1 }
  );
  // a pouch at the back of the right hip
  loft(
    body,
    [
      R(
        ring(4, 1.0, 0.04, 0.055, 0.05, {
          sq: 5,
          cx: -0.12,
          cz: -0.12,
          mirror: true,
        }),
        H,
        0
      ),
      R(
        ring(4, 0.9, 0.044, 0.058, 0.054, {
          sq: 5,
          cx: -0.12,
          cz: -0.12,
          mirror: true,
        }),
        H,
        1
      ),
    ],
    RA.pouch,
    { capA: true, capB: true }
  );
  // the longsword in its scabbard, hanging from the left hip and swinging (the hanger bone)
  {
    const pb = BI.pack,
      o = [0.235, 0.96, 0.03],
      rot = [0.5, 0, 0.05],
      q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
    const at = (d) =>
      new THREE.Vector3(0, d, 0)
        .applyQuaternion(q)
        .add(new THREE.Vector3(...o))
        .toArray();
    box(body, at(-0.35), [0.026, 0.35, 0.014], rot, RA.scabbard, pb);
    box(body, at(-0.7), [0.03, 0.03, 0.017], rot, RA.gold, pb);
    box(body, at(-0.02), [0.03, 0.025, 0.017], rot, RA.gold, pb);
    // the hilt is its own mesh: it hides while the sword is drawn (main.js shows the sword in his hand instead)
    box(hilt, at(0.035), [0.085, 0.013, 0.018], rot, RA.gold, pb);
    box(hilt, at(0.11), [0.015, 0.065, 0.015], rot, RA.grip, pb);
    box(hilt, at(0.19), [0.024, 0.022, 0.024], rot, RA.gold, pb);
  }

  for (const s of [1, -1]) {
    const L = s > 0 ? "L" : "R",
      th = BI[`th${L}`],
      kn = BI[`kn${L}`],
      an = BI[`ank${L}`],
      sh = BI[`sh${L}`],
      el = BI[`el${L}`],
      wr = BI[`wr${L}`];
    // pauldron: an upper shell and a lame below it, squared off
    const px = s * 0.258,
      P1 = (y, w, dx, v, bone = sh) =>
        R(ring(6, y, w, w, w, { cx: px + s * dx, sq: 3.6 }), bone, v);
    loft(
      body,
      [
        P1(1.535, 0.06, 0, 0, T),
        P1(1.495, 0.135, 0.01, 0.22, T),
        P1(1.435, 0.16, 0.02, 0.45, T),
        P1(1.405, 0.165, 0.025, 0.54, T),
      ],
      RA.pauld,
      { capA: true }
    );
    loft(
      body,
      [
        P1(1.415, 0.152, 0.03, 0.56),
        P1(1.36, 0.16, 0.045, 0.85),
        P1(1.34, 0.163, 0.05, 1),
      ],
      RA.pauld
    );
    // arm: rerebrace, an elbow cop, the vambrace, a flared cuff
    const ax = s * 0.235,
      av = (dy) => (0.04 - dy) / 0.6;
    const A = (dy, w, f, b, bone, o = {}) =>
      R(ring(6, 1.42 + dy, w, f, b, { cx: ax, ...o }), bone, av(dy));
    loft(
      body,
      [
        A(0.04, 0.055, 0.058, 0.058, sh),
        A(-0.04, 0.068, 0.07, 0.068, sh),
        A(-0.18, 0.062, 0.064, 0.062, sh),
        A(-0.27, 0.058, 0.06, 0.058, sh),
        A(-0.295, 0.064, 0.062, 0.082, sh),
        A(-0.315, 0.062, 0.06, 0.076, el),
        A(-0.34, 0.062, 0.064, 0.062, el),
        A(-0.5, 0.054, 0.056, 0.054, el),
        A(-0.53, 0.066, 0.068, 0.066, el),
        A(-0.56, 0.05, 0.052, 0.052, el),
      ],
      RA.arm,
      { capA: true }
    );
    // gauntlet: a plated mitten, thin across the palm, with a thumb
    const hy = 0.86,
      hv = (dy) => (0.01 - dy) / 0.16;
    const Hn = (dy, w, f, b) =>
      R(ring(6, hy + dy, w, f, b, { cx: ax, sq: 3 }), wr, hv(dy));
    loft(
      body,
      [
        Hn(0.01, 0.045, 0.058, 0.05),
        Hn(-0.04, 0.044, 0.08, 0.052),
        Hn(-0.09, 0.04, 0.076, 0.048),
        Hn(-0.125, 0.033, 0.06, 0.04),
        Hn(-0.15, 0.022, 0.038, 0.026),
      ],
      RA.gaunt,
      { capA: true, capB: true }
    );
    fin(
      body,
      [ax - s * 0.015, hy - 0.045, 0.06],
      [-s * 0.25, -0.5, 1],
      0.075,
      0.022,
      0.018,
      [0, -0.01, 0],
      wr,
      RA.gaunt
    );
    // leg: cuisse, a knee cop, greave
    const lx = s * 0.1,
      lv = (y) => (0.96 - y) / 0.79;
    const Lg = (y, w, f, b, bone, o = {}) =>
      R(ring(6, y, w, f, b, { cx: lx, ...o }), bone, lv(y));
    loft(
      body,
      [
        Lg(0.96, 0.095, 0.097, 0.1, th),
        Lg(0.86, 0.106, 0.11, 0.112, th),
        Lg(0.7, 0.098, 0.102, 0.1, th),
        Lg(0.57, 0.084, 0.09, 0.084, th),
        Lg(0.535, 0.08, 0.086, 0.08, th),
        Lg(0.505, 0.084, 0.09, 0.08, kn, { front: 0.026 }),
        Lg(0.47, 0.078, 0.09, 0.078, kn),
        Lg(0.36, 0.078, 0.08, 0.094, kn),
        Lg(0.22, 0.066, 0.07, 0.072, kn),
        Lg(0.17, 0.064, 0.068, 0.068, kn),
      ],
      RA.leg,
      { capA: true }
    );
    // tassets: two plates over the front of the thigh
    box(
      body,
      [lx + s * 0.012, 0.92, 0.128],
      [0.085, 0.065, 0.011],
      [-0.14, 0, s * 0.1],
      RA.tasset,
      th
    );
    box(
      body,
      [lx + s * 0.02, 0.815, 0.135],
      [0.08, 0.06, 0.011],
      [-0.2, 0, s * 0.13],
      RA.tasset,
      th
    );
    // sabaton: a cuff, then a pointed foot of overlapping lames
    const sv = (y) => (0.2 - y) / 0.1;
    loft(
      body,
      [
        R(ring(8, 0.2, 0.076, 0.084, 0.084, { cx: lx, sq: 3 }), an, sv(0.2)),
        R(ring(8, 0.17, 0.074, 0.082, 0.08, { cx: lx, sq: 3 }), an, sv(0.17)),
        R(ring(8, 0.1, 0.076, 0.09, 0.084, { cx: lx, sq: 3 }), an, sv(0.1)),
      ],
      RA.shaft,
      { capA: true }
    );
    const fv = (z) => (z + 0.09) / 0.33;
    loft(
      body,
      [
        R(
          ringXY(8, -0.09, 0.066, 0.11, 0.0, { cx: lx, sq: 3.6 }),
          an,
          fv(-0.09)
        ),
        R(
          ringXY(8, -0.045, 0.076, 0.14, -0.004, { cx: lx, sq: 3.6 }),
          an,
          fv(-0.045)
        ),
        R(
          ringXY(8, 0.04, 0.082, 0.125, -0.005, { cx: lx, sq: 3.6 }),
          an,
          fv(0.04)
        ),
        R(
          ringXY(8, 0.12, 0.08, 0.095, -0.005, { cx: lx, sq: 3.6 }),
          an,
          fv(0.12)
        ),
        R(ringXY(8, 0.19, 0.066, 0.07, 0.0, { cx: lx, sq: 3.6 }), an, fv(0.19)),
        R(ringXY(8, 0.24, 0.036, 0.05, 0.012, { cx: lx }), an, fv(0.24)),
      ],
      RA.foot,
      { capA: true, capB: true, shift: 0 }
    );
  }

  // the helm: a faceted great helm with a proud brow, a pointed visor that comes to a prow down the front, and a
  // rim that flares out at the back over the neck
  const hd = BI.head,
    HT = 0.36,
    HBOT = 0.015,
    hv = (rel) => (HT - rel) / (HT - HBOT);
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
  const Hr = (rel) => {
    const e = helm.find((q) => Math.abs(q[0] - rel) < 1e-6);
    return ring(12, HB + rel, e[1], e[2], e[3], { sq: 2.5, front: e[4] });
  };
  loft(
    head,
    helm.map((e) => R(Hr(e[0]), hd, hv(e[0]))),
    RB.helm,
    { capA: true }
  );
  // a point on the helm's surface at height y, a fraction t of the way from the front point to ring point kn
  const onHelm = (t, y, kn) => {
    const rows = helm.map((e) => e[0]).sort((a, b) => a - b),
      rel = y - HB;
    let i = 0;
    while (i < rows.length - 2 && rows[i + 1] < rel) {
      i += 1;
    }
    const lo = Hr(rows[i]),
      hi = Hr(rows[i + 1]),
      f = (rel - rows[i]) / (rows[i + 1] - rows[i]);
    return lerpV(lerpV(lo[0], lo[kn], t), lerpV(hi[0], hi[kn], t), f);
  };
  const C0 = [0, HB + 0.18, 0];
  const quad = (M, A, B, C, D, reg, u0, u1, v0, v1, inside = C0) => {
    tri(
      M,
      A,
      B,
      C,
      UV(reg, u0, v1),
      UV(reg, u1, v1),
      UV(reg, u1, v0),
      hd,
      hd,
      hd,
      inside
    );
    tri(
      M,
      A,
      C,
      D,
      UV(reg, u0, v1),
      UV(reg, u1, v0),
      UV(reg, u0, v0),
      hd,
      hd,
      hd,
      inside
    );
  };
  // the crest: a red horsehair brush from the brow over the top, raked back, on a gold base; the plume streams
  // from its back end (cloth, see makeHero)
  {
    const N = 10,
      path: Vec3[] = [];
    for (let i = 0; i <= N; i += 1) {
      const a = 0.55 + (i / N) * 2.2;
      path.push([0, C0[1] + Math.sin(a) * 0.185, Math.cos(a) * 0.14]);
    }
    const out = (p) => nrm([0, p[1] - C0[1], p[2] - C0[2]]);
    const at = (p, h, x, back = 0) => {
      const o = out(p);
      return [x, p[1] + o[1] * h, p[2] + o[2] * h - back];
    };
    const crestH = [
      0.03, 0.06, 0.088, 0.108, 0.122, 0.13, 0.132, 0.128, 0.115, 0.095, 0.065,
    ];
    const top = (i) =>
      at(path[i], crestH[i] + (i % 2 ? 0.007 : -0.004), 0, (0.035 * i) / N);
    const P = RB.plume,
      G = RB.crest;
    for (let i = 0; i < N; i += 1) {
      const u0 = i / N,
        u1 = (i + 1) / N,
        a = path[i],
        b = path[i + 1],
        ta = top(i),
        tb = top(i + 1);
      for (const x of [-1, 1]) {
        const w0 = 0.017 * x,
          w1 = 0.008 * x;
        quad(
          head,
          at(a, -0.006, w0),
          at(b, -0.006, w0),
          [w1, tb[1], tb[2]],
          [w1, ta[1], ta[2]],
          P,
          u0,
          u1,
          0.02,
          0.8
        );
        quad(
          head,
          at(a, -0.012, 0.021 * x),
          at(b, -0.012, 0.021 * x),
          at(b, 0.014, 0.021 * x),
          at(a, 0.014, 0.021 * x),
          G,
          u0,
          u1,
          0.1,
          0.9
        );
      }
      quad(
        head,
        [-0.008, ta[1], ta[2]],
        [-0.008, tb[1], tb[2]],
        [0.008, tb[1], tb[2]],
        [0.008, ta[1], ta[2]],
        P,
        u0,
        u1,
        0,
        0.06
      );
      quad(
        head,
        at(a, 0.014, -0.021),
        at(b, 0.014, -0.021),
        at(b, 0.014, 0.021),
        at(a, 0.014, 0.021),
        G,
        u0,
        u1,
        0,
        0.1
      );
    }
    for (const i of [0, N]) {
      const t0 = top(i);
      quad(
        head,
        at(path[i], -0.006, -0.017),
        at(path[i], -0.006, 0.017),
        [0.008, t0[1], t0[2]],
        [-0.008, t0[1], t0[2]],
        P,
        0.4,
        0.6,
        0.02,
        0.8,
        [0, C0[1], i ? 0.1 : -0.1]
      );
    }
  }
  // the eyes: two glowing patches on the visor facets either side of the ridge, inside the slit
  {
    const ya = HB + 0.169,
      yb = HB + 0.187,
      E = RB.eyes;
    for (const side of [1, -1]) {
      const kn = side > 0 ? 11 : 1; // the facet from the ridge to the next point round
      const pt = (t, y) => {
        const p = onHelm(t, y, kn);
        return add(p, mul(nrm([p[0], 0, p[2]]), 0.004));
      };
      const A = pt(0.18, ya),
        B = pt(0.8, ya),
        C = pt(0.8, yb),
        D = pt(0.18, yb),
        uB = side > 0 ? 1 : 0;
      tri(
        glow,
        A,
        B,
        C,
        UV(E, 0.5, 1),
        UV(E, uB, 1),
        UV(E, uB, 0),
        hd,
        hd,
        hd,
        C0
      );
      tri(
        glow,
        A,
        C,
        D,
        UV(E, 0.5, 1),
        UV(E, uB, 0),
        UV(E, 0.5, 0),
        hd,
        hd,
        hd,
        C0
      );
    }
  }
  return { body, head, glow, hilt };
}
// the longsword in his hand, in the right wrist's own frame: the grip through the fist, the blade straight ahead
// of it (when the wrist turns down, in line with the arm), a gold cross-guard and pommel, a point
export const SWORD = { base: [0, -0.075, 0.2], tip: [0, -0.075, 1.24] };
function swordGeometry() {
  const M = makeMesh(),
    y = -0.075;
  box(M, [0, y, 0.0], [0.022, 0.022, 0.09], [0, 0, 0], RA.grip, 0);
  box(M, [0, y, 0.11], [0.15, 0.021, 0.026], [0, 0, 0], RA.gold, 0);
  box(M, [0, y, -0.12], [0.034, 0.034, 0.034], [0, 0, 0], RA.gold, 0);
  box(M, [0, y, 0.6], [0.042, 0.009, 0.46], [0, 0, 0], RA.blade, 0);
  const tip = [0, y, 1.24],
    e = [
      [-0.042, y - 0.009, 1.06],
      [0.042, y - 0.009, 1.06],
      [0.042, y + 0.009, 1.06],
      [-0.042, y + 0.009, 1.06],
    ];
  for (let i = 0; i < 4; i += 1) {
    tri(
      M,
      e[i],
      e[(i + 1) % 4],
      tip,
      UV(RA.blade, 0.1, i % 2),
      UV(RA.blade, 0.9, (i + 1) % 2),
      UV(RA.blade, 0.5, 0.5),
      0,
      0,
      0,
      [0, y, 1.1]
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(M.p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(M.uv, 2));
  g.computeVertexNormals();
  return g;
}

// ---------- hand-painted textures ----------
const Ck = (hex, k = 1) => {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return `rgb(${Math.trunc(Math.min(255, c.r * 255))},${Math.trunc(Math.min(255, c.g * 255))},${Math.trunc(
    Math.min(255, c.b * 255)
  )})`;
};
const bladeCol = (d, e) => {
  if (d > 0.82 || e > 0.9) {
    return "#f4f8ff";
  }
  if (d < 0.14) {
    return Ck("#7a8498", 1);
  }
  return Ck("#c4cee0", 1.05 - d * 0.35);
};
const mixc = (a, b, t) =>
  "#" +
  new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1)).getHexString();
function painter(g, seed = 1) {
  let sd = seed;
  const rnd = () => {
    sd = (sd * 16_807) % 2_147_483_647;
    return (sd - 1) / 2_147_483_646;
  };
  const px = (x, y, col, w = 1, h = 1) => {
    g.fillStyle = col;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const ell = (cx, cy, rx, ry, col) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) {
          px(x, y, col);
        }
      }
    }
  };
  return { px, ell, rnd };
}
const lit = (u) => Math.cos((u - 0.58) * 6.283); // u in 0..1 round the part, lit from the front-left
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
const steelK = (u, v) => {
  const l = lit(u);
  return (
    0.6 +
    0.36 * (l * 0.5 + 0.5) +
    (l > 0.55 && l < 0.86 ? 0.42 * (1 - Math.abs(l - 0.7) / 0.16) : 0) -
    0.14 * v
  );
};

function paintBody() {
  const c = document.createElement("canvas");
  c.width = TS;
  c.height = TS;
  const g = c.getContext("2d", { willReadFrequently: true });
  const { px, ell, rnd } = painter(g, 7);
  const plate = (
    reg,
    y0,
    y1,
    { col = PAL.steel, trimTop = false, trimBot = false, u0 = 0, u1 = 1 } = {}
  ) => {
    const [X, Y, Wd] = reg;
    for (let y = y0; y < y1; y += 1) {
      for (let x = Math.floor(u0 * Wd); x < Math.ceil(u1 * Wd); x += 1) {
        const u = (x + 0.5) / Wd,
          v = (y - y0) / Math.max(1, y1 - y0 - 1);
        px(
          X + x,
          Y + y,
          Ck(col, steelK(u, v) * edgeK(y, y0, y1 - 1, 1.25, 0.6))
        );
      }
    }
    for (let x = Math.floor(u0 * Wd); x < Math.ceil(u1 * Wd); x += 1) {
      const k = 0.75 + 0.4 * (lit((x + 0.5) / Wd) * 0.5 + 0.5);
      if (trimTop) {
        px(X + x, Y + y0, Ck(PAL.gold, k * 1.2));
        px(X + x, Y + y0 + 1, Ck(PAL.gold, k * 0.85));
      }
      if (trimBot) {
        px(X + x, Y + y1 - 2, Ck(PAL.gold, k * 1.1));
        px(X + x, Y + y1 - 1, Ck(PAL.goldD, k));
      }
    }
  };
  const rivets = (reg, y, step = 8) => {
    for (let x = 3; x < reg[2]; x += step) {
      px(reg[0] + x, reg[1] + y, PAL.goldD, 2, 2);
      px(reg[0] + x, reg[1] + y, PAL.goldL);
    }
  };
  const scratches = (reg, y0, y1, n) => {
    for (let i = 0; i < n; i += 1) {
      const x = reg[0] + rnd() * reg[2],
        y = reg[1] + y0 + rnd() * (y1 - y0);
      for (let k = 0; k < 4; k += 1) {
        px(x + k, y + k * 0.35, Ck(PAL.steelL, 0.95));
      }
    }
  };
  const pbTorso = () => {
    // ----- torso: breastplate and backplate, gold-trimmed edges, a sunburst on the chest, fauld lames, belt, mail -----
    const T = RA.torso,
      tx = T[0] + 64;
    plate(T, 0, 7, { trimBot: true });
    plate(T, 7, 63, { trimTop: false });
    for (let y = 7; y < 63; y += 1) {
      px(tx, T[1] + y, Ck(PAL.steelL, 1.05));
      px(tx + 1, T[1] + y, Ck(PAL.steel, 0.55));
    } // the ridge
    for (let x = 0; x < 128; x += 1) {
      const k = 0.75 + 0.4 * (lit((x + 0.5) / 128) * 0.5 + 0.5);
      px(T[0] + x, T[1] + 7, Ck(PAL.gold, k * 1.15));
      px(T[0] + x, T[1] + 8, Ck(PAL.goldD, k));
      px(T[0] + x, T[1] + 61, Ck(PAL.gold, k));
      px(T[0] + x, T[1] + 62, Ck(PAL.goldD, k));
    }
    for (const s of [-1, 1]) {
      for (let y = 9; y < 61; y += 1) {
        px(tx + s * 37, T[1] + y, Ck(PAL.gold, 0.95));
        px(tx + s * 38, T[1] + y, PAL.goldD);
      } // side seams
    }
    return { T, tx };
  };
  const { T, tx } = pbTorso();
  const pbSunburst = () => {
    for (let a = 0; a < 16; a += 1) {
      const an = (a / 16) * 6.283,
        r = a % 2 ? 6 : 10;
      for (let k = 0; k < r; k += 1) {
        px(
          tx + Math.cos(an) * k,
          T[1] + 30 + Math.sin(an) * k * 0.9,
          Ck(PAL.gold, 1.1 - k * 0.03)
        );
      }
    }
    ell(tx, T[1] + 30, 3, 3, PAL.goldL);
    for (let y = 12; y < 60; y += 8) {
      for (const s of [-1, 1]) {
        px(tx + s * 33, T[1] + y, PAL.goldD, 2, 2);
        px(tx + s * 33, T[1] + y, PAL.goldL);
      }
    }
    scratches(T, 10, 58, 18);
    for (let i = 0; i < 3; i += 1) {
      plate(T, 63 + i * 3, 66 + i * 3, { trimBot: i === 2 });
    }
  };
  pbSunburst();
  const pbBelt = () => {
    for (let y = 72; y < 80; y += 1) {
      for (let x = 0; x < 128; x += 1) {
        px(
          T[0] + x,
          T[1] + y,
          Ck(
            PAL.leather,
            (y === 72 || y === 79 ? 0.6 : 1) *
              (0.8 + 0.3 * (lit((x + 0.5) / 128) * 0.5 + 0.5))
          )
        );
      }
    }
    for (let x = 2; x < 128; x += 6) {
      px(T[0] + x, T[1] + 75, PAL.gold, 2, 2);
    }
    px(tx - 6, T[1] + 72, PAL.goldD, 13, 8);
    px(tx - 5, T[1] + 73, PAL.gold, 11, 6);
    px(tx - 3, T[1] + 75, PAL.goldD, 7, 2);
    px(tx - 5, T[1] + 73, PAL.goldL, 11, 1);
  };
  pbBelt();
  const pbMail = () => {
    for (let y = 80; y < 96; y += 1) {
      for (let x = 0; x < 128; x += 1) {
        const ring2 = (x + (y % 2) * 2) % 4 < 2 ? 1.15 : 0.75;
        px(
          T[0] + x,
          T[1] + y,
          Ck(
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
    const Lg = RA.leg;
    for (let y = 0; y < 96; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        px(
          Lg[0] + x,
          Lg[1] + y,
          Ck(PAL.trousers, 0.75 + 0.3 * (lit((x + 0.5) / 64) * 0.5 + 0.5))
        );
      }
    }
    plate(Lg, 0, 50, { u0: 0.22, u1: 0.78, trimBot: true });
    plate(Lg, 50, 60, { trimTop: true });
    ell(Lg[0] + 32, Lg[1] + 55, 3, 3, PAL.gold);
    px(Lg[0] + 31, Lg[1] + 53, PAL.goldL, 2, 2);
    plate(Lg, 60, 96, { trimTop: true, trimBot: true });
    for (const y of [70, 82]) {
      for (let x = 0; x < 64; x += 1) {
        px(Lg[0] + x, Lg[1] + y, Ck(PAL.steel, 0.5));
      }
    }
    scratches(Lg, 4, 90, 10);
  };
  pbLegs();
  const pbArms = () => {
    // ----- arms: rerebrace over a dark gambeson, elbow cop, vambrace with gold bands, the cuff -----
    const Ar = RA.arm;
    for (let y = 0; y < 96; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        px(
          Ar[0] + x,
          Ar[1] + y,
          Ck("#3a3442", 0.75 + 0.3 * (lit((x + 0.5) / 64) * 0.5 + 0.5))
        );
      }
    }
    plate(Ar, 0, 50, { u0: 0.15, u1: 0.85, trimBot: true });
    plate(Ar, 50, 58, {});
    plate(Ar, 60, 90, { trimTop: true, trimBot: true });
    plate(Ar, 90, 96, { trimTop: true });
    for (let i = 0; i < 4; i += 1) {
      px(Ar[0] + 8 + i * 14, Ar[1] + 54, PAL.goldL, 2, 2);
    }
  };
  pbArms();
  const pbGaunt = () => {
    // ----- gauntlets: finger lames -----
    plate(RA.gaunt, 0, 32, {});
    for (let y = 0; y < 6; y += 1) {
      px(
        RA.gaunt[0],
        RA.gaunt[1] + y,
        Ck(PAL.gold, y < 2 ? 1.15 : 0.85),
        64,
        1
      );
    }
    for (let y = 14; y < 32; y += 4) {
      for (let x = 0; x < 64; x += 1) {
        px(RA.gaunt[0] + x, RA.gaunt[1] + y, Ck(PAL.steel, 0.45));
      }
    }
  };
  pbGaunt();
  const pbSabaton = () => {
    // ----- sabatons: overlapping lames, a gold tip, dark soles -----
    plate(RA.shaft, 0, 24, { trimTop: true });
    const F = RA.foot;
    for (let y = 0; y < 40; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const lame = Math.floor(y / 7),
          yy = y % 7;
        px(
          F[0] + x,
          F[1] + y,
          Ck(
            PAL.steel,
            steelK((x + 0.5) / 64, 0) * lameK(yy) * (1 - lame * 0.02)
          )
        );
      }
    }
    for (let y = 0; y < 40; y += 1) {
      px(F[0], F[1] + y, "#1a1a20", 8, 1);
      px(F[0] + 56, F[1] + y, "#1a1a20", 8, 1);
    }
    for (let y = 34; y < 40; y += 1) {
      px(F[0] + 10, F[1] + y, Ck(PAL.gold, y === 34 ? 1.25 : 1), 44, 1);
    }
  };
  pbSabaton();
  const pbPauld = () => {
    // ----- pauldrons and tassets: plates with gold edges and rivets -----
    plate(RA.pauld, 0, 18, { trimBot: true });
    plate(RA.pauld, 18, 32, { trimTop: true, trimBot: true });
    rivets(RA.pauld, 12, 10);
    rivets(RA.pauld, 25, 10);
    plate(RA.tasset, 0, 32, { trimTop: true, trimBot: true });
    for (let y = 0; y < 32; y += 1) {
      px(RA.tasset[0], RA.tasset[1] + y, PAL.gold, 2, 1);
      px(RA.tasset[0] + 62, RA.tasset[1] + y, PAL.goldD, 2, 1);
    }
    rivets(RA.tasset, 5, 12);
  };
  pbPauld();
  const pbScarf = () => {
    // ----- scarf, cloak -----
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        px(
          RA.scarf[0] + x,
          RA.scarf[1] + y,
          Ck(
            PAL.cream,
            (0.82 + 0.22 * (lit((x + 0.5) / 64) * 0.5 + 0.5)) *
              (x % 4 === 0 ? 0.9 : 1)
          )
        );
      }
    }
    for (let x = 0; x < 64; x += 3) {
      px(RA.scarf[0] + x, RA.scarf[1] + 26, PAL.creamD, 2, 6);
      px(RA.scarf[0] + x + 2, RA.scarf[1] + 28, PAL.cream, 1, 4);
    }
  };
  pbScarf();
  const pbCloak = () => {
    const Cl = RA.cloak;
    for (let y = 0; y < 64; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const fold = Math.sin((x / 64) * Math.PI * 6 + y * 0.04);
        px(
          Cl[0] + x,
          Cl[1] + y,
          Ck(PAL.cloak, 0.78 + 0.22 * fold - 0.12 * (y / 64))
        );
      }
    }
    for (let x = 0; x < 64; x += 1) {
      for (let y = 54; y < 60; y += 1) {
        px(Cl[0] + x, Cl[1] + y, Ck(PAL.gold, chainK(x, y)));
      }
    }
    for (let y = 0; y < 60; y += 1) {
      px(Cl[0], Cl[1] + y, PAL.gold, 2, 1);
      px(Cl[0] + 62, Cl[1] + y, PAL.gold, 2, 1);
    }
    for (let x = 0; x < 64; x += 1) {
      const d = 61 + Math.round(1.5 * Math.sin(x * 1.7));
      g.clearRect(Cl[0] + x, Cl[1] + d, 1, 64 - d);
    }
    for (let x = 0; x < 64; x += 1) {
      px(Cl[0] + x, Cl[1], Ck(PAL.cloakD, 0.9), 1, 3);
    }
  };
  pbCloak();
  const pbSmallA = () => {
    // ----- small things -----
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        px(
          RA.scabbard[0] + x,
          RA.scabbard[1] + y,
          Ck("#2a1c14", 0.8 + 0.35 * (lit((x + 0.5) / 64) * 0.5 + 0.5))
        );
      }
    }
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const d = Math.abs(y - 15.5) / 16,
          e = Math.abs(x - 31.5) / 32;
        px(RA.blade[0] + x, RA.blade[1] + y, bladeCol(d, e));
      }
    }
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        px(
          RA.gold[0] + x,
          RA.gold[1] + y,
          Ck(PAL.gold, 0.75 + 0.45 * (lit((x + 0.5) / 32) * 0.5 + 0.5))
        );
      }
    }
  };
  pbSmallA();
  const pbSmallB = () => {
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        px(
          RA.grip[0] + x,
          RA.grip[1] + y,
          Ck(PAL.leather, (x + y) % 6 < 3 ? 1.2 : 0.7)
        );
      }
    }
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        px(
          RA.pouch[0] + x,
          RA.pouch[1] + y,
          Ck(PAL.leather, 0.8 + 0.3 * (lit((x + 0.5) / 32) * 0.5 + 0.5))
        );
      }
    }
  };
  pbSmallB();
  const pbSmallC = () => {
    px(RA.pouch[0], RA.pouch[1] + 10, PAL.leatherL, 32, 2);
    px(RA.pouch[0] + 13, RA.pouch[1] + 12, PAL.gold, 5, 4);
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        px(RA.leather[0] + x, RA.leather[1] + y, Ck(PAL.leather, 0.9));
      }
    }
  };
  pbSmallC();
  ps1Texture(g, TS, TS, { colors: 128, mottle: 0.015, dither: 3, seed: 3 });
  return texFromCanvas(c, false);
}

// page B: the helm, its crest, the plume, and the glowing eyes in six moods
function paintHead() {
  const c = document.createElement("canvas");
  c.width = TS;
  c.height = TS;
  const g = c.getContext("2d", { willReadFrequently: true });
  const { px, rnd } = painter(g, 23);
  const Hm = RB.helm;
  const [, , W, Hh] = Hm;
  const phDome = () => {
    // rows: the dome (0..36), a gold brow band (37..41), the brow (42..62), the eye slit (63..72), the visor (73..115), a gold rim (115..128)
    for (let y = 0; y < Hh; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const u = (x + 0.5) / W,
          v = y / Hh;
        const k = steelK(u, 0) * (0.9 + 0.12 * Math.sin(v * 3.14));
        px(Hm[0] + x, Hm[1] + y, Ck(mixc(PAL.steel, "#4a5668", 1 - v), k));
      }
    }
  };
  phDome();
  const phColumns = () => {
    // the gold bands, the eye slit and the visor's vents, a column at a time
    const bands = (x, k) => {
      for (let y = 37; y < 42; y += 1) {
        px(Hm[0] + x, Hm[1] + y, Ck(PAL.gold, k * edgeK(y, 37, 41, 1.25, 0.7)));
      }
      for (let y = 115; y < 128; y += 1) {
        px(
          Hm[0] + x,
          Hm[1] + y,
          Ck(PAL.gold, k * bandK(y, 115, 125, 1.3, 0.65))
        );
      }
    };
    const slit = (x, front) => {
      // the eye slit, with a lit bevel above and a shadow below
      const top = 63 + Math.round(front * 6),
        bot = 72 - Math.round(front * 4);
      px(Hm[0] + x, Hm[1] + top - 1, Ck(PAL.steelL, 1.1));
      for (let y = top; y < bot; y += 1) {
        px(Hm[0] + x, Hm[1] + y, "#07080c");
      }
      px(Hm[0] + x, Hm[1] + bot, Ck(PAL.steel, 0.4));
    };
    const vents = (x) => {
      for (let y = 84; y < 110; y += 5) {
        if ((x + Math.floor(y / 5)) % 4 === 0) {
          px(Hm[0] + x, Hm[1] + y, "#0c0e14", 1, 2);
          px(Hm[0] + x, Hm[1] + y + 2, Ck(PAL.steelL, 0.8));
        }
      }
    };
    for (let x = 0; x < W; x += 1) {
      const u = (x + 0.5) / W,
        k = 0.75 + 0.42 * (lit(u) * 0.5 + 0.5),
        front = Math.abs(u - 0.5);
      bands(x, k);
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
    for (let y = 42; y < Hh; y += 1) {
      if (y < 62 || y > 73) {
        px(Hm[0] + W / 2 - 1, Hm[1] + y, Ck(PAL.gold, 1.1), 2, 1);
      } // gold down the prow
    }
  };
  phProw();
  const phRivets = () => {
    for (let x = 6; x < W; x += 12) {
      px(Hm[0] + x, Hm[1] + 120, PAL.goldD, 2, 2);
      px(Hm[0] + x, Hm[1] + 120, PAL.goldL);
      px(Hm[0] + x + 6, Hm[1] + 39, PAL.goldD, 2, 2);
    }
  };
  phRivets();
  const phScratch = () => {
    for (let i = 0; i < 24; i += 1) {
      const x = Hm[0] + rnd() * W,
        y = Hm[1] + rnd() * 110;
      for (let k = 0; k < 4; k += 1) {
        px(x + k, y + k * 0.4, Ck(PAL.steelL, 0.95));
      }
    }
  };
  phScratch();
  const phCrest = () => {
    // crest: gold with a darker edge; plume: red horsehair, deep at the root, brighter streaks, frayed tips
    const Cr = RB.crest;
    for (let y = 0; y < Cr[3]; y += 1) {
      for (let x = 0; x < Cr[2]; x += 1) {
        px(
          Cr[0] + x,
          Cr[1] + y,
          Ck(
            PAL.gold,
            (y < 3 ? 1.3 : 0.85 + 0.25 * Math.sin(x * 0.3)) * (y > 28 ? 0.6 : 1)
          )
        );
      }
    }
  };
  phCrest();
  const phPlume = () => {
    const Pl = RB.plume;
    for (let y = 0; y < Pl[3]; y += 1) {
      for (let x = 0; x < Pl[2]; x += 1) {
        const strand = Math.sin(x * 1.9) * 0.5 + Math.sin(x * 0.7 + 1) * 0.5,
          k = 0.7 + 0.35 * strand + 0.15 * (y / Pl[3]);
        px(Pl[0] + x, Pl[1] + y, Ck(PAL.plume, k));
      }
    }
    for (let x = 0; x < Pl[2]; x += 2) {
      const d = 26 + Math.round(rnd() * 5);
      g.clearRect(Pl[0] + x, Pl[1] + d, 2, Pl[3] - d);
    }
  };
  phPlume();
  const phEyes = () => {
    // the eyes: a glow in each half of a cell (left eye, right eye), six moods
    const E = RB.eyes;
    g.clearRect(E[0], E[1], 128, 96);
    const glow = (cx, cy, shape) => {
      for (let dy = -6; dy <= 6; dy += 1) {
        for (let dx = -12; dx <= 12; dx += 1) {
          const d = shape(dx, dy);
          if (d > 1) {
            continue;
          }
          px(cx + dx, cy + dy, glowCol(d));
        }
      }
    };
    const moodShape = {
      neutral: () => (dx, dy) => (dx / 9) ** 2 + (dy / 4.5) ** 2,
      blink: () => (dx, dy) => (dx / 9) ** 2 + (dy / 1.2) ** 2,
      determined: (inner) => (dx, dy) =>
        dy < -2 + inner * dx * 0.35 ? 2 : (dx / 9) ** 2 + (dy / 4.5) ** 2,
      surprised: () => (dx, dy) => (dx / 7) ** 2 + (dy / 6) ** 2,
      joy: () => (dx, dy) => {
        const r = Math.hypot(dx * 0.7, dy);
        return joyMask(dy, r);
      },
      effort: (inner) => (dx, dy) =>
        Math.abs(Math.abs(dy) - (inner * dx + 6) * 0.45) < 1 && Math.abs(dx) < 8
          ? 0.5
          : 2,
    };
    ["neutral", "blink", "determined", "surprised", "joy", "effort"].forEach(
      (m, i) => {
        const X = E[0] + (i % 2) * 64,
          Y = E[1] + Math.floor(i / 2) * 32;
        for (const s of [-1, 1]) {
          const cx = X + 32 + s * 16,
            cy = Y + 16,
            inner = -s; // the inner end points toward the ridge
          glow(cx, cy, moodShape[m](inner));
        }
      }
    );
    return { E };
  };
  const { E } = phEyes();
  const id = g.getImageData(E[0], E[1], 128, 96);
  ps1Texture(g, TS, 160, { colors: 96, mottle: 0.012, dither: 3, seed: 9 });
  ps1Texture(g, 128, 32, {
    colors: 24,
    mottle: 0,
    dither: 3,
    seed: 11,
    x0: 0,
    y0: 160,
  });
  g.putImageData(id, E[0], E[1]);
  return texFromCanvas(c, false);
}

// ---------- the knight as a HeroShape ----------
// Everything the kit's rig machinery needs to assemble this hero: the bone
// tree, the two paint pages, the mesh, the sword's hit geometry, and its
// motion clips (knight-clips.ts). The animation's pose keys (thL/knL/shL/helm...) name bones from BONES.
export const KNIGHT = {
  ts: TS,
  ra: RA,
  rb: RB,
  bones: BONES,
  sword: SWORD,
  buildModel,
  swordGeometry,
  paintBody,
  paintHead,
  clips: KNIGHT_CLIPS,
};
