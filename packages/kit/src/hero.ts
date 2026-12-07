// The hero RIG machinery: assembles a HeroShape (bones, mesh, painted
// pages) into a scene object with one-bone CPU skinning, drives it with
// HeroAnim (the walk/run/idle/jump/roll/swim state machine over the
// skeleton's pose keys), and swings its cloth (scarf/plume/cloak are
// verlet ribbons/grids — the shape names them, the physics is here).
// CONTENT lives in the game: apps/dark-fantasy/src/knight.ts is the knight, this is
// the generic machinery any such definition rides. The expression slots
// below are the atlas contract a head painter must honour (2 columns x
// 3 rows of 64x32 on the head page).
// landings, skids, banking, the roll, pushing, swimming, diving, climbing out and cheering.
import * as THREE from "three";
import { mat } from "@df/engine/ps1.ts";
import { ATTACKS, CH, DOWN, GUARD, HURT, RUN, WALK } from "./hero-poses.ts";
import type { PoseMap } from "./hero-poses.ts";
import { clamp } from "@df/engine/v3.ts";
import { damp } from "@df/engine/motion.ts";
export { ATTACKS } from "./hero-poses.ts";

export type Vec3 = [number, number, number];
export type BoneDef = [string, number, Vec3];
export type SideLR = "L" | "R";
const SIDES: [number, SideLR][] = [
  [1, "L"],
  [-1, "R"],
];

interface Skinned {
  bi: Uint8Array;
  bones: THREE.Object3D[];
  groups: number[][];
  local: Float32Array;
  mats: THREE.Matrix4[];
  mesh: THREE.Mesh;
  n: number;
  update: (rootInv: THREE.Matrix4) => void;
}
interface RibbonCloth {
  bone: string;
  anchor: THREE.Vector3;
  pts: THREE.Vector3[];
  prev: THREE.Vector3[];
  seg: number;
  w: number;
  geo: THREE.BufferGeometry;
  mesh: THREE.Mesh;
  init: boolean;
  grav: number;
  wind: number;
  dir: THREE.Vector3 | null | false;
  stiff: number;
}
interface GridCloth {
  cols: number;
  rows: number;
  width: number;
  seg: number;
  pts: THREE.Vector3[];
  prev: THREE.Vector3[];
  geo: THREE.BufferGeometry;
  mesh: THREE.Mesh;
  init: boolean;
}
interface Hero {
  shape: HeroShape;
  root: THREE.Group;
  body: THREE.Group;
  spin: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  hair: THREE.Group;
  pack: THREE.Group;
  shL: THREE.Group;
  elL: THREE.Group;
  wrL: THREE.Group;
  shR: THREE.Group;
  elR: THREE.Group;
  wrR: THREE.Group;
  thL: THREE.Group;
  knL: THREE.Group;
  ankL: THREE.Group;
  thR: THREE.Group;
  knR: THREE.Group;
  ankR: THREE.Group;
  parts: Skinned[];
  tails: RibbonCloth[];
  cloak: GridCloth;
  sword: THREE.Mesh;
  hilt: Skinned;
  headMat: ReturnType<typeof mat>;
  mats: ReturnType<typeof mat>[];
  rootInv: THREE.Matrix4;
  anim?: HeroAnim;
}
interface AnimState {
  t: number;
  speed: number;
  accel?: number;
  grounded: boolean;
  swim: boolean;
  talking?: boolean;
  push?: boolean;
  bank?: number;
  vy: number;
  dash: number;
  mantle: number | null;
  skid: number;
  land: number;
  hurt: number;
  down: number;
  lookYaw: number | null;
  lookPitch?: number;
  drawn?: boolean;
  attack?: { step: number; f: number; w: number } | null;
  dive?: boolean;
  divePitch?: number;
  strokePhase?: number;
  surprise?: number;
}
type HeroIdleAction = "stretch" | "shade" | "tap" | "gauntlet" | "shrug" | null;

export const EXPR = {
  neutral: 0,
  blink: 1,
  determined: 2,
  surprised: 3,
  joy: 4,
  effort: 5,
};

/** the blend-rate switch by state (swim/dash/run/walk) — pure rig law */
const animFast = (st, sp) => {
  if (st.swim) {
    return 10;
  }
  if (st.dash >= 0) {
    return 40;
  }
  if (st.grounded && sp > 0.5) {
    return 26;
  }
  return 14;
};

// ---------- CPU skinning (each vertex follows its one bone), with smoothing groups ----------
function makeSkinned(M, bones, material): Skinned {
  const n = M.p.length / 3;
  const local = new Float32Array(M.p.length);
  const bi = new Uint8Array(M.b);
  const inv = bones.map((b) => b.matrixWorld.clone().invert()),
    v = new THREE.Vector3();
  for (let i = 0; i < n; i += 1) {
    v.fromArray(M.p, i * 3).applyMatrix4(inv[M.b[i]]);
    v.toArray(local, i * 3);
  }
  const groupMap = new Map<string, number[]>();
  for (let i = 0; i < n; i += 1) {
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
    (groupMap.get(key) || groupMap.set(key, []).get(key)).push(i);
  }
  const groups = [...groupMap.values()].filter((gr) => gr.length > 1);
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
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  const mats = bones.map(() => new THREE.Matrix4());
  return {
    bi,
    bones,
    groups,
    local,
    mats,
    mesh,
    n,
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
    },
  };
}

// cloth helpers: a ribbon (a rope drawn as a strip) and a grid (the cloak)
function makeRibbon(
  scene,
  material,
  {
    bone,
    anchor,
    n,
    seg,
    w,
    reg,
    ts,
    grav = 1,
    wind = 0.5,
    dir = null,
    stiff = 0,
  }
) {
  const pts = Array.from({ length: n }, () => new THREE.Vector3()),
    prev = pts.map((p) => p.clone());
  const geo = new THREE.BufferGeometry();
  const P = new Float32Array((n - 1) * 6 * 3),
    N = new Float32Array(P.length),
    UVs = new Float32Array((n - 1) * 6 * 2);
  for (let i = 0; i < n - 1; i += 1) {
    const v0 = 1 - (reg[1] + (i / (n - 1)) * reg[3]) / ts,
      v1 = 1 - (reg[1] + ((i + 1) / (n - 1)) * reg[3] - 0.5) / ts,
      u0 = (reg[0] + 2) / ts,
      u1 = (reg[0] + reg[2] - 2) / ts;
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
function makeCloth(scene, material, { cols, rows, width, seg, reg, ts }) {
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
      const uv = (cc, rr) => [
        (reg[0] + (cc / (cols - 1)) * reg[2]) / ts,
        1 - (reg[1] + (rr / (rows - 1)) * reg[3]) / ts,
      ];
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

/** A hero's whole CONTENT, injected: the rig machinery assembles any shape
 * satisfying this contract (the knight's definition lives in the game at
 * apps/dark-fantasy/src/knight.ts). Bone names are the pose-key contract the animation
 * rides: hips/torso/head/spin plus L/R limbs (th/kn/ank/sh/el/hand), and
 * scarf/plume/cloak anchors for the cloth. */
export interface HeroShape {
  ts: number;
  ra: Record<string, number[]>;
  rb: Record<string, number[]>;
  bones: BoneDef[];
  sword: { base: number[]; tip: number[] };
  buildModel: () => {
    body: { p: number[]; b: number[] };
    head: { p: number[]; b: number[] };
    glow: { p: number[]; b: number[] };
    hilt: { p: number[]; b: number[] };
  };
  swordGeometry: () => THREE.BufferGeometry;
  paintBody: () => THREE.Texture;
  paintHead: () => THREE.Texture;
}
interface SharedPaint {
  body: THREE.Texture;
  headTex: THREE.Texture;
  model: ReturnType<HeroShape["buildModel"]>;
  sword?: THREE.BufferGeometry;
}
const SHARED_BY = new Map<HeroShape, SharedPaint>();
export function makeHero(
  scene,
  shape: HeroShape,
  { sunK = { value: 1 }, amb = 0.34 } = {}
) {
  let SHARED = SHARED_BY.get(shape);
  if (!SHARED) {
    SHARED = {
      body: shape.paintBody(),
      headTex: shape.paintHead(),
      model: shape.buildModel(),
    };
    SHARED_BY.set(shape, SHARED);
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
  const bones: THREE.Group[] = [];
  for (const [name, parent, p] of shape.bones) {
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
    makeSkinned(SHARED.model.body, bones, M),
    makeSkinned(SHARED.model.head, bones, HM),
    makeSkinned(SHARED.model.glow, bones, GM),
    makeSkinned(SHARED.model.hilt, bones, M),
  ];
  for (const p of parts) {
    root.add(p.mesh);
  }
  const B = Object.fromEntries(shape.bones.map((b, i) => [b[0], bones[i]]));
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
      reg: shape.ra.scarf,
      ts: shape.ts,
    }),
    makeRibbon(scene, scarfMat, {
      bone: "torso",
      anchor: [0.1, 0.43, 0.105],
      n: 3,
      seg: 0.07,
      w: 0.068,
      reg: shape.ra.scarf,
      ts: shape.ts,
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
        reg: [
          shape.rb.plume[0] + i * 40,
          shape.rb.plume[1],
          40,
          shape.rb.plume[3],
        ],
        ts: shape.ts,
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
    reg: shape.ra.cloak,
    ts: shape.ts,
  });
  if (!SHARED.sword) {
    SHARED.sword = shape.swordGeometry();
  }
  const sword = new THREE.Mesh(SHARED.sword, M);
  sword.visible = false;
  B.wrR.add(sword);
  const h = {
    shape,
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
  } as Hero;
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
  const phase = ((ph % 1) + 1) % 1;
  const n = keys.length;
  let i = n - 1;
  for (let k = 0; k < n; k += 1) {
    if (keys[k][0] <= phase) {
      i = k;
    }
  }
  const k0 = keys[(i - 1 + n) % n],
    k1 = keys[i],
    k2 = keys[(i + 1) % n],
    k3 = keys[(i + 2) % n];
  const [t1] = k1,
    t2 = k2[0] <= t1 ? k2[0] + 1 : k2[0],
    u = (phase < t1 ? phase + 1 : phase) - t1,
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
const zero = () => Object.fromEntries(CH.map((k) => [k, k === "sq" ? 1 : 0]));
const mix = (a, b, w) => {
  if (w <= 0) {
    return a;
  }
  const wt = Math.min(1, w);
  for (const k of CH) {
    a[k] += (b[k] - a[k]) * wt;
  }
  return a;
};
const ease = (x) => x * x * (3 - 2 * x);

// the walk/run cycle blended by speed
function locoPose(ph: number, runW: number, move: number, accel: number) {
  const L = (s, tbl, key) => cyc(tbl[key], ph + (s > 0 ? 0 : 0.5));
  const loco = zero();
  for (const [s, Lr] of SIDES) {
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
      (-0.25 - 0.12 * Math.max(0, -wSh)) * (1 - runW) + L(s, RUN, "el") * runW;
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
    (0.05 + 0.17 * runW + 0.04 * runW * Math.cos(12.566 * ph)) * move + accel;
  loco["head.x"] = -0.1 * runW * move - accel * 0.6;
  loco["head.y"] = -loco["torso.y"] * 0.7;
  return loco;
}
// standing: breathing, weight shifts, the left hand on the hilt
function idlePose(t: number) {
  const idle = zero(),
    br = Math.sin(t * 1.9),
    shift = Math.sin(t * 0.5);
  idle["torso.x"] = -0.02 * br;
  idle["shL.z"] = 0.12 + 0.02 * br;
  idle["shR.z"] = 0.12 + 0.02 * br;
  idle["elL.x"] = -0.22;
  idle["elR.x"] = -0.22;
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
  return idle;
}
// the idle actions, each laid over the idle pose
function actionPose(action: string, idle: PoseMap, actT: number): PoseMap {
  const a = { ...idle };
  switch (action) {
    case "stretch": {
      a["shL.x"] = -2.9;
      a["shR.x"] = -2.9;
      a["shL.z"] = 0.35;
      a["shR.z"] = 0.35;
      a["elL.x"] = -0.4;
      a["elR.x"] = -0.4;
      a["torso.x"] = -0.2;
      a["head.x"] = -0.3;
      a["ankL.x"] = 0.2;
      a["ankR.x"] = 0.2;
      return a;
    }
    case "shade": {
      a["shR.x"] = -2.3;
      a["shR.z"] = 0.5;
      a["elR.x"] = -1.9;
      a["head.y"] = Math.sin(actT * 1.6) * 0.6;
      a["head.x"] = -0.1;
      a["torso.y"] = a["head.y"] * 0.3;
      return a;
    }
    case "tap": {
      a["shR.z"] = 0.7;
      a["elR.x"] = -1.7;
      a["shR.x"] = 0.2;
      a["ankR.x"] = Math.max(0, Math.sin(actT * 12)) * 0.4;
      a["knR.x"] = 0.22;
      a["thR.x"] = -0.14;
      return a;
    }
    case "gauntlet": {
      const k = Math.sin(actT * 7) * 0.15;
      a["shR.x"] = -1.0;
      a["shR.z"] = -0.15;
      a["elR.x"] = -1.75 + k;
      a["shL.x"] = -0.95;
      a["shL.z"] = 0.1;
      a["elL.x"] = -1.3;
      a["head.x"] = 0.35;
      a["head.y"] = 0.15;
      return a;
    }
    case "shrug": {
      const k = Math.sin(Math.min(1, actT / 0.9) * Math.PI);
      a["shL.z"] = 0.45 * k + 0.12;
      a["shR.z"] = 0.45 * k + 0.12;
      a["elL.x"] = -1.2 * k - 0.2;
      a["elR.x"] = -1.2 * k - 0.2;
      a["shL.x"] = -0.4 * k;
      a["shR.x"] = -0.4 * k;
      a["head.z"] = 0.18 * k;
      a["body.y"] = 0.015 * k;
      return a;
    }
    default:
      return a;
  }
}
function dashPose(st: AnimState): PoseMap {
  const base = zero();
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
  return base;
}
function pushOverlay(base: PoseMap, t: number) {
  const pp = zero(),
    c2 = Math.sin(t * 7);
  for (const [s, Lr] of SIDES) {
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
function skidOverlay(base: PoseMap, st: AnimState) {
  const sk = zero();
  sk["torso.x"] = -0.35;
  sk["thL.x"] = -0.9;
  sk["knL.x"] = 0.3;
  sk["ankL.x"] = -0.4;
  sk["thR.x"] = 0.25;
  sk["knR.x"] = 1.2;
  sk["shL.x"] = 0.9;
  sk["shR.x"] = 0.7;
  sk["shL.z"] = 0.9;
  sk["shR.z"] = 0.9;
  sk["elL.x"] = -0.5;
  sk["elR.x"] = -0.5;
  sk["body.y"] = -0.15;
  sk["head.x"] = 0.2;
  mix(base, sk, Math.min(1, st.skid * 4));
}
function landPose(base: PoseMap, st: AnimState): PoseMap {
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
  return ld;
}
for (const A of ATTACKS) {
  const all = new Set<string>(
    A.keys.flatMap((key) => Object.keys(key[1] as PoseMap))
  );
  for (let i = 1; i < A.keys.length; i += 1) {
    A.keys[i][1] = {
      ...(A.keys[i - 1][1] as PoseMap),
      ...(A.keys[i][1] as PoseMap),
    };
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
function groundPose(
  st: AnimState,
  t: number,
  sp: number,
  idle: PoseMap,
  loco: PoseMap
): PoseMap {
  const base = mix(idle, loco, Math.min(1, sp / 0.6));
  if (st.push) {
    pushOverlay(base, t);
  }
  if (st.skid > 0) {
    skidOverlay(base, st);
  }
  if (st.land > 0) {
    return landPose(base, st);
  }
  return base;
}

export class HeroAnim {
  actionT: number;
  action: HeroIdleAction;
  airTime: number;
  blinkT: number;
  capeAccel: THREE.Vector2;
  capeVel: THREE.Vector2;
  celebrate: number;
  current: PoseMap;
  first: boolean;
  forceExpr: number | null;
  h: Hero;
  headVel: THREE.Vector3;
  idleT: number;
  leadLeg: number;
  look: { y: number; x: number; ty: number; tx: number; next: number };
  nextAct: number;
  phase: number;
  prevHead: THREE.Vector3;
  scabbardAccel: THREE.Vector2;
  scabbardVel: THREE.Vector2;
  t: number;
  takeoff: number;
  trail: boolean;
  wasGrounded: boolean;

  constructor(h: Hero) {
    this.h = h;
    this.phase = 0;
    this.current = zero();
    this.t = 0;
    this.idleT = 0;
    this.action = null;
    this.actionT = 0;
    this.nextAct = 5 + Math.random() * 3;
    this.look = { y: 0, x: 0, ty: 0, tx: 0, next: 1 };
    this.blinkT = 2;
    this.forceExpr = null;
    this.celebrate = 0;
    this.wasGrounded = true;
    this.airTime = 0;
    this.takeoff = 0;
    this.leadLeg = 1;
    this.capeAccel = new THREE.Vector2();
    this.capeVel = new THREE.Vector2();
    this.scabbardAccel = new THREE.Vector2();
    this.scabbardVel = new THREE.Vector2();
    this.prevHead = new THREE.Vector3();
    this.headVel = new THREE.Vector3();
    this.first = true;
    this.trail = false;
  }
  cheer() {
    this.celebrate = 1.1;
  }
  update(dt: number, st: AnimState) {
    const { t, speed: sp } = st;
    // ----- walk and run cycles, matched to speed so the feet don't slide -----
    const runW = Math.min(1, Math.max(0, (sp - 2.4) / 2.2)),
      move = Math.min(1, sp / 1.2);
    const stride = 2.35 * runW + 1.2 * (1 - runW);
    if (!st.swim) {
      this.phase += dt * (sp / stride);
    }
    const ph = this.phase;
    const loco = locoPose(ph, runW, move, st.accel || 0);
    // ----- idle: breathing, weight shifts, glances, and now and then a little action -----
    const idle = idlePose(t);
    this.idleTick(dt, st, sp, idle);
    this.idleActions(dt, idle);
    // ----- ground, air, roll, swim, climb -----
    this.airState(dt, st, ph);
    const base = this.basePose(st, t, sp, idle, loco);
    // ----- overlays: a celebration, banking into turns, looking at things -----
    this.overlays(base, st, dt);
    this.easeJoints(base, st, sp, dt);
    this.layerAttack(st);
    this.trail =
      !!st.attack &&
      st.attack.f > ATTACKS[st.attack.step].win[0] - 0.12 &&
      st.attack.f < ATTACKS[st.attack.step].win[1] + 0.1;
    this.h.sword.visible = !!st.drawn;
    this.h.hilt.mesh.visible = !st.drawn;
    this.apply(dt);
    this.face(dt, st);
  }
  // when you stand still: the idle clock, where the head looks
  idleTick(dt: number, st: AnimState, sp: number, idle: PoseMap) {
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
  }
  // a little action every so often: stretch, shade the eyes, tap a foot...
  idleActions(dt: number, idle: PoseMap) {
    if (this.idleT > this.nextAct && !this.action) {
      this.action = (
        ["stretch", "shade", "tap", "gauntlet", "shrug"] as Exclude<
          HeroIdleAction,
          null
        >[]
      )[Math.trunc(Math.random() * 5)];
      this.actionT = 0;
    }
    if (this.action) {
      const dur = {
        stretch: 2.4,
        shade: 2.6,
        tap: 2.2,
        gauntlet: 2.0,
        shrug: 1.6,
      }[this.action];
      this.actionT += dt;
      const w = ease(
        Math.max(
          0,
          Math.min(1, this.actionT / 0.35, (dur - this.actionT) / 0.35)
        )
      );
      const a = actionPose(this.action, idle, this.actionT);
      if (this.action === "stretch") {
        this.forceExpr = EXPR.blink;
      }
      if (this.action === "tap") {
        this.forceExpr = EXPR.determined;
      }
      mix(idle, a, w);
      if (this.actionT >= dur) {
        this.action = null;
        this.idleT = 0;
        this.nextAct = 4 + Math.random() * 5;
        this.forceExpr = null;
      }
    }
  }
  // leaving the ground, and how long we have been in the air
  airState(dt: number, st: AnimState, ph: number) {
    if (!st.grounded && this.wasGrounded && st.vy > 1) {
      this.takeoff = 1;
      this.leadLeg = Math.cos(6.283 * ph) > 0 ? 1 : -1;
    }
    if (st.grounded) {
      this.airTime = 0;
    } else {
      this.airTime += dt;
    }
    this.wasGrounded = st.grounded;
    this.takeoff = Math.max(0, this.takeoff - dt * 5);
  }
  basePose(
    st: AnimState,
    t: number,
    sp: number,
    idle: PoseMap,
    loco: PoseMap
  ): PoseMap {
    if (st.swim) {
      return this.swimPose(st, t);
    }
    if (st.mantle !== null && st.mantle >= 0) {
      return this.mantlePose(st.mantle);
    }
    if (st.dash >= 0) {
      return dashPose(st);
    }
    if (st.grounded) {
      return groundPose(st, t, sp, idle, loco);
    }
    return this.airPose(st, t);
  }
  overlays(base: PoseMap, st: AnimState, dt: number) {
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
  }
  // ----- ease every joint toward the target (rolls go straight through) -----
  easeJoints(base: PoseMap, st: AnimState, sp: number, dt: number) {
    // the drawn sword held ready
    if (st.drawn && !st.swim) {
      for (const [c, v] of Object.entries(GUARD)) {
        base[c] += (v - base[c]) * 0.85;
      }
    }
    const fast = animFast(st, sp),
      k = damp(fast, dt);
    for (const c of CH) {
      if (c === "spin.x" && (st.dash >= 0 || this.current["spin.x"] > 3)) {
        this.current[c] = base[c];
        continue;
      }
      this.current[c] += (base[c] - this.current[c]) * k;
    }
    if (st.dash < 0 && this.current["spin.x"] > 3) {
      this.current["spin.x"] = 0;
    }
  }
  layerAttack(st: AnimState) {
    // an attack, laid straight over the joints (its keys are already smooth); after a spin, face front again
    if (st.attack) {
      const A = ATTACKS[st.attack.step],
        pose = attackPose(A, st.attack.f);
      for (const c of A.chans) {
        this.current[c] += (pose[c] - this.current[c]) * st.attack.w;
      }
    } else if (Math.abs(this.current["body.ry"]) > 3) {
      this.current["body.ry"] = 0;
    }
  }
  airPose(st: AnimState, t: number) {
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
    a["shL.z"] = 0.3 + 1.0 * (1 - rise);
    a["shR.z"] = 0.3 + 1.0 * (1 - rise);
    a["elL.x"] = -0.5 - 0.4 * rise;
    a["elR.x"] = -0.5 - 0.4 * rise;
    a["torso.x"] = -0.1 * rise + 0.08 * fall;
    a["head.x"] = -0.18 * rise + 0.12 * fall;
    a.sq = 1 + 0.05 * this.takeoff;
    if (this.airTime > 0.9 && st.vy < -4) {
      const w = t * 12;
      a["shL.x"] = -1.6 + Math.sin(w) * 1.3;
      a["shR.x"] = -1.6 + Math.sin(w + Math.PI) * 1.3;
      a["shL.z"] = 1.0;
      a["shR.z"] = 1.0;
      a["thL.x"] = -0.6 + Math.sin(w * 0.8) * 0.4;
      a["thR.x"] = -0.6 - Math.sin(w * 0.8) * 0.4;
      a["knL.x"] = 0.9;
      a["knR.x"] = 0.9;
    }
    return a;
  }
  swimPose(st: AnimState, t: number) {
    void this.h;
    const a = zero(),
      moving = Math.min(1, st.speed / 1.2),
      w = st.strokePhase ?? t * 6;
    if (st.dive) {
      const s = (Math.sin(w) + 1) / 2;
      a["spin.x"] = 1.35 + (st.divePitch || 0);
      a["head.x"] = -0.9;
      a["shL.x"] = -2.8 + s * 1.9;
      a["shR.x"] = -2.8 + s * 1.9;
      a["shL.z"] = 0.2 + s * 1.2;
      a["shR.z"] = 0.2 + s * 1.2;
      a["elL.x"] = -0.3 - s * 0.9;
      a["elR.x"] = -0.3 - s * 0.9;
      a["thL.x"] = -0.2 - (1 - s) * 0.9;
      a["thR.x"] = -0.2 - (1 - s) * 0.9;
      a["knL.x"] = 0.3 + (1 - s) * 1.6;
      a["knR.x"] = 0.3 + (1 - s) * 1.6;
      a["thL.z"] = 0.35 * (1 - s);
      a["thR.z"] = 0.35 * (1 - s);
      return a;
    }
    const tread = zero(),
      paddle = zero();
    tread["spin.x"] = 0.12;
    tread["head.x"] = -0.15;
    tread["shL.z"] = 0.95 + 0.25 * Math.sin(w);
    tread["shR.z"] = 0.95 + 0.25 * Math.sin(w);
    tread["shL.x"] = -0.4 + 0.2 * Math.cos(w);
    tread["shR.x"] = -0.4 + 0.2 * Math.cos(w);
    tread["elL.x"] = -0.6;
    tread["elR.x"] = -0.6;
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
    ] as [SideLR, number][]) {
      paddle[`sh${Lr}.x`] = -2.0 + 0.8 * Math.sin(w + o);
      paddle[`el${Lr}.x`] = -1.0 + 0.6 * Math.cos(w + o);
      paddle[`sh${Lr}.z`] = 0.25;
      paddle[`th${Lr}.x`] = 0.15 + 0.35 * Math.sin(w * 1.6 + o);
      paddle[`kn${Lr}.x`] = 0.35 + 0.3 * Math.cos(w * 1.6 + o);
    }
    return mix(tread, paddle, moving);
  }
  mantlePose(k) {
    void this.h;
    const a = zero(),
      up = Math.min(1, k * 1.6),
      over = Math.max(0, (k - 0.5) * 2);
    a["shL.x"] = -2.7 + 2.2 * up;
    a["shR.x"] = -2.7 + 2.2 * up;
    a["shL.z"] = 0.35;
    a["shR.z"] = 0.35;
    a["elL.x"] = -1.2 * up;
    a["elR.x"] = -1.2 * up;
    a["thL.x"] = -1.6 * over - 0.4;
    a["knL.x"] = 1.9 * over + 0.4;
    a["thR.x"] = 0.3 - 0.8 * over;
    a["knR.x"] = 0.6 + 0.6 * over;
    a["torso.x"] = 0.45 * up;
    a["head.x"] = -0.3 + 0.3 * over;
    return a;
  }
  apply(dt) {
    const { h, current: c } = this;
    h.hips.rotation.set(c["hips.x"], c["hips.y"], c["hips.z"]);
    h.torso.rotation.set(c["torso.x"], c["torso.y"], c["torso.z"]);
    h.head.rotation.set(c["head.x"], c["head.y"], c["head.z"]);
    h.body.position.set(c["body.x"], c["body.y"], 0);
    h.body.rotation.set(0, c["body.ry"], c["body.rz"]);
    h.body.scale.set(1 + (1 - c.sq) * 0.5, c.sq, 1 + (1 - c.sq) * 0.5);
    h.spin.rotation.x = c["spin.x"];
    for (const [s, Lr] of SIDES) {
      (h[`sh${Lr}`] as THREE.Group).rotation.set(
        c[`sh${Lr}.x`],
        s * c[`sh${Lr}.y`],
        s * c[`sh${Lr}.z`]
      );
      (h[`el${Lr}`] as THREE.Group).rotation.x = c[`el${Lr}.x`];
      (h[`wr${Lr}`] as THREE.Group).rotation.x = c[`wr${Lr}.x`];
      (h[`th${Lr}`] as THREE.Group).rotation.set(
        c[`th${Lr}.x`],
        0,
        s * c[`th${Lr}.z`]
      );
      (h[`kn${Lr}`] as THREE.Group).rotation.x = c[`kn${Lr}.x`];
      (h[`ank${Lr}`] as THREE.Group).rotation.x = c[`ank${Lr}.x`];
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
    this.capeVel.x +=
      (-160 * this.capeAccel.x - 12 * this.capeVel.x - az * 0.8) * dt;
    this.capeAccel.x += this.capeVel.x * dt;
    this.capeVel.y +=
      (-160 * this.capeAccel.y - 12 * this.capeVel.y + ax * 0.8) * dt;
    this.capeAccel.y += this.capeVel.y * dt;
    h.hair.rotation.set(
      clamp(this.capeAccel.x, -0.3, 0.3),
      0,
      clamp(this.capeAccel.y, -0.3, 0.3)
    );
    this.scabbardVel.x +=
      (-70 * this.scabbardAccel.x - 5 * this.scabbardVel.x - az * 0.9) * dt;
    this.scabbardAccel.x += this.scabbardVel.x * dt;
    this.scabbardVel.y +=
      (-70 * this.scabbardAccel.y - 5 * this.scabbardVel.y + ax * 0.9) * dt;
    this.scabbardAccel.y += this.scabbardVel.y * dt;
    h.pack.rotation.set(
      clamp(this.scabbardAccel.x, -0.5, 0.5) - c["hips.x"],
      0,
      clamp(this.scabbardAccel.y, -0.5, 0.5) * 0.6 + Math.abs(c["thL.x"]) * 0.22
    ); // swings out of the leg's way
  }
  face(dt: number, st: AnimState) {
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
      (!(st.grounded || st.swim) && this.airTime > 0.9 && st.vy < -4) ||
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
      ((e % 2) * 64) / this.h.shape.ts,
      (-Math.floor(e / 2) * 32) / this.h.shape.ts
    );
  }
}

// ---------- cloth: the scarf tails, the plume and the cloak ----------
const _a = new THREE.Vector3(),
  _g = new THREE.Vector3(),
  _side = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _n = new THREE.Vector3();
type Sphere = [THREE.Vector3, number];
interface ClothEnv {
  dt: number;
  windV: THREE.Vector3;
  keep: number;
  inWater: boolean;
  front: Sphere[];
  collide: (p: THREE.Vector3, list?: Sphere[]) => void;
}
export function updateScarf(h, dt, t, groundY, inWater = false) {
  h.root.updateMatrixWorld(true);
  const bodies: Sphere[] = [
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
  const front: Sphere[] = [
    ...bodies,
    [h.torso.localToWorld(new THREE.Vector3(0, 0.22, 0.04)), 0.17],
  ];
  const collide = (p: THREE.Vector3, list: Sphere[] = bodies) => {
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
  const env: ClothEnv = { dt, windV, keep, inWater, front, collide };
  for (const tl of h.tails) {
    updateTail(h, tl, env);
  }
  updateCloak(h, env);
}
function updateTail(h, tl, env: ClothEnv) {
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
  tailVerlet(tl, env);
  tl.pts[0].copy(anchor);
  tl.prev[0].copy(anchor);
  const dirW = tl.dir && _n.copy(tl.dir).transformDirection(bone.matrixWorld);
  for (let it = 0; it < 4; it += 1) {
    // stiff hanks (the plume) keep their curve: each point is pulled toward where the segment before it points
    if (tl.stiff) {
      stiffPull(tl, dirW);
    }
    tailLinks(tl);
    for (let i = 1; i < tl.pts.length; i += 1) {
      env.collide(tl.pts[i], env.front);
    }
  }
  tailMesh(h, tl);
}
function tailVerlet(tl, env: ClothEnv) {
  const { dt, windV, keep, inWater } = env;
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
}
function stiffPull(tl, dirW) {
  for (let i = 1; i < tl.pts.length; i += 1) {
    const a = tl.pts[i - 1],
      want =
        i === 1 ? _g.copy(dirW) : _g.subVectors(a, tl.pts[i - 2]).normalize();
    _d.copy(a).addScaledVector(want, tl.seg).sub(tl.pts[i]);
    tl.pts[i].addScaledVector(_d, tl.stiff * (1 - (0.5 * i) / tl.pts.length));
  }
}
function tailLinks(tl) {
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
}
// the ribbon's quads, facing the way the knight faces
function tailMesh(h, tl) {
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
function cloakPin(h, cl, c) {
  const u = (2 * c) / (cl.cols - 1) - 1,
    x = (u * cl.width) / 2,
    z = -0.135 - 0.04 * (1 - u * u);
  return h.torso.localToWorld(_a.set(x, 0.37, z)).clone();
}
function clothLink(a, b, L, wa = 0.5) {
  _d.subVectors(b, a);
  const d = _d.length() || 1e-6,
    k = (d - L) / d;
  a.addScaledVector(_d, k * wa);
  b.addScaledVector(_d, -k * (1 - wa));
}
function updateCloak(h, env: ClothEnv) {
  const { collide } = env;
  const cl = h.cloak,
    { cols, rows } = cl,
    I = (r, c) => r * cols + c;
  if (!cl.init) {
    cloakInit(h, cl);
  }
  cloakVerlet(cl, env);
  for (let it = 0; it < 6; it += 1) {
    for (let c = 0; c < cols; c += 1) {
      const p = cloakPin(h, cl, c);
      cl.pts[I(0, c)].copy(p);
      cl.prev[I(0, c)].copy(p);
    }
    clothRelax(cl);
    for (let r = 1; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        collide(cl.pts[I(r, c)]);
      }
    }
  }
  cloakMesh(cl);
}
function cloakInit(h, cl) {
  const { cols, rows, seg } = cl;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const p = cloakPin(h, cl, c).add(
        new THREE.Vector3(0, -r * seg, -0.015 * r)
      );
      cl.pts[r * cols + c].copy(p);
      cl.prev[r * cols + c].copy(p);
    }
  }
  cl.init = true;
}
function cloakVerlet(cl, env: ClothEnv) {
  const { dt, windV, keep, inWater } = env;
  const { cols, rows } = cl;
  for (let r = 1; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const p = cl.pts[r * cols + c],
        q = cl.prev[r * cols + c];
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
}
// one pass over every link in the grid: down, across, and the two diagonals
function clothRelax(cl) {
  const { cols, rows, seg } = cl;
  const I = (r, c) => r * cols + c;
  const hseg = cl.width / (cols - 1),
    diag = Math.hypot(hseg, seg);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const w0 = r === 0 ? 0 : 0.5;
      if (r + 1 < rows) {
        clothLink(cl.pts[I(r, c)], cl.pts[I(r + 1, c)], seg, w0);
      }
      if (c + 1 < cols && r > 0) {
        clothLink(cl.pts[I(r, c)], cl.pts[I(r, c + 1)], hseg, 0.5);
      }
      if (r + 1 < rows && c + 1 < cols) {
        clothLink(cl.pts[I(r, c)], cl.pts[I(r + 1, c + 1)], diag, w0);
        clothLink(cl.pts[I(r, c + 1)], cl.pts[I(r + 1, c)], diag, w0);
      }
    }
  }
}
function cloakMesh(cl) {
  const { cols, rows } = cl;
  const I = (r, c) => r * cols + c;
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
