// The knight: about 1.8 m in dark steel plate with gold trim, a faceted helm with a pointed visor ridge, an eye
// slit his eyes glow through, a gold crest and a red horsehair plume; layered pauldrons, gauntlets, tassets,
// knee cops, pointed sabatons, a cream scarf, a teal cloak with a gold border and a longsword at his hip.
// Built the way PS1 lead characters were: one low-poly mesh of shaped polygons, every vertex tied to one bone
// (no blending), skinned on the CPU, textured from two hand-painted 256x256 pages. The plate is flat shaded so
// every facet catches the light; the scarf is smooth. The plume, scarf and cloak are cloth (verlet), and the
// scabbard swings at his hip. HeroAnim does the moving: walk/run cycles, idles with little actions, jumps,
// landings, skids, banking, the roll, pushing, swimming, diving, climbing out and cheering.
// biome-ignore lint/style/noExcessiveClassesPerFile: pre-existing game code; clean up incrementally
import * as THREE from "three";
import { mat, ps1Texture, texFromCanvas } from "./ps1.ts";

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
export const EXPR = {
  neutral: 0,
  blink: 1,
  determined: 2,
  surprised: 3,
  joy: 4,
  effort: 5,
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
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const pts = [],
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
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const pts = [],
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
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const crs = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// p: positions, uv, b: bone per vertex, s: smoothing group per vertex (0 = flat)
class Mesh {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  b: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  p: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  s: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  uv: any;

  constructor() {
    this.p = [];
    this.uv = [];
    this.b = [];
    this.s = [];
  }
}
function tri(M, A, B, C, ua, ub, uc, ba, bb, bc, inside, sm = 0) {
  const n = crs(sub(B, A), sub(C, A)),
    mid = [
      (A[0] + B[0] + C[0]) / 3,
      (A[1] + B[1] + C[1]) / 3,
      (A[2] + B[2] + C[2]) / 3,
    ];
  if (inside && dot(n, sub(mid, inside)) < 0) {
    // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
    [B, C] = [C, B];
    // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
    [ub, uc] = [uc, ub];
    // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
    [bb, bc] = [bc, bb];
  }
  M.p.push(...A, ...B, ...C);
  M.uv.push(...ua, ...ub, ...uc);
  M.b.push(ba, bb, bc);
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
      inside = insideAt || lerp(cen(R0.pts), cen(R1.pts), 0.5);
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
    add(lerp(p, base, 0.2), add(mul(d, len * 0.5), mul(bend, 0.5)))
  );
  const tip = add(base, add(mul(d, len), bend)),
    inside = lerp(base, tip, 0.3);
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
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
const BONES: any = [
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
  const body = new Mesh(),
    head = new Mesh(),
    glow = new Mesh(),
    hilt = new Mesh();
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
    return lerp(lerp(lo[0], lo[kn], t), lerp(hi[0], hi[kn], t), f);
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
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      path = [];
    for (let i = 0; i <= N; i += 1) {
      const a = 0.55 + (i / N) * 2.2;
      path.push([0, C0[1] + Math.sin(a) * 0.185, Math.cos(a) * 0.14]);
    }
    const out = (p) => nrm([0, p[1] - C0[1], p[2] - C0[2]]);
    const at = (p, h, x, back = 0) => {
      const o = out(p);
      return [x, p[1] + o[1] * h, p[2] + o[2] * h - back];
    };
    // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
    const H = [
      0.03, 0.06, 0.088, 0.108, 0.122, 0.13, 0.132, 0.128, 0.115, 0.095, 0.065,
    ];
    const top = (i) =>
      at(path[i], H[i] + (i % 2 ? 0.007 : -0.004), 0, (0.035 * i) / N);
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
  const M = new Mesh(),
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
  return `rgb(${
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    Math.min(255, c.r * 255) | 0
  },${
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    Math.min(255, c.g * 255) | 0
  },${
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    Math.min(255, c.b * 255) | 0
  })`;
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

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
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
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  ) => {
    const [X, Y, Wd] = reg;
    for (let y = y0; y < y1; y += 1) {
      for (let x = Math.floor(u0 * Wd); x < Math.ceil(u1 * Wd); x += 1) {
        const u = (x + 0.5) / Wd,
          v = (y - y0) / Math.max(1, y1 - y0 - 1);
        px(
          X + x,
          Y + y,
          // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          Ck(col, steelK(u, v) * (y === y0 ? 1.25 : y === y1 - 1 ? 0.6 : 1))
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
  for (let y = 80; y < 96; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const ring2 = (x + (y % 2) * 2) % 4 < 2 ? 1.15 : 0.75;
      px(
        T[0] + x,
        T[1] + y,
        Ck(PAL.mail, ring2 * (0.75 + 0.35 * (lit((x + 0.5) / 128) * 0.5 + 0.5)))
      );
    }
  }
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
  // ----- gauntlets: finger lames -----
  plate(RA.gaunt, 0, 32, {});
  for (let y = 0; y < 6; y += 1) {
    px(RA.gaunt[0], RA.gaunt[1] + y, Ck(PAL.gold, y < 2 ? 1.15 : 0.85), 64, 1);
  }
  for (let y = 14; y < 32; y += 4) {
    for (let x = 0; x < 64; x += 1) {
      px(RA.gaunt[0] + x, RA.gaunt[1] + y, Ck(PAL.steel, 0.45));
    }
  }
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
          steelK((x + 0.5) / 64, 0) *
            // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            (yy === 0 ? 1.25 : yy === 6 ? 0.55 : 1) *
            (1 - lame * 0.02)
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
      px(
        Cl[0] + x,
        Cl[1] + y,
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        Ck(PAL.gold, y === 54 || y === 59 ? 0.7 : (x + y) % 6 < 3 ? 1.1 : 0.9)
      );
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
      px(
        RA.blade[0] + x,
        RA.blade[1] + y,
        d > 0.82 || e > 0.9
          ? "#f4f8ff"
          : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            d < 0.14
            ? Ck("#7a8498", 1)
            : Ck("#c4cee0", 1.05 - d * 0.35)
      );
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
  px(RA.pouch[0], RA.pouch[1] + 10, PAL.leatherL, 32, 2);
  px(RA.pouch[0] + 13, RA.pouch[1] + 12, PAL.gold, 5, 4);
  for (let y = 0; y < 32; y += 1) {
    for (let x = 0; x < 32; x += 1) {
      px(RA.leather[0] + x, RA.leather[1] + y, Ck(PAL.leather, 0.9));
    }
  }
  ps1Texture(g, TS, TS, { colors: 128, mottle: 0.015, dither: 3, seed: 3 });
  return texFromCanvas(c, false);
}

// page B: the helm, its crest, the plume, and the glowing eyes in six moods
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function paintHead() {
  const c = document.createElement("canvas");
  c.width = TS;
  c.height = TS;
  const g = c.getContext("2d", { willReadFrequently: true });
  const { px, rnd } = painter(g, 23);
  const Hm = RB.helm,
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    W = Hm[2],
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    Hh = Hm[3];
  // rows: the dome (0..36), a gold brow band (37..41), the brow (42..62), the eye slit (63..72), the visor (73..115), a gold rim (115..128)
  for (let y = 0; y < Hh; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const u = (x + 0.5) / W,
        v = y / Hh;
      const k = steelK(u, 0) * (0.9 + 0.12 * Math.sin(v * 3.14));
      px(Hm[0] + x, Hm[1] + y, Ck(mixc(PAL.steel, "#4a5668", 1 - v), k));
    }
  }
  for (let x = 0; x < W; x += 1) {
    const u = (x + 0.5) / W,
      k = 0.75 + 0.42 * (lit(u) * 0.5 + 0.5),
      front = Math.abs(u - 0.5);
    for (let y = 37; y < 42; y += 1) {
      px(
        Hm[0] + x,
        Hm[1] + y,
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        Ck(PAL.gold, k * (y === 37 ? 1.25 : y === 41 ? 0.7 : 1))
      );
    }
    for (let y = 115; y < 128; y += 1) {
      px(
        Hm[0] + x,
        Hm[1] + y,
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        Ck(PAL.gold, k * (y === 115 ? 1.3 : y > 125 ? 0.65 : 1))
      );
    }
    if (front < 0.21) {
      // the eye slit, with a lit bevel above and a shadow below
      const top = 63 + Math.round(front * 6),
        bot = 72 - Math.round(front * 4);
      px(Hm[0] + x, Hm[1] + top - 1, Ck(PAL.steelL, 1.1));
      for (let y = top; y < bot; y += 1) {
        px(Hm[0] + x, Hm[1] + y, "#07080c");
      }
      px(Hm[0] + x, Hm[1] + bot, Ck(PAL.steel, 0.4));
    }
    if (front > 0.035 && front < 0.15) {
      for (let y = 84; y < 110; y += 5) {
        if ((x + Math.floor(y / 5)) % 4 === 0) {
          px(Hm[0] + x, Hm[1] + y, "#0c0e14", 1, 2);
          px(Hm[0] + x, Hm[1] + y + 2, Ck(PAL.steelL, 0.8));
        }
      }
    }
  }
  for (let y = 42; y < Hh; y += 1) {
    if (y < 62 || y > 73) {
      px(Hm[0] + W / 2 - 1, Hm[1] + y, Ck(PAL.gold, 1.1), 2, 1);
    } // gold down the prow
  }
  for (let x = 6; x < W; x += 12) {
    px(Hm[0] + x, Hm[1] + 120, PAL.goldD, 2, 2);
    px(Hm[0] + x, Hm[1] + 120, PAL.goldL);
    px(Hm[0] + x + 6, Hm[1] + 39, PAL.goldD, 2, 2);
  }
  for (let i = 0; i < 24; i += 1) {
    const x = Hm[0] + rnd() * W,
      y = Hm[1] + rnd() * 110;
    for (let k = 0; k < 4; k += 1) {
      px(x + k, y + k * 0.4, Ck(PAL.steelL, 0.95));
    }
  }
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
        px(
          cx + dx,
          cy + dy,
          // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          d < 0.3 ? "#fffaf0" : d < 0.6 ? "#ffe0a0" : "#ff9a4a"
        );
      }
    }
  };
  ["neutral", "blink", "determined", "surprised", "joy", "effort"].forEach(
    (m, i) => {
      const X = E[0] + (i % 2) * 64,
        Y = E[1] + Math.floor(i / 2) * 32;
      for (const s of [-1, 1]) {
        const cx = X + 32 + s * 16,
          cy = Y + 16,
          inner = -s; // the inner end points toward the ridge
        if (m === "neutral") {
          glow(cx, cy, (dx, dy) => (dx / 9) ** 2 + (dy / 4.5) ** 2);
        }
        if (m === "blink") {
          glow(cx, cy, (dx, dy) => (dx / 9) ** 2 + (dy / 1.2) ** 2);
        }
        if (m === "determined") {
          glow(cx, cy, (dx, dy) =>
            dy < -2 + inner * dx * 0.35 ? 2 : (dx / 9) ** 2 + (dy / 4.5) ** 2
          );
        }
        if (m === "surprised") {
          glow(cx, cy, (dx, dy) => (dx / 7) ** 2 + (dy / 6) ** 2);
        }
        if (m === "joy") {
          glow(cx, cy, (dx, dy) => {
            const r = Math.hypot(dx * 0.7, dy);
            // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            return dy > 0.5 ? 2 : Math.abs(r - 4) < 1.4 ? 0.5 : 2;
          });
        }
        if (m === "effort") {
          glow(cx, cy, (dx, dy) =>
            Math.abs(Math.abs(dy) - (inner * dx + 6) * 0.45) < 1 &&
            Math.abs(dx) < 8
              ? 0.5
              : 2
          );
        }
      }
    }
  );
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

// ---------- CPU skinning (each vertex follows its one bone), with smoothing groups ----------
class Skinned {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  bi: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  bones: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  groups: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  local: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  mats: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  mesh: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  n: any;

  constructor(M, bones, material) {
    this.bones = bones;
    this.n = M.p.length / 3;
    this.local = new Float32Array(M.p.length);
    this.bi = new Uint8Array(M.b);
    const inv = bones.map((b) => b.matrixWorld.clone().invert()),
      v = new THREE.Vector3();
    for (let i = 0; i < this.n; i += 1) {
      v.fromArray(M.p, i * 3).applyMatrix4(inv[M.b[i]]);
      v.toArray(this.local, i * 3);
    }
    const groups = new Map();
    for (let i = 0; i < this.n; i += 1) {
      if (!M.s[i]) {
        continue;
      }
      const key =
        M.s[i] +
        ":" +
        Math.round(M.p[i * 3] * 2000) +
        "," +
        Math.round(M.p[i * 3 + 1] * 2000) +
        "," +
        Math.round(M.p[i * 3 + 2] * 2000);
      (groups.get(key) || groups.set(key, []).get(key)).push(i);
    }
    this.groups = [...groups.values()].filter((gr) => gr.length > 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(M.p), 3)
    );
    g.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(new Float32Array(M.p.length), 3)
    );
    g.setAttribute("uv", new THREE.Float32BufferAttribute(M.uv, 2));
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mats = bones.map(() => new THREE.Matrix4());
  }
  update(rootInv) {
    for (let i = 0; i < this.bones.length; i += 1) {
      this.mats[i].multiplyMatrices(rootInv, this.bones[i].matrixWorld);
    }
    const P = this.mesh.geometry.attributes.position.array,
      L = this.local;
    for (let i = 0; i < this.n; i += 1) {
      const e = this.mats[this.bi[i]].elements,
        x = L[i * 3],
        y = L[i * 3 + 1],
        z = L[i * 3 + 2];
      P[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      P[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      P[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    const N = this.mesh.geometry.attributes.normal.array;
    for (const gr of this.groups) {
      let x = 0,
        y = 0,
        z = 0;
      for (const i of gr) {
        x += N[i * 3];
        y += N[i * 3 + 1];
        z += N[i * 3 + 2];
      }
      const l = Math.hypot(x, y, z) || 1;
      x /= l;
      y /= l;
      z /= l;
      for (const i of gr) {
        N[i * 3] = x;
        N[i * 3 + 1] = y;
        N[i * 3 + 2] = z;
      }
    }
  }
}

// cloth helpers: a ribbon (a rope drawn as a strip) and a grid (the cloak)
function makeRibbon(
  scene,
  material,
  { bone, anchor, n, seg, w, reg, grav = 1, wind = 0.5, dir = null, stiff = 0 }
) {
  const pts = Array.from({ length: n }, () => new THREE.Vector3()),
    prev = pts.map((p) => p.clone());
  const geo = new THREE.BufferGeometry();
  const P = new Float32Array((n - 1) * 6 * 3),
    N = new Float32Array(P.length),
    UVs = new Float32Array((n - 1) * 6 * 2);
  for (let i = 0; i < n - 1; i += 1) {
    const v0 = 1 - (reg[1] + (i / (n - 1)) * reg[3]) / TS,
      v1 = 1 - (reg[1] + ((i + 1) / (n - 1)) * reg[3] - 0.5) / TS,
      u0 = (reg[0] + 2) / TS,
      u1 = (reg[0] + reg[2] - 2) / TS;
    UVs.set([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], i * 12);
  }
  geo.setAttribute("position", new THREE.BufferAttribute(P, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(UVs, 2));
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    bone,
    anchor: new THREE.Vector3(...anchor),
    pts,
    prev,
    seg,
    w,
    geo,
    mesh,
    init: false,
    grav,
    wind,
    dir: dir && new THREE.Vector3(...dir).normalize(),
    stiff,
  };
}
function makeCloth(scene, material, { cols, rows, width, seg, reg }) {
  const n = cols * rows,
    pts = Array.from({ length: n }, () => new THREE.Vector3()),
    prev = pts.map((p) => p.clone());
  const quads = (cols - 1) * (rows - 1),
    P = new Float32Array(quads * 6 * 3),
    N = new Float32Array(P.length),
    UVs = new Float32Array(quads * 6 * 2);
  let q = 0;
  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < cols - 1; c += 1) {
      const uv = (cc, rr) => UV(reg, cc / (cols - 1), rr / (rows - 1));
      UVs.set(
        [
          ...uv(c, r),
          ...uv(c + 1, r),
          ...uv(c + 1, r + 1),
          ...uv(c, r),
          ...uv(c + 1, r + 1),
          ...uv(c, r + 1),
        ],
        q * 12
      );
      q += 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(P, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(UVs, 2));
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { cols, rows, width, seg, pts, prev, geo, mesh, init: false };
}

// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
let SHARED = null;
export function makeHero(scene, { sunK = { value: 1 }, amb = 0.34 } = {}) {
  if (!SHARED) {
    SHARED = { body: paintBody(), headTex: paintHead(), model: buildModel() };
  }
  const M = mat({ map: SHARED.body, amb, sunK }),
    HM = mat({ map: SHARED.headTex, amb, sunK });
  const GM = mat({
    map: SHARED.headTex,
    mode: "unlit",
    decal: true,
    alphaTest: 0.5,
  }); // the glowing eyes
  const root = new THREE.Group();
  scene.add(root);
  const body = new THREE.Group();
  root.add(body); // bob, bank, squash
  const spin = new THREE.Group();
  spin.position.y = 0.94;
  body.add(spin); // rolls and the swimming pitch turn round the hips
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const bones = [];
  for (const [name, parent, p] of BONES) {
    const o = new THREE.Group();
    o.name = name;
    if (parent < 0) {
      o.position.set(p[0], 0, p[2]);
      spin.add(o);
    } else {
      o.position.set(...p);
      bones[parent].add(o);
    }
    bones.push(o);
  }
  root.updateMatrixWorld(true);
  const parts = [
    new Skinned(SHARED.model.body, bones, M),
    new Skinned(SHARED.model.head, bones, HM),
    new Skinned(SHARED.model.glow, bones, GM),
    new Skinned(SHARED.model.hilt, bones, M),
  ];
  for (const p of parts) {
    root.add(p.mesh);
  }
  const B = Object.fromEntries(BONES.map((b, i) => [b[0], bones[i]]));
  const scarfMat = mat({ map: SHARED.body, amb, sunK, side: THREE.DoubleSide }),
    plumeMat = mat({
      map: SHARED.headTex,
      amb,
      sunK,
      side: THREE.DoubleSide,
      alphaTest: 0.5,
    });
  const tails = [
    makeRibbon(scene, scarfMat, {
      bone: "torso",
      anchor: [0.075, 0.44, 0.12],
      n: 4,
      seg: 0.072,
      w: 0.08,
      reg: RA.scarf,
    }),
    makeRibbon(scene, scarfMat, {
      bone: "torso",
      anchor: [0.1, 0.43, 0.105],
      n: 3,
      seg: 0.07,
      w: 0.068,
      reg: RA.scarf,
    }),
    // the plume: three hanks of horsehair off the back of the crest
    ...[-1, 0, 1].map((x, i) =>
      makeRibbon(scene, plumeMat, {
        bone: "hair",
        anchor: [x * 0.008, 0, 0],
        dir: [x * 0.35, 0.3, -1],
        stiff: 0.14,
        n: 7,
        seg: 0.068 - Math.abs(x) * 0.008,
        w: 0.075,
        reg: [RB.plume[0] + i * 40, RB.plume[1], 40, RB.plume[3]],
        grav: 0.9,
        wind: 0.35,
      })
    ),
  ];
  const cloakMat = mat({
    map: SHARED.body,
    amb,
    sunK,
    side: THREE.DoubleSide,
    alphaTest: 0.5,
  });
  const cloak = makeCloth(scene, cloakMat, {
    cols: 7,
    rows: 9,
    width: 0.44,
    seg: 0.1,
    reg: RA.cloak,
  });
  // biome-ignore lint/suspicious/noAssignInExpressions: pre-existing game code; clean up incrementally
  const sword = new THREE.Mesh((SHARED.sword ??= swordGeometry()), M);
  sword.visible = false;
  B.wrR.add(sword);
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  const h: any = {
    root,
    body,
    spin,
    ...B,
    parts,
    tails,
    cloak,
    sword,
    hilt: parts[3],
    headMat: GM,
    mats: [M, HM, cloakMat, scarfMat, plumeMat],
    rootInv: new THREE.Matrix4(),
  };
  h.anim = new HeroAnim(h);
  tintHero(h, 1.03, 1.0, 0.97);
  return h;
}
// after posing: skin the meshes
export function skinHero(h) {
  h.root.updateMatrixWorld(true);
  h.rootInv.copy(h.root.matrixWorld).invert();
  for (const p of h.parts) {
    p.update(h.rootInv);
  }
}
// tint (warmer and dimmer indoors); the glowing eyes are left alone
export function tintHero(h, r, g, b) {
  for (const m of h.mats) {
    m.uniforms.uColor.value.set(r, g, b);
  }
}

// ---------- animation ----------
function cyc(keys, ph) {
  // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
  ph = ((ph % 1) + 1) % 1;
  const n = keys.length;
  let i = n - 1;
  for (let k = 0; k < n; k += 1) {
    if (keys[k][0] <= ph) {
      i = k;
    }
  }
  const k0 = keys[(i - 1 + n) % n],
    k1 = keys[i],
    k2 = keys[(i + 1) % n],
    k3 = keys[(i + 2) % n];
  // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
  const t1 = k1[0],
    t2 = k2[0] <= t1 ? k2[0] + 1 : k2[0],
    u = (ph < t1 ? ph + 1 : ph) - t1,
    d = t2 - t1,
    s = d > 0 ? u / d : 0;
  const s2 = s * s,
    s3 = s2 * s;
  return (
    0.5 *
    (2 * k1[1] +
      (-k0[1] + k2[1]) * s +
      (2 * k0[1] - 5 * k1[1] + 4 * k2[1] - k3[1]) * s2 +
      (-k0[1] + 3 * k1[1] - 3 * k2[1] + k3[1]) * s3)
  );
}
const RUN = {
  hip: [
    [0, -0.62],
    [0.15, -0.25],
    [0.35, 0.35],
    [0.5, 0.62],
    [0.62, 0.1],
    [0.8, -0.95],
    [0.92, -0.85],
  ],
  knee: [
    [0, 0.25],
    [0.1, 0.55],
    [0.3, 0.35],
    [0.5, 0.5],
    [0.62, 1.75],
    [0.75, 2.0],
    [0.88, 0.9],
  ],
  ank: [
    [0, -0.25],
    [0.1, 0.1],
    [0.4, 0.45],
    [0.5, 0.65],
    [0.65, 0.35],
    [0.85, -0.15],
  ],
  sh: [
    [0, 0.7],
    [0.25, 0.1],
    [0.5, -0.9],
    [0.75, -0.1],
  ],
  el: [
    [0, -1.1],
    [0.25, -1.4],
    [0.5, -1.7],
    [0.75, -1.4],
  ],
  bob: [
    [0, -0.025],
    [0.12, -0.065],
    [0.3, 0.035],
    [0.42, 0.05],
  ],
};
const WALK = {
  hip: [
    [0, -0.42],
    [0.25, 0.02],
    [0.5, 0.38],
    [0.75, -0.06],
  ],
  knee: [
    [0, 0.08],
    [0.12, 0.3],
    [0.35, 0.1],
    [0.55, 0.28],
    [0.7, 1.05],
    [0.85, 0.5],
  ],
  ank: [
    [0, -0.22],
    [0.15, 0.05],
    [0.5, 0.35],
    [0.7, 0.1],
    [0.9, -0.15],
  ],
  bob: [
    [0, -0.006],
    [0.12, -0.026],
    [0.3, 0.012],
    [0.42, 0.02],
  ],
};
const CH = [
  "hips.x",
  "hips.y",
  "hips.z",
  "torso.x",
  "torso.y",
  "torso.z",
  "head.x",
  "head.y",
  "head.z",
  "body.y",
  "body.x",
  "body.rz",
  "body.ry",
  "spin.x",
  "sq",
  "cap.x",
  "cap.z",
  "shL.x",
  "shL.z",
  "shL.y",
  "elL.x",
  "wrL.x",
  "shR.x",
  "shR.z",
  "shR.y",
  "elR.x",
  "wrR.x",
  "thL.x",
  "thL.z",
  "knL.x",
  "ankL.x",
  "thR.x",
  "thR.z",
  "knR.x",
  "ankR.x",
];
const zero = () => Object.fromEntries(CH.map((k) => [k, k === "sq" ? 1 : 0]));
const mix = (a, b, w) => {
  if (w <= 0) {
    return a;
  }
  // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
  w = Math.min(1, w);
  for (const k of CH) {
    a[k] += (b[k] - a[k]) * w;
  }
  return a;
};
const ease = (x) => x * x * (3 - 2 * x);

// ---------- the sword's moves ----------
// Each attack is a few key poses over its length (f from 0 to 1), eased between, laid straight over the joints
// so the swing is crisp. With the wrist turned down (wrR.x near pi/2) the blade runs on along the arm, so a
// sweep of the arm out at the side (shR.z) round the body (shR.y) cuts a wide flat arc. win: when it can hit;
// reach, arc (half-angle) and power are used by player.js.
const K = (f, pose) => [f, pose];
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
export const ATTACKS: any[] = [
  {
    name: "forehand",
    dur: 0.44,
    win: [0.28, 0.58],
    reach: 2.4,
    arc: 1.45,
    power: 1.0,
    keys: [
      K(0, {
        "shR.z": 1.15,
        "shR.y": 0.6,
        "shR.x": -0.35,
        "elR.x": -1.0,
        "wrR.x": 0.7,
        "torso.y": -0.6,
        "torso.x": 0.08,
        "hips.y": -0.2,
        "shL.x": -0.4,
        "shL.z": 0.45,
        "elL.x": -0.9,
        "thL.x": -0.25,
        "knL.x": 0.35,
        "thR.x": 0.2,
        "knR.x": 0.25,
        "body.y": -0.04,
        "head.y": 0.3,
      }),
      K(0.3, {
        "shR.z": 1.45,
        "shR.y": -0.5,
        "shR.x": -0.12,
        "elR.x": -0.35,
        "wrR.x": 1.3,
        "torso.y": -0.15,
      }),
      K(0.55, {
        "shR.z": 1.42,
        "shR.y": -2.35,
        "shR.x": -0.02,
        "elR.x": -0.18,
        "wrR.x": 1.45,
        "torso.y": 0.65,
        "hips.y": 0.25,
        "thL.x": -0.6,
        "knL.x": 0.65,
        "thR.x": 0.45,
        "knR.x": 0.4,
        "body.y": -0.13,
        "shL.x": 0.5,
        "shL.z": 0.6,
        "head.y": -0.25,
      }),
      K(1, {
        "shR.z": 0.95,
        "shR.y": -2.0,
        "shR.x": -0.35,
        "elR.x": -0.85,
        "wrR.x": 0.7,
        "torso.y": 0.35,
        "body.y": -0.05,
      }),
    ],
  },
  {
    name: "backhand",
    dur: 0.44,
    win: [0.28, 0.58],
    reach: 2.4,
    arc: 1.45,
    power: 1.0,
    keys: [
      K(0, {
        "shR.z": 1.2,
        "shR.y": -2.3,
        "shR.x": -0.3,
        "elR.x": -1.0,
        "wrR.x": 0.8,
        "torso.y": 0.7,
        "hips.y": 0.25,
        "shL.x": 0.3,
        "shL.z": 0.55,
        "elL.x": -0.8,
        "thL.x": 0.2,
        "knL.x": 0.3,
        "thR.x": -0.2,
        "knR.x": 0.3,
        "body.y": -0.05,
        "head.y": -0.2,
      }),
      K(0.3, {
        "shR.z": 1.45,
        "shR.y": -1.7,
        "shR.x": -0.1,
        "elR.x": -0.3,
        "wrR.x": 1.35,
        "torso.y": 0.35,
      }),
      K(0.55, {
        "shR.z": 1.4,
        "shR.y": 0.75,
        "shR.x": -0.05,
        "elR.x": -0.15,
        "wrR.x": 1.45,
        "torso.y": -0.75,
        "hips.y": -0.3,
        "thR.x": -0.6,
        "knR.x": 0.65,
        "thL.x": 0.45,
        "knL.x": 0.4,
        "body.y": -0.13,
        "shL.x": -0.5,
        "shL.z": 0.7,
        "head.y": 0.3,
      }),
      K(1, {
        "shR.z": 0.95,
        "shR.y": 0.4,
        "shR.x": -0.4,
        "elR.x": -0.8,
        "wrR.x": 0.7,
        "torso.y": -0.35,
        "body.y": -0.05,
      }),
    ],
  },
  {
    name: "overhead",
    dur: 0.62,
    win: [0.48, 0.66],
    reach: 2.8,
    arc: 0.95,
    power: 1.9,
    keys: [
      K(0, {
        "shR.x": -0.6,
        "shR.z": 0.35,
        "shR.y": -0.2,
        "elR.x": -1.1,
        "wrR.x": 0.6,
        "torso.x": 0.05,
        "torso.y": -0.2,
        "shL.x": -0.5,
        "shL.z": 0.3,
        "elL.x": -1.0,
        "body.y": -0.02,
        sq: 1,
        "thL.x": 0,
        "knL.x": 0.2,
        "thR.x": 0,
        "knR.x": 0.2,
        "head.x": 0,
      }),
      K(0.38, {
        "shR.x": -3.0,
        "shR.z": 0.2,
        "shR.y": -0.35,
        "elR.x": -0.55,
        "wrR.x": 1.1,
        "shL.x": -2.7,
        "shL.z": 0.25,
        "elL.x": -0.7,
        "torso.x": -0.3,
        "torso.y": -0.1,
        "body.y": 0.06,
        sq: 1.04,
        "head.x": -0.2,
      }),
      K(0.56, {
        "shR.x": -0.5,
        "shR.z": 0.25,
        "shR.y": -0.3,
        "elR.x": -0.05,
        "wrR.x": 1.5,
        "shL.x": -0.6,
        "shL.z": 0.2,
        "elL.x": -0.3,
        "torso.x": 0.6,
        "torso.y": 0.0,
        "body.y": -0.24,
        sq: 0.93,
        "head.x": 0.2,
        "thL.x": -0.75,
        "knL.x": 0.95,
        "thR.x": 0.55,
        "knR.x": 0.55,
      }),
      K(1, {
        "shR.x": -0.45,
        "elR.x": -0.7,
        "wrR.x": 0.8,
        "shL.x": -0.2,
        "elL.x": -0.6,
        "torso.x": 0.25,
        "body.y": -0.08,
        sq: 1,
        "head.x": 0,
      }),
    ],
  },
  {
    name: "spin",
    dur: 0.5,
    win: [0.12, 0.85],
    reach: 2.5,
    arc: Math.PI,
    power: 1.2,
    keys: [
      K(0, {
        "shR.z": 1.2,
        "shR.y": 0.4,
        "shR.x": -0.3,
        "elR.x": -0.8,
        "wrR.x": 0.9,
        "body.ry": 0,
        "shL.z": 1.0,
        "shL.x": 0.2,
        "elL.x": -0.4,
        "thL.x": -0.9,
        "knL.x": 1.4,
        "thR.x": -0.5,
        "knR.x": 1.1,
        "torso.x": 0.15,
      }),
      K(0.15, {
        "shR.z": 1.5,
        "shR.y": -1.0,
        "shR.x": -0.05,
        "elR.x": -0.15,
        "wrR.x": 1.45,
        "body.ry": -0.4,
      }),
      K(0.85, { "body.ry": -5.9 }),
      K(1, {
        "body.ry": -6.283,
        "shR.z": 1.1,
        "shR.y": -1.2,
        "elR.x": -0.5,
        "wrR.x": 1.0,
      }),
    ],
  },
];
// fill every key with every channel the attack uses (carried forward, then back), so poses blend cleanly
for (const A of ATTACKS) {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  const all: any = new Set(A.keys.flatMap(([, p]) => Object.keys(p)));
  for (let i = 1; i < A.keys.length; i += 1) {
    A.keys[i][1] = { ...A.keys[i - 1][1], ...A.keys[i][1] };
  }
  for (let i = A.keys.length - 2; i >= 0; i -= 1) {
    for (const c of all) {
      if (A.keys[i][1][c] === null) {
        A.keys[i][1][c] = A.keys[i + 1][1][c];
      }
    }
  }
  A.chans = [...all];
}
function attackPose(A, f) {
  let i = 0;
  while (i < A.keys.length - 2 && A.keys[i + 1][0] <= f) {
    i += 1;
  }
  const [f0, p0] = A.keys[i],
    [f1, p1] = A.keys[i + 1],
    u = ease(clamp((f - f0) / Math.max(1e-4, f1 - f0), 0, 1)),
    o = {};
  for (const c of A.chans) {
    o[c] = p0[c] + (p1[c] - p0[c]) * u;
  }
  return o;
}
// struck: thrown back, head snapped, arms flung out; down: on one knee, slumped over
const HURT = {
  "torso.x": -0.38,
  "head.x": -0.45,
  "shL.z": 0.75,
  "shR.z": 0.75,
  "shL.x": -0.45,
  "shR.x": -0.45,
  "elL.x": -0.5,
  "elR.x": -0.5,
  "body.y": -0.05,
  "hips.x": -0.12,
  "thL.x": -0.3,
  "knL.x": 0.35,
  "thR.x": 0.15,
  "knR.x": 0.2,
};
const DOWN = {
  "body.y": -0.5,
  "thL.x": -1.45,
  "knL.x": 1.5,
  "ankL.x": 0,
  "thR.x": 0.12,
  "knR.x": 1.75,
  "ankR.x": 0.6,
  "torso.x": 0.5,
  "head.x": 0.55,
  "shR.x": -0.55,
  "elR.x": -0.5,
  "shL.x": 0.15,
  "shL.z": 0.12,
  "elL.x": -0.2,
  "hips.x": 0.15,
};
// holding the drawn sword: the blade up and forward, ready
const GUARD = {
  "shR.x": -0.35,
  "shR.z": 0.25,
  "shR.y": -0.2,
  "elR.x": -1.05,
  "wrR.x": 0.35,
};

export class HeroAnim {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  actT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  action: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  airT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  blinkT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  capA: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  capV: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  celebrate: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  cur: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  first: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  forceExpr: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  h: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  headVel: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  idleT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  leadLeg: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  look: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  nextAct: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  phase: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  prevHead: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  swA: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  swV: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  t: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  takeoff: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  trail: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  wasGrounded: any;

  constructor(h) {
    this.h = h;
    this.phase = 0;
    this.cur = zero();
    this.t = 0;
    this.idleT = 0;
    this.action = null;
    this.actT = 0;
    this.nextAct = 5 + Math.random() * 3;
    this.look = { y: 0, x: 0, ty: 0, tx: 0, next: 1 };
    this.blinkT = 2;
    this.forceExpr = null;
    this.celebrate = 0;
    this.wasGrounded = true;
    this.airT = 0;
    this.takeoff = 0;
    this.leadLeg = 1;
    this.capA = new THREE.Vector2();
    this.capV = new THREE.Vector2();
    this.swA = new THREE.Vector2();
    this.swV = new THREE.Vector2();
    this.prevHead = new THREE.Vector3();
    this.headVel = new THREE.Vector3();
    this.first = true;
  }
  cheer() {
    this.celebrate = 1.1;
  }
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  update(dt, st) {
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    const t = st.t,
      sp = st.speed;
    // ----- walk and run cycles, matched to speed so the feet don't slide -----
    const runW = Math.min(1, Math.max(0, (sp - 2.4) / 2.2)),
      move = Math.min(1, sp / 1.2);
    const stride = 2.35 * runW + 1.2 * (1 - runW);
    if (!st.swim) {
      this.phase += dt * (sp / stride);
    }
    const ph = this.phase;
    const L = (s, tbl, key) => cyc(tbl[key], ph + (s > 0 ? 0 : 0.5));
    const loco = zero();
    for (const [s, Lr] of [
      [1, "L"],
      [-1, "R"],
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    ] as any) {
      loco[`th${Lr}.x`] =
        (L(s, WALK, "hip") * (1 - runW) + L(s, RUN, "hip") * runW) * move;
      loco[`kn${Lr}.x`] =
        (L(s, WALK, "knee") * (1 - runW) + L(s, RUN, "knee") * runW) * move +
        0.04;
      loco[`ank${Lr}.x`] =
        (L(s, WALK, "ank") * (1 - runW) + L(s, RUN, "ank") * runW) * move;
      const wSh = 0.34 * Math.cos(6.283 * (ph + (s > 0 ? 0 : 0.5)));
      loco[`sh${Lr}.x`] = (wSh * (1 - runW) + L(s, RUN, "sh") * runW) * move;
      loco[`el${Lr}.x`] =
        (-0.25 - 0.12 * Math.max(0, -wSh)) * (1 - runW) +
        L(s, RUN, "el") * runW;
      loco[`sh${Lr}.z`] = 0.1 + 0.04 * runW;
      loco[`th${Lr}.z`] = 0.02;
    }
    const c1 = Math.cos(6.283 * ph);
    loco["body.y"] =
      (cyc(WALK.bob, ph * 2) * (1 - runW) + cyc(RUN.bob, ph * 2) * runW) * move;
    loco["hips.y"] = -(0.1 + 0.08 * runW) * c1 * move;
    loco["torso.y"] = (0.12 + 0.12 * runW) * c1 * move;
    loco["hips.z"] = 0.05 * Math.sin(6.283 * ph) * move;
    loco["torso.x"] =
      (0.05 + 0.17 * runW + 0.04 * runW * Math.cos(12.566 * ph)) * move +
      (st.accel || 0);
    loco["head.x"] = -0.1 * runW * move - (st.accel || 0) * 0.6;
    loco["head.y"] = -loco["torso.y"] * 0.7;
    // ----- idle: breathing, weight shifts, glances, and now and then a little action -----
    const idle = zero(),
      br = Math.sin(t * 1.9),
      shift = Math.sin(t * 0.5);
    idle["torso.x"] = -0.02 * br;
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    idle["shL.z"] = idle["shR.z"] = 0.12 + 0.02 * br;
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    idle["elL.x"] = idle["elR.x"] = -0.22;
    idle["hips.z"] = 0.045 * shift;
    idle["body.x"] = 0.02 * shift;
    idle["torso.z"] = -0.035 * shift;
    idle["knL.x"] = 0.06 + Math.max(0, -shift) * 0.16;
    idle["knR.x"] = 0.06 + Math.max(0, shift) * 0.16;
    idle["thL.x"] = -Math.max(0, -shift) * 0.08;
    idle["thR.x"] = -Math.max(0, shift) * 0.08;
    idle["body.y"] = -0.01 - 0.014 * Math.abs(shift);
    idle["shL.x"] = 0.82;
    idle["shL.y"] = -0.21;
    idle["shL.z"] = 0.57;
    idle["elL.x"] = -1.85;
    idle["wrL.x"] = -0.64; // left hand on the sword hilt, elbow out
    if (sp < 0.2 && st.grounded && !st.swim && !st.talking && !st.push) {
      this.idleT += dt;
    } else {
      this.idleT = 0;
      if (this.action) {
        this.action = null;
        this.forceExpr = null;
      }
    }
    this.look.next -= dt;
    if (this.look.next < 0) {
      this.look.next = 1.4 + Math.random() * 2.6;
      this.look.ty = (Math.random() - 0.5) * 1.1;
      this.look.tx = (Math.random() - 0.6) * 0.22;
    }
    this.look.y += (this.look.ty - this.look.y) * Math.min(1, dt * 8);
    this.look.x += (this.look.tx - this.look.x) * Math.min(1, dt * 8);
    idle["head.y"] = this.look.y;
    idle["head.x"] = this.look.x;
    if (this.idleT > this.nextAct && !this.action) {
      this.action = ["stretch", "shade", "tap", "gauntlet", "shrug"][
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        (Math.random() * 5) | 0
      ];
      this.actT = 0;
    }
    if (this.action) {
      const dur = {
        stretch: 2.4,
        shade: 2.6,
        tap: 2.2,
        gauntlet: 2.0,
        shrug: 1.6,
      }[this.action];
      this.actT += dt;
      const w = ease(
          Math.max(0, Math.min(1, this.actT / 0.35, (dur - this.actT) / 0.35))
        ),
        a = { ...idle };
      if (this.action === "stretch") {
        // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
        a["shL.x"] = a["shR.x"] = -2.9;
        // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
        a["shL.z"] = a["shR.z"] = 0.35;
        // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
        a["elL.x"] = a["elR.x"] = -0.4;
        a["torso.x"] = -0.2;
        a["head.x"] = -0.3;
        // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
        a["ankL.x"] = a["ankR.x"] = 0.2;
        this.forceExpr = EXPR.blink;
      }
      if (this.action === "shade") {
        a["shR.x"] = -2.3;
        a["shR.z"] = 0.5;
        a["elR.x"] = -1.9;
        a["head.y"] = Math.sin(this.actT * 1.6) * 0.6;
        a["head.x"] = -0.1;
        a["torso.y"] = a["head.y"] * 0.3;
      }
      if (this.action === "tap") {
        a["shR.z"] = 0.7;
        a["elR.x"] = -1.7;
        a["shR.x"] = 0.2;
        a["ankR.x"] = Math.max(0, Math.sin(this.actT * 12)) * 0.4;
        a["knR.x"] = 0.22;
        a["thR.x"] = -0.14;
        this.forceExpr = EXPR.determined;
      }
      if (this.action === "gauntlet") {
        const k = Math.sin(this.actT * 7) * 0.15;
        a["shR.x"] = -1.0;
        a["shR.z"] = -0.15;
        a["elR.x"] = -1.75 + k;
        a["shL.x"] = -0.95;
        a["shL.z"] = 0.1;
        a["elL.x"] = -1.3;
        a["head.x"] = 0.35;
        a["head.y"] = 0.15;
      }
      if (this.action === "shrug") {
        const k = Math.sin(Math.min(1, this.actT / 0.9) * Math.PI);
        // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
        a["shL.z"] = a["shR.z"] = 0.45 * k + 0.12;
        // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
        a["elL.x"] = a["elR.x"] = -1.2 * k - 0.2;
        // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
        a["shL.x"] = a["shR.x"] = -0.4 * k;
        a["head.z"] = 0.18 * k;
        a["body.y"] = 0.015 * k;
      }
      mix(idle, a, w);
      if (this.actT >= dur) {
        this.action = null;
        this.idleT = 0;
        this.nextAct = 4 + Math.random() * 5;
        this.forceExpr = null;
      }
    }
    // ----- ground, air, roll, swim, climb -----
    if (!st.grounded && this.wasGrounded && st.vy > 1) {
      this.takeoff = 1;
      this.leadLeg = Math.cos(6.283 * ph) > 0 ? 1 : -1;
    }
    if (st.grounded) {
      this.airT = 0;
    } else {
      this.airT += dt;
    }
    this.wasGrounded = st.grounded;
    this.takeoff = Math.max(0, this.takeoff - dt * 5);
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    // biome-ignore lint/suspicious/noImplicitAnyLet: pre-existing game code; clean up incrementally
    let base;
    if (st.swim) {
      base = this.swimPose(st, t);
    } else if (st.mantle !== null && st.mantle >= 0) {
      base = this.mantlePose(st.mantle);
    } else if (st.dash >= 0) {
      base = zero();
      const k = Math.sin(Math.min(1, st.dash) * Math.PI);
      for (const s of ["L", "R"]) {
        base[`th${s}.x`] = -2.0 * k;
        base[`kn${s}.x`] = 2.4 * k;
        base[`sh${s}.x`] = -1.3 * k;
        base[`el${s}.x`] = -1.6 * k;
        base[`sh${s}.z`] = 0.3;
      }
      base["torso.x"] = 0.7 * k;
      base["head.x"] = 0.5 * k;
      base["spin.x"] = st.dash * Math.PI * 2;
      base["body.y"] = 0.2 * k;
    } else if (st.grounded) {
      base = mix(idle, loco, Math.min(1, sp / 0.6));
      if (st.push) {
        const pp = zero(),
          c2 = Math.sin(t * 7);
        for (const [s, Lr] of [
          [1, "L"],
          [-1, "R"],
          // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
        ] as any) {
          pp[`sh${Lr}.x`] = -1.45;
          pp[`sh${Lr}.z`] = 0.18;
          pp[`el${Lr}.x`] = -0.55;
          pp[`th${Lr}.x`] = (s * c2 > 0 ? -0.55 : 0.45) * 0.7;
          pp[`kn${Lr}.x`] = s * c2 > 0 ? 0.9 : 0.25;
          pp[`ank${Lr}.x`] = s * c2 > 0 ? 0 : 0.5;
        }
        pp["torso.x"] = 0.5;
        pp["hips.x"] = 0.15;
        pp["head.x"] = -0.35;
        pp["body.y"] = -0.06;
        mix(base, pp, 0.9);
      }
      if (st.skid > 0) {
        const sk = zero();
        sk["torso.x"] = -0.35;
        sk["thL.x"] = -0.9;
        sk["knL.x"] = 0.3;
        sk["ankL.x"] = -0.4;
        sk["thR.x"] = 0.25;
        sk["knR.x"] = 1.2;
        sk["shL.x"] = 0.9;
        sk["shR.x"] = 0.7;
        // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
        sk["shL.z"] = sk["shR.z"] = 0.9;
        // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
        sk["elL.x"] = sk["elR.x"] = -0.5;
        sk["body.y"] = -0.15;
        sk["head.x"] = 0.2;
        mix(base, sk, Math.min(1, st.skid * 4));
      }
      if (st.land > 0) {
        const k = st.land,
          ld = { ...base };
        ld["body.y"] -= 0.2 * k;
        ld["torso.x"] += 0.35 * k;
        ld.sq = 1 - 0.1 * k;
        ld["head.x"] += 0.15 * k;
        for (const s of ["L", "R"]) {
          ld[`th${s}.x`] -= 0.8 * k;
          ld[`kn${s}.x`] += 1.5 * k;
          ld[`ank${s}.x`] -= 0.6 * k;
          ld[`sh${s}.z`] += 0.7 * k;
          ld[`sh${s}.x`] -= 0.4 * k;
        }
        base = ld;
      }
    } else {
      base = this.airPose(st, t);
    }
    // ----- overlays: a celebration, banking into turns, looking at things -----
    if (this.celebrate > 0) {
      this.celebrate -= dt;
      const c = { ...base },
        pump = Math.abs(Math.sin(this.celebrate * 9));
      c["shR.x"] = -2.7 - 0.25 * pump;
      c["shR.z"] = 0.25;
      c["elR.x"] = -0.6 - 0.6 * pump;
      c["shL.x"] = 0.3;
      c["shL.z"] = 0.35;
      c["elL.x"] = -1.6;
      c["torso.x"] -= 0.12;
      c["head.x"] = -0.25;
      c["torso.y"] = 0.2;
      mix(base, c, Math.min(1, this.celebrate * 4));
    }
    if (st.hurt > 0) {
      mix(base, { ...base, ...HURT }, Math.min(1, st.hurt / 0.16));
    }
    if (st.down > 0) {
      mix(base, { ...base, ...DOWN }, Math.min(1, (2.8 - st.down) / 0.3));
    }
    base["body.rz"] = st.bank || 0;
    if (st.lookYaw !== null && !st.swim) {
      base["head.y"] =
        base["head.y"] * 0.3 + clamp(st.lookYaw, -1.1, 1.1) * 0.7;
      base["head.x"] += st.lookPitch || 0;
    }
    // ----- ease every joint toward the target (rolls go straight through) -----
    // the drawn sword held ready
    if (st.drawn && !st.swim) {
      for (const [c, v] of Object.entries(GUARD)) {
        base[c] += (v - base[c]) * 0.85;
      }
    }
    const fast = st.swim
        ? 10
        : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          st.dash >= 0
          ? 40
          : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            st.grounded && sp > 0.5
            ? 26
            : 14,
      k = 1 - Math.exp(-fast * dt);
    for (const c of CH) {
      if (c === "spin.x" && (st.dash >= 0 || this.cur["spin.x"] > 3)) {
        this.cur[c] = base[c];
        continue;
      }
      this.cur[c] += (base[c] - this.cur[c]) * k;
    }
    if (st.dash < 0 && this.cur["spin.x"] > 3) {
      this.cur["spin.x"] = 0;
    }
    // an attack, laid straight over the joints (its keys are already smooth); after a spin, face front again
    if (st.attack) {
      const A = ATTACKS[st.attack.step],
        pose = attackPose(A, st.attack.f);
      for (const c of A.chans) {
        this.cur[c] += (pose[c] - this.cur[c]) * st.attack.w;
      }
    } else if (Math.abs(this.cur["body.ry"]) > 3) {
      this.cur["body.ry"] = 0;
    }
    this.trail =
      !!st.attack &&
      st.attack.f > ATTACKS[st.attack.step].win[0] - 0.12 &&
      st.attack.f < ATTACKS[st.attack.step].win[1] + 0.1;
    this.h.sword.visible = !!st.drawn;
    this.h.hilt.mesh.visible = !st.drawn;
    this.apply(dt);
    this.face(dt, st);
  }
  airPose(st, t) {
    const a = zero(),
      lead = this.leadLeg > 0 ? "L" : "R",
      trail = this.leadLeg > 0 ? "R" : "L";
    const rise = clamp(st.vy / 6, 0, 1),
      fall = clamp(-st.vy / 8, 0, 1);
    a[`th${lead}.x`] = -1.3 * rise - 0.45 * fall;
    a[`kn${lead}.x`] = 1.8 * rise + 0.7 * fall;
    a[`th${trail}.x`] = 0.4 * rise - 0.15 * fall;
    a[`kn${trail}.x`] = 0.9 * rise + 0.4 * fall;
    a[`ank${trail}.x`] = 0.4 * rise;
    a[`sh${trail}.x`] = -2.3 * rise - 0.3;
    a[`sh${lead}.x`] = 0.6 * rise - 0.3;
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    a["shL.z"] = a["shR.z"] = 0.3 + 1.0 * (1 - rise);
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    a["elL.x"] = a["elR.x"] = -0.5 - 0.4 * rise;
    a["torso.x"] = -0.1 * rise + 0.08 * fall;
    a["head.x"] = -0.18 * rise + 0.12 * fall;
    a.sq = 1 + 0.05 * this.takeoff;
    if (this.airT > 0.9 && st.vy < -4) {
      const w = t * 12;
      a["shL.x"] = -1.6 + Math.sin(w) * 1.3;
      a["shR.x"] = -1.6 + Math.sin(w + Math.PI) * 1.3;
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      a["shL.z"] = a["shR.z"] = 1.0;
      a["thL.x"] = -0.6 + Math.sin(w * 0.8) * 0.4;
      a["thR.x"] = -0.6 - Math.sin(w * 0.8) * 0.4;
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      a["knL.x"] = a["knR.x"] = 0.9;
    }
    return a;
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  swimPose(st, t) {
    const a = zero(),
      moving = Math.min(1, st.speed / 1.2),
      w = st.strokePhase ?? t * 6;
    if (st.dive) {
      const s = (Math.sin(w) + 1) / 2;
      a["spin.x"] = 1.35 + (st.divePitch || 0);
      a["head.x"] = -0.9;
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      a["shL.x"] = a["shR.x"] = -2.8 + s * 1.9;
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      a["shL.z"] = a["shR.z"] = 0.2 + s * 1.2;
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      a["elL.x"] = a["elR.x"] = -0.3 - s * 0.9;
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      a["thL.x"] = a["thR.x"] = -0.2 - (1 - s) * 0.9;
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      a["knL.x"] = a["knR.x"] = 0.3 + (1 - s) * 1.6;
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      a["thL.z"] = a["thR.z"] = 0.35 * (1 - s);
      return a;
    }
    const tread = zero(),
      paddle = zero();
    tread["spin.x"] = 0.12;
    tread["head.x"] = -0.15;
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    tread["shL.z"] = tread["shR.z"] = 0.95 + 0.25 * Math.sin(w);
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    tread["shL.x"] = tread["shR.x"] = -0.4 + 0.2 * Math.cos(w);
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    tread["elL.x"] = tread["elR.x"] = -0.6;
    tread["thL.x"] = -0.6 + 0.45 * Math.sin(w);
    tread["thR.x"] = -0.6 - 0.45 * Math.sin(w);
    tread["knL.x"] = 1.0 + 0.5 * Math.cos(w);
    tread["knR.x"] = 1.0 - 0.5 * Math.cos(w);
    paddle["spin.x"] = 1.05;
    paddle["head.x"] = -0.95;
    paddle["torso.y"] = 0.15 * Math.sin(w * 0.5);
    for (const [Lr, o] of [
      ["L", 0],
      ["R", Math.PI],
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    ] as any) {
      paddle[`sh${Lr}.x`] = -2.0 + 0.8 * Math.sin(w + o);
      paddle[`el${Lr}.x`] = -1.0 + 0.6 * Math.cos(w + o);
      paddle[`sh${Lr}.z`] = 0.25;
      paddle[`th${Lr}.x`] = 0.15 + 0.35 * Math.sin(w * 1.6 + o);
      paddle[`kn${Lr}.x`] = 0.35 + 0.3 * Math.cos(w * 1.6 + o);
    }
    return mix(tread, paddle, moving);
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  mantlePose(k) {
    const a = zero(),
      up = Math.min(1, k * 1.6),
      over = Math.max(0, (k - 0.5) * 2);
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    a["shL.x"] = a["shR.x"] = -2.7 + 2.2 * up;
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    a["shL.z"] = a["shR.z"] = 0.35;
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    a["elL.x"] = a["elR.x"] = -1.2 * up;
    a["thL.x"] = -1.6 * over - 0.4;
    a["knL.x"] = 1.9 * over + 0.4;
    a["thR.x"] = 0.3 - 0.8 * over;
    a["knR.x"] = 0.6 + 0.6 * over;
    a["torso.x"] = 0.45 * up;
    a["head.x"] = -0.3 + 0.3 * over;
    return a;
  }
  apply(dt) {
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    const h = this.h,
      c = this.cur;
    h.hips.rotation.set(c["hips.x"], c["hips.y"], c["hips.z"]);
    h.torso.rotation.set(c["torso.x"], c["torso.y"], c["torso.z"]);
    h.head.rotation.set(c["head.x"], c["head.y"], c["head.z"]);
    h.body.position.set(c["body.x"], c["body.y"], 0);
    h.body.rotation.set(0, c["body.ry"], c["body.rz"]);
    h.body.scale.set(1 + (1 - c.sq) * 0.5, c.sq, 1 + (1 - c.sq) * 0.5);
    h.spin.rotation.x = c["spin.x"];
    for (const [s, Lr] of [
      [1, "L"],
      [-1, "R"],
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    ] as any) {
      h[`sh${Lr}`].rotation.set(
        c[`sh${Lr}.x`],
        s * c[`sh${Lr}.y`],
        s * c[`sh${Lr}.z`]
      );
      h[`el${Lr}`].rotation.x = c[`el${Lr}.x`];
      h[`wr${Lr}`].rotation.x = c[`wr${Lr}.x`];
      h[`th${Lr}`].rotation.set(c[`th${Lr}.x`], 0, s * c[`th${Lr}.z`]);
      h[`kn${Lr}`].rotation.x = c[`kn${Lr}.x`];
      h[`ank${Lr}`].rotation.x = c[`ank${Lr}.x`];
    }
    // the plume's root and the scabbard ride on springs (they lag the body, then settle)
    h.root.updateMatrixWorld(true);
    const hp = h.head.getWorldPosition(new THREE.Vector3());
    if (this.first) {
      this.prevHead.copy(hp);
      this.first = false;
    }
    const v = hp.clone().sub(this.prevHead).divideScalar(Math.max(dt, 1e-3));
    this.prevHead.copy(hp);
    const acc = v.clone().sub(this.headVel).divideScalar(Math.max(dt, 1e-3));
    this.headVel.copy(v);
    acc.applyQuaternion(
      h.head.getWorldQuaternion(new THREE.Quaternion()).invert()
    );
    const ax = clamp(acc.x, -40, 40),
      az = clamp(acc.z, -40, 40);
    this.capV.x += (-160 * this.capA.x - 12 * this.capV.x - az * 0.8) * dt;
    this.capA.x += this.capV.x * dt;
    this.capV.y += (-160 * this.capA.y - 12 * this.capV.y + ax * 0.8) * dt;
    this.capA.y += this.capV.y * dt;
    h.hair.rotation.set(
      clamp(this.capA.x, -0.3, 0.3),
      0,
      clamp(this.capA.y, -0.3, 0.3)
    );
    this.swV.x += (-70 * this.swA.x - 5 * this.swV.x - az * 0.9) * dt;
    this.swA.x += this.swV.x * dt;
    this.swV.y += (-70 * this.swA.y - 5 * this.swV.y + ax * 0.9) * dt;
    this.swA.y += this.swV.y * dt;
    h.pack.rotation.set(
      clamp(this.swA.x, -0.5, 0.5) - c["hips.x"],
      0,
      clamp(this.swA.y, -0.5, 0.5) * 0.6 + Math.abs(c["thL.x"]) * 0.22
    ); // swings out of the leg's way
  }
  face(dt, st) {
    let e = EXPR.neutral;
    if (st.down > 0) {
      e = EXPR.blink;
    } else if (st.hurt > 0) {
      e = EXPR.surprised;
    } else if (st.swim && st.dive) {
      e = EXPR.determined;
    } else if (
      st.push ||
      st.attack ||
      st.dash >= 0 ||
      (st.mantle !== null && st.mantle >= 0)
    ) {
      e = EXPR.effort;
    } else if (
      (!(st.grounded || st.swim) && this.airT > 0.9 && st.vy < -4) ||
      st.surprise > 0
    ) {
      e = EXPR.surprised;
    } else if (st.speed > 4.5 && st.grounded) {
      e = EXPR.determined;
    }
    if (this.celebrate > 0) {
      e = EXPR.joy;
    }
    if (this.forceExpr !== null) {
      e = this.forceExpr;
    }
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.blinkT = 2.5 + Math.random() * 4;
    }
    if (this.blinkT < 0.12 && (e === EXPR.neutral || e === EXPR.determined)) {
      e = EXPR.blink;
    }
    this.h.headMat.uniforms.uUvOff.value.set(
      ((e % 2) * 64) / TS,
      (-Math.floor(e / 2) * 32) / TS
    );
  }
}

// ---------- cloth: the scarf tails, the plume and the cloak ----------
const _a = new THREE.Vector3(),
  _g = new THREE.Vector3(),
  _side = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _n = new THREE.Vector3();
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
export function updateScarf(h, dt, t, groundY, inWater = false) {
  h.root.updateMatrixWorld(true);
  const bodies = [
    [h.torso.localToWorld(new THREE.Vector3(0, 0.2, -0.01)), 0.2],
    [h.hips.localToWorld(new THREE.Vector3(0, -0.03, 0)), 0.19],
    [h.head.localToWorld(new THREE.Vector3(0, 0.17, 0)), 0.175],
    [h.thL.localToWorld(new THREE.Vector3(0, -0.2, 0)), 0.11],
    [h.thR.localToWorld(new THREE.Vector3(0, -0.2, 0)), 0.11],
    [h.knL.localToWorld(new THREE.Vector3(0, -0.12, 0)), 0.085],
    [h.knR.localToWorld(new THREE.Vector3(0, -0.12, 0)), 0.085],
  ];
  const windV = new THREE.Vector3(
    Math.sin(t * 1.7) * 0.6 + 0.8,
    0,
    Math.cos(t * 1.1) * 0.5 - 0.4
  );
  const keep = inWater ? 0.85 : 0.97;
  // the scarf tails also lie over the breastplate, which sits proud of the torso sphere
  const front = [
    ...bodies,
    [h.torso.localToWorld(new THREE.Vector3(0, 0.22, 0.04)), 0.17],
  ];
  const collide = (p, list = bodies) => {
    for (const [cc, rr] of list) {
      _d.subVectors(p, cc);
      const L = _d.length();
      if (L < rr) {
        p.addScaledVector(_d, (rr - L) / (L || 1));
      }
    }
    if (p.y < groundY + 0.02) {
      p.y = groundY + 0.02;
    }
  };
  for (const tl of h.tails) {
    const bone = h[tl.bone],
      anchor = bone.localToWorld(_a.copy(tl.anchor));
    if (!tl.init) {
      tl.pts.forEach((p, i) => {
        p.copy(anchor).add(
          new THREE.Vector3(
            0,
            -i * tl.seg,
            (tl.bone === "hair" ? -0.03 : 0.02) * i
          )
        );
        tl.prev[i].copy(p);
      });
      tl.init = true;
    }
    for (let i = 1; i < tl.pts.length; i += 1) {
      const p = tl.pts[i],
        q = tl.prev[i];
      _d.subVectors(p, q).multiplyScalar(keep);
      q.copy(p);
      p.add(_d).addScaledVector(
        _g
          .set(0, (inWater ? -1.5 : -9.8) * tl.grav, 0)
          .addScaledVector(windV, inWater ? 0 : tl.wind),
        dt * dt
      );
    }
    tl.pts[0].copy(anchor);
    tl.prev[0].copy(anchor);
    const dirW = tl.dir && _n.copy(tl.dir).transformDirection(bone.matrixWorld);
    for (let it = 0; it < 4; it += 1) {
      // stiff hanks (the plume) keep their curve: each point is pulled toward where the segment before it points
      if (tl.stiff) {
        for (let i = 1; i < tl.pts.length; i += 1) {
          const a = tl.pts[i - 1],
            want =
              i === 1
                ? _g.copy(dirW)
                : _g.subVectors(a, tl.pts[i - 2]).normalize();
          _d.copy(a).addScaledVector(want, tl.seg).sub(tl.pts[i]);
          tl.pts[i].addScaledVector(
            _d,
            tl.stiff * (1 - (0.5 * i) / tl.pts.length)
          );
        }
      }
      for (let i = 1; i < tl.pts.length; i += 1) {
        const a = tl.pts[i - 1],
          b = tl.pts[i];
        _d.subVectors(b, a);
        const L = _d.length() || 1e-6,
          k = (L - tl.seg) / L;
        if (i === 1) {
          b.addScaledVector(_d, -k);
        } else {
          a.addScaledVector(_d, k * 0.5);
          b.addScaledVector(_d, -k * 0.5);
        }
      }
      for (let i = 1; i < tl.pts.length; i += 1) {
        collide(tl.pts[i], front);
      }
    }
    const P = tl.geo.attributes.position.array,
      N = tl.geo.attributes.normal.array;
    const fwd = h.torso.getWorldDirection(new THREE.Vector3());
    for (let i = 0; i < tl.pts.length - 1; i += 1) {
      const a = tl.pts[i],
        b = tl.pts[i + 1];
      _d.subVectors(b, a).normalize();
      _side.crossVectors(_d, fwd);
      if (_side.lengthSq() < 1e-6) {
        _side.set(1, 0, 0);
      }
      _side.normalize().multiplyScalar(tl.w * 0.5 * (1 - i * 0.05));
      _n.crossVectors(_side, _d).normalize();
      const w1 = (1 - (i + 1) * 0.05) / (1 - i * 0.05);
      P.set(
        [
          a.x - _side.x,
          a.y - _side.y,
          a.z - _side.z,
          a.x + _side.x,
          a.y + _side.y,
          a.z + _side.z,
          b.x + _side.x * w1,
          b.y + _side.y * w1,
          b.z + _side.z * w1,
          a.x - _side.x,
          a.y - _side.y,
          a.z - _side.z,
          b.x + _side.x * w1,
          b.y + _side.y * w1,
          b.z + _side.z * w1,
          b.x - _side.x * w1,
          b.y - _side.y * w1,
          b.z - _side.z * w1,
        ],
        i * 18
      );
      for (let k = 0; k < 6; k += 1) {
        N.set([_n.x, _n.y, _n.z], i * 18 + k * 3);
      }
    }
    tl.geo.attributes.position.needsUpdate = true;
    tl.geo.attributes.normal.needsUpdate = true;
  }
  // the cloak: pinned across the back of the shoulders, under the pauldrons, falling to the backs of the knees
  const cl = h.cloak,
    { cols, rows, seg } = cl,
    I = (r, c) => r * cols + c;
  const pin = (c) => {
    const u = (2 * c) / (cols - 1) - 1,
      x = (u * cl.width) / 2,
      z = -0.135 - 0.04 * (1 - u * u);
    return h.torso.localToWorld(_a.set(x, 0.37, z)).clone();
  };
  if (!cl.init) {
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const p = pin(c).add(new THREE.Vector3(0, -r * seg, -0.015 * r));
        cl.pts[I(r, c)].copy(p);
        cl.prev[I(r, c)].copy(p);
      }
    }
    cl.init = true;
  }
  for (let r = 1; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const p = cl.pts[I(r, c)],
        q = cl.prev[I(r, c)];
      _d.subVectors(p, q).multiplyScalar(keep);
      q.copy(p);
      p.add(_d).addScaledVector(
        _g
          .set(0, inWater ? -1.5 : -9.8, 0)
          .addScaledVector(windV, inWater ? 0 : 0.3),
        dt * dt
      );
    }
  }
  const hseg = cl.width / (cols - 1),
    diag = Math.hypot(hseg, seg);
  const link = (a, b, L, wa = 0.5) => {
    _d.subVectors(b, a);
    const d = _d.length() || 1e-6,
      k = (d - L) / d;
    a.addScaledVector(_d, k * wa);
    b.addScaledVector(_d, -k * (1 - wa));
  };
  for (let it = 0; it < 6; it += 1) {
    for (let c = 0; c < cols; c += 1) {
      const p = pin(c);
      cl.pts[I(0, c)].copy(p);
      cl.prev[I(0, c)].copy(p);
    }
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const w0 = r === 0 ? 0 : 0.5;
        if (r + 1 < rows) {
          link(cl.pts[I(r, c)], cl.pts[I(r + 1, c)], seg, w0);
        }
        if (c + 1 < cols && r > 0) {
          link(cl.pts[I(r, c)], cl.pts[I(r, c + 1)], hseg, 0.5);
        }
        if (r + 1 < rows && c + 1 < cols) {
          link(cl.pts[I(r, c)], cl.pts[I(r + 1, c + 1)], diag, w0);
          link(cl.pts[I(r, c + 1)], cl.pts[I(r + 1, c)], diag, w0);
        }
      }
    }
    for (let r = 1; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        collide(cl.pts[I(r, c)]);
      }
    }
  }
  const P = cl.geo.attributes.position.array,
    N = cl.geo.attributes.normal.array,
    vn = cl.pts.map(() => new THREE.Vector3());
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const l = cl.pts[I(r, Math.max(0, c - 1))],
        rr = cl.pts[I(r, Math.min(cols - 1, c + 1))],
        u = cl.pts[I(Math.max(0, r - 1), c)],
        d = cl.pts[I(Math.min(rows - 1, r + 1), c)];
      vn[I(r, c)]
        .crossVectors(_a.subVectors(rr, l), _g.subVectors(d, u))
        .normalize()
        .negate();
    }
  }
  let q = 0;
  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < cols - 1; c += 1) {
      for (const [rr, cc] of [
        [r, c],
        [r, c + 1],
        [r + 1, c + 1],
        [r, c],
        [r + 1, c + 1],
        [r + 1, c],
      ]) {
        const p = cl.pts[I(rr, cc)],
          n = vn[I(rr, cc)];
        P[q * 3] = p.x;
        P[q * 3 + 1] = p.y;
        P[q * 3 + 2] = p.z;
        N[q * 3] = n.x;
        N[q * 3 + 1] = n.y;
        N[q * 3 + 2] = n.z;
        q += 1;
      }
    }
  }
  cl.geo.attributes.position.needsUpdate = true;
  cl.geo.attributes.normal.needsUpdate = true;
}
