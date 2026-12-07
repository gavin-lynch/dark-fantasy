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

import { damp } from "@df/core/math/scalar.ts";
import type { Clip, CycleKeys, PoseMap } from "@df/core/anim/pose.ts";
import { cycle, mixPose, sampleClip } from "@df/core/anim/pose.ts";
import { ease } from "@df/core/math/scalar.ts";
import type { Mat } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import { clamp } from "@df/core/math/scalar.ts";
import * as THREE from "three";

/** the biped rig's joint channels: every pose this rig mixes names these */
export const CHANNELS = [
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
/** a gait: per-limb looping channels (phase 0..1 over one stride) */
export interface Gait {
  hip: CycleKeys;
  knee: CycleKeys;
  ank: CycleKeys;
  bob: CycleKeys;
  sh?: CycleKeys;
  el?: CycleKeys;
}
/** an attack clip: when in its f the blade can hit */
export interface AttackClip extends Clip {
  win: [number, number];
}
/** the title's motion content for this rig: the gaits it blends by speed,
 * the attack clips it lays over the joints, and its reaction poses */
export interface HeroClips {
  walk: Gait;
  run: Gait & { sh: CycleKeys; el: CycleKeys };
  attacks: AttackClip[];
  hurt: PoseMap;
  down: PoseMap;
  guard: PoseMap;
}

export type Vec3 = [number, number, number];
export type BoneDef = [string, number, Vec3];
export type SideLR = "L" | "R";
/** a skinned mesh's raw data: p positions, uv, b the bone per vertex, s the smoothing group per vertex (0 = flat) */
export interface HeroMesh {
  p: number[];
  uv: number[];
  b: number[];
  s: number[];
}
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
  bone: keyof HeroBones;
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
  dir: THREE.Vector3 | null;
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
  anim: HeroAnim;
}
/** the hero before its animation is attached (what HeroAnim drives) */
type HeroRig = Omit<Hero, "anim">;
type HeroBones = Pick<
  Hero,
  | "hips"
  | "torso"
  | "head"
  | "hair"
  | "pack"
  | "shL"
  | "elL"
  | "wrL"
  | "shR"
  | "elR"
  | "wrR"
  | "thL"
  | "knL"
  | "ankL"
  | "thR"
  | "knR"
  | "ankR"
>;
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
  lookPitch?: number | null;
  drawn?: boolean;
  attack?: { step: number; f: number; w: number } | null;
  dive?: boolean;
  divePitch?: number;
  strokePhase?: number;
  surprise: number;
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
const animFast = (state: AnimState, speed: number) => {
  if (state.swim) {
    return 10;
  }
  if (state.dash >= 0) {
    return 40;
  }
  if (state.grounded && speed > 0.5) {
    return 26;
  }
  return 14;
};

// ---------- CPU skinning (each vertex follows its one bone), with smoothing groups ----------
function makeSkinned(
  model: HeroMesh,
  bones: THREE.Object3D[],
  material: Mat
): Skinned {
  const vertCount = model.p.length / 3;
  const local = new Float32Array(model.p.length);
  const boneIndex = new Uint8Array(model.b);
  const inv = bones.map((b) => b.matrixWorld.clone().invert()),
    vert = new THREE.Vector3();
  for (let i = 0; i < vertCount; i += 1) {
    vert.fromArray(model.p, i * 3).applyMatrix4(inv[model.b[i]]);
    vert.toArray(local, i * 3);
  }
  const groupMap = new Map<string, number[]>();
  for (let i = 0; i < vertCount; i += 1) {
    if (!model.s[i]) {
      continue;
    }
    const key =
      model.s[i] +
      ":" +
      Math.round(model.p[i * 3] * 2000) +
      "," +
      Math.round(model.p[i * 3 + 1] * 2000) +
      "," +
      Math.round(model.p[i * 3 + 2] * 2000);
    let members = groupMap.get(key);
    if (!members) {
      members = [];
      groupMap.set(key, members);
    }
    members.push(i);
  }
  const groups = [...groupMap.values()].filter((members) => members.length > 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(new Float32Array(model.p), 3)
  );
  geo.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(new Float32Array(model.p.length), 3)
  );
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(model.uv, 2));
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  const mats = bones.map(() => new THREE.Matrix4());
  return {
    bi: boneIndex,
    bones,
    groups,
    local,
    mats,
    mesh,
    n: vertCount,
    update(rootInv) {
      for (let i = 0; i < this.bones.length; i += 1) {
        this.mats[i].multiplyMatrices(rootInv, this.bones[i].matrixWorld);
      }
      const positions = this.mesh.geometry.attributes.position.array,
        restPos = this.local;
      for (let i = 0; i < this.n; i += 1) {
        const elems = this.mats[this.bi[i]].elements,
          x = restPos[i * 3],
          y = restPos[i * 3 + 1],
          z = restPos[i * 3 + 2];
        positions[i * 3] =
          elems[0] * x + elems[4] * y + elems[8] * z + elems[12];
        positions[i * 3 + 1] =
          elems[1] * x + elems[5] * y + elems[9] * z + elems[13];
        positions[i * 3 + 2] =
          elems[2] * x + elems[6] * y + elems[10] * z + elems[14];
      }
      this.mesh.geometry.attributes.position.needsUpdate = true;
      this.mesh.geometry.computeVertexNormals();
      const normals = this.mesh.geometry.attributes.normal.array;
      for (const group of this.groups) {
        let x = 0,
          y = 0,
          z = 0;
        for (const i of group) {
          x += normals[i * 3];
          y += normals[i * 3 + 1];
          z += normals[i * 3 + 2];
        }
        const len = Math.hypot(x, y, z) || 1;
        x /= len;
        y /= len;
        z /= len;
        for (const i of group) {
          normals[i * 3] = x;
          normals[i * 3 + 1] = y;
          normals[i * 3 + 2] = z;
        }
      }
    },
  };
}

// cloth helpers: a ribbon (a rope drawn as a strip) and a grid (the cloak)
interface RibbonOptions {
  bone: keyof HeroBones;
  anchor: Vec3;
  n: number;
  seg: number;
  w: number;
  reg: number[];
  ts: number;
  dir?: Vec3 | null;
  stiff?: number;
  grav?: number;
  wind?: number;
}
function makeRibbon(
  scene: THREE.Object3D,
  material: Mat,
  {
    bone,
    anchor,
    n: count,
    seg,
    w: width,
    reg,
    ts: texSize,
    grav = 1,
    wind = 0.5,
    dir = null,
    stiff = 0,
  }: RibbonOptions
): RibbonCloth {
  const pts = Array.from({ length: count }, () => new THREE.Vector3()),
    prev = pts.map((p) => p.clone());
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array((count - 1) * 6 * 3),
    normals = new Float32Array(positions.length),
    UVs = new Float32Array((count - 1) * 6 * 2);
  for (let i = 0; i < count - 1; i += 1) {
    const v0 = 1 - (reg[1] + (i / (count - 1)) * reg[3]) / texSize,
      v1 = 1 - (reg[1] + ((i + 1) / (count - 1)) * reg[3] - 0.5) / texSize,
      u0 = (reg[0] + 2) / texSize,
      u1 = (reg[0] + reg[2] - 2) / texSize;
    UVs.set([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], i * 12);
  }
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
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
    w: width,
    geo,
    mesh,
    init: false,
    grav,
    wind,
    dir: dir && new THREE.Vector3(...dir).normalize(),
    stiff,
  };
}
interface GridOptions {
  cols: number;
  rows: number;
  width: number;
  seg: number;
  reg: number[];
  ts: number;
}
function makeCloth(
  scene: THREE.Object3D,
  material: Mat,
  { cols, rows, width, seg, reg, ts: texSize }: GridOptions
): GridCloth {
  const count = cols * rows,
    pts = Array.from({ length: count }, () => new THREE.Vector3()),
    prev = pts.map((p) => p.clone());
  const quads = (cols - 1) * (rows - 1),
    positions = new Float32Array(quads * 6 * 3),
    normals = new Float32Array(positions.length),
    UVs = new Float32Array(quads * 6 * 2);
  let quad = 0;
  for (let row = 0; row < rows - 1; row += 1) {
    for (let col = 0; col < cols - 1; col += 1) {
      const uvAt = (gridCol: number, gridRow: number) => [
        (reg[0] + (gridCol / (cols - 1)) * reg[2]) / texSize,
        1 - (reg[1] + (gridRow / (rows - 1)) * reg[3]) / texSize,
      ];
      UVs.set(
        [
          ...uvAt(col, row),
          ...uvAt(col + 1, row),
          ...uvAt(col + 1, row + 1),
          ...uvAt(col, row),
          ...uvAt(col + 1, row + 1),
          ...uvAt(col, row + 1),
        ],
        quad * 12
      );
      quad += 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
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
    body: HeroMesh;
    head: HeroMesh;
    glow: HeroMesh;
    hilt: HeroMesh;
  };
  swordGeometry: () => THREE.BufferGeometry;
  paintBody: () => THREE.Texture;
  paintHead: () => THREE.Texture;
  clips: HeroClips;
}
interface SharedPaint {
  body: THREE.Texture;
  headTex: THREE.Texture;
  model: ReturnType<HeroShape["buildModel"]>;
  sword?: THREE.BufferGeometry;
}
const SHARED_BY = new Map<HeroShape, SharedPaint>();
export function makeHero(
  scene: THREE.Scene,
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
  const bodyMat = mat({ map: SHARED.body, amb, sunK }),
    headMat = mat({ map: SHARED.headTex, amb, sunK });
  const glowMat = mat({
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
  for (const [name, parent, offset] of shape.bones) {
    const bone = new THREE.Group();
    bone.name = name;
    if (parent < 0) {
      bone.position.set(offset[0], 0, offset[2]);
      spin.add(bone);
    } else {
      bone.position.set(...offset);
      bones[parent].add(bone);
    }
    bones.push(bone);
  }
  root.updateMatrixWorld(true);
  const parts = [
    makeSkinned(SHARED.model.body, bones, bodyMat),
    makeSkinned(SHARED.model.head, bones, headMat),
    makeSkinned(SHARED.model.glow, bones, glowMat),
    makeSkinned(SHARED.model.hilt, bones, bodyMat),
  ];
  for (const part of parts) {
    root.add(part.mesh);
  }
  const boneByName = Object.fromEntries(
    shape.bones.map((b, i) => [b[0], bones[i]])
  ) as HeroBones;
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
    ...[-1, 0, 1].map((side, i) =>
      makeRibbon(scene, plumeMat, {
        bone: "hair",
        anchor: [side * 0.008, 0, 0],
        dir: [side * 0.35, 0.3, -1],
        stiff: 0.14,
        n: 7,
        seg: 0.068 - Math.abs(side) * 0.008,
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
  const sword = new THREE.Mesh(SHARED.sword, bodyMat);
  sword.visible = false;
  boneByName.wrR.add(sword);
  const rig: HeroRig = {
    shape,
    root,
    body,
    spin,
    ...boneByName,
    parts,
    tails,
    cloak,
    sword,
    hilt: parts[3],
    headMat: glowMat,
    mats: [bodyMat, headMat, cloakMat, scarfMat, plumeMat],
    rootInv: new THREE.Matrix4(),
  };
  const hero: Hero = Object.assign(rig, { anim: new HeroAnim(rig) });
  tintHero(hero, 1.03, 1.0, 0.97);
  return hero;
}
// after posing: skin the meshes
export function skinHero(hero: Hero) {
  hero.root.updateMatrixWorld(true);
  hero.rootInv.copy(hero.root.matrixWorld).invert();
  for (const part of hero.parts) {
    part.update(hero.rootInv);
  }
}
// tint (warmer and dimmer indoors); the glowing eyes are left alone
export function tintHero(hero: Hero, r: number, g: number, b: number) {
  for (const material of hero.mats) {
    material.uniforms.uColor.value.set(r, g, b);
  }
}

// ---------- animation ----------
const zero = () =>
  Object.fromEntries(
    CHANNELS.map((channel) => [channel, channel === "sq" ? 1 : 0])
  );
const mix = (a: PoseMap, b: PoseMap, w: number) => mixPose(a, b, w, CHANNELS);

// the walk/run cycle blended by speed
function locoPose(
  { walk: WALK, run: RUN }: HeroClips,
  phase: number,
  runW: number,
  move: number,
  accel: number
) {
  const limbCycle = <K extends keyof Gait>(
    side: number,
    tbl: Record<NoInfer<K>, CycleKeys>,
    key: K
  ) => cycle(tbl[key], phase + (side > 0 ? 0 : 0.5));
  const loco = zero();
  for (const [side, sideKey] of SIDES) {
    loco[`th${sideKey}.x`] =
      (limbCycle(side, WALK, "hip") * (1 - runW) +
        limbCycle(side, RUN, "hip") * runW) *
      move;
    loco[`kn${sideKey}.x`] =
      (limbCycle(side, WALK, "knee") * (1 - runW) +
        limbCycle(side, RUN, "knee") * runW) *
        move +
      0.04;
    loco[`ank${sideKey}.x`] =
      (limbCycle(side, WALK, "ank") * (1 - runW) +
        limbCycle(side, RUN, "ank") * runW) *
      move;
    const wSh = 0.34 * Math.cos(6.283 * (phase + (side > 0 ? 0 : 0.5)));
    loco[`sh${sideKey}.x`] =
      (wSh * (1 - runW) + limbCycle(side, RUN, "sh") * runW) * move;
    loco[`el${sideKey}.x`] =
      (-0.25 - 0.12 * Math.max(0, -wSh)) * (1 - runW) +
      limbCycle(side, RUN, "el") * runW;
    loco[`sh${sideKey}.z`] = 0.1 + 0.04 * runW;
    loco[`th${sideKey}.z`] = 0.02;
  }
  const sway = Math.cos(6.283 * phase);
  loco["body.y"] =
    (cycle(WALK.bob, phase * 2) * (1 - runW) +
      cycle(RUN.bob, phase * 2) * runW) *
    move;
  loco["hips.y"] = -(0.1 + 0.08 * runW) * sway * move;
  loco["torso.y"] = (0.12 + 0.12 * runW) * sway * move;
  loco["hips.z"] = 0.05 * Math.sin(6.283 * phase) * move;
  loco["torso.x"] =
    (0.05 + 0.17 * runW + 0.04 * runW * Math.cos(12.566 * phase)) * move +
    accel;
  loco["head.x"] = -0.1 * runW * move - accel * 0.6;
  loco["head.y"] = -loco["torso.y"] * 0.7;
  return loco;
}
// standing: breathing, weight shifts, the left hand on the hilt
function idlePose(time: number) {
  const idle = zero(),
    breath = Math.sin(time * 1.9),
    shift = Math.sin(time * 0.5);
  idle["torso.x"] = -0.02 * breath;
  idle["shL.z"] = 0.12 + 0.02 * breath;
  idle["shR.z"] = 0.12 + 0.02 * breath;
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
  const pose = { ...idle };
  switch (action) {
    case "stretch": {
      pose["shL.x"] = -2.9;
      pose["shR.x"] = -2.9;
      pose["shL.z"] = 0.35;
      pose["shR.z"] = 0.35;
      pose["elL.x"] = -0.4;
      pose["elR.x"] = -0.4;
      pose["torso.x"] = -0.2;
      pose["head.x"] = -0.3;
      pose["ankL.x"] = 0.2;
      pose["ankR.x"] = 0.2;
      return pose;
    }
    case "shade": {
      pose["shR.x"] = -2.3;
      pose["shR.z"] = 0.5;
      pose["elR.x"] = -1.9;
      pose["head.y"] = Math.sin(actT * 1.6) * 0.6;
      pose["head.x"] = -0.1;
      pose["torso.y"] = pose["head.y"] * 0.3;
      return pose;
    }
    case "tap": {
      pose["shR.z"] = 0.7;
      pose["elR.x"] = -1.7;
      pose["shR.x"] = 0.2;
      pose["ankR.x"] = Math.max(0, Math.sin(actT * 12)) * 0.4;
      pose["knR.x"] = 0.22;
      pose["thR.x"] = -0.14;
      return pose;
    }
    case "gauntlet": {
      const fidget = Math.sin(actT * 7) * 0.15;
      pose["shR.x"] = -1.0;
      pose["shR.z"] = -0.15;
      pose["elR.x"] = -1.75 + fidget;
      pose["shL.x"] = -0.95;
      pose["shL.z"] = 0.1;
      pose["elL.x"] = -1.3;
      pose["head.x"] = 0.35;
      pose["head.y"] = 0.15;
      return pose;
    }
    case "shrug": {
      const lift = Math.sin(Math.min(1, actT / 0.9) * Math.PI);
      pose["shL.z"] = 0.45 * lift + 0.12;
      pose["shR.z"] = 0.45 * lift + 0.12;
      pose["elL.x"] = -1.2 * lift - 0.2;
      pose["elR.x"] = -1.2 * lift - 0.2;
      pose["shL.x"] = -0.4 * lift;
      pose["shR.x"] = -0.4 * lift;
      pose["head.z"] = 0.18 * lift;
      pose["body.y"] = 0.015 * lift;
      return pose;
    }
    default:
      return pose;
  }
}
function dashPose(state: AnimState): PoseMap {
  const base = zero();
  const tuck = Math.sin(Math.min(1, state.dash) * Math.PI);
  for (const side of ["L", "R"]) {
    base[`th${side}.x`] = -2.0 * tuck;
    base[`kn${side}.x`] = 2.4 * tuck;
    base[`sh${side}.x`] = -1.3 * tuck;
    base[`el${side}.x`] = -1.6 * tuck;
    base[`sh${side}.z`] = 0.3;
  }
  base["torso.x"] = 0.7 * tuck;
  base["head.x"] = 0.5 * tuck;
  base["spin.x"] = state.dash * Math.PI * 2;
  base["body.y"] = 0.2 * tuck;
  return base;
}
function pushOverlay(base: PoseMap, time: number) {
  const push = zero(),
    stride = Math.sin(time * 7);
  for (const [side, sideKey] of SIDES) {
    push[`sh${sideKey}.x`] = -1.45;
    push[`sh${sideKey}.z`] = 0.18;
    push[`el${sideKey}.x`] = -0.55;
    push[`th${sideKey}.x`] = (side * stride > 0 ? -0.55 : 0.45) * 0.7;
    push[`kn${sideKey}.x`] = side * stride > 0 ? 0.9 : 0.25;
    push[`ank${sideKey}.x`] = side * stride > 0 ? 0 : 0.5;
  }
  push["torso.x"] = 0.5;
  push["hips.x"] = 0.15;
  push["head.x"] = -0.35;
  push["body.y"] = -0.06;
  mix(base, push, 0.9);
}
function skidOverlay(base: PoseMap, state: AnimState) {
  const skid = zero();
  skid["torso.x"] = -0.35;
  skid["thL.x"] = -0.9;
  skid["knL.x"] = 0.3;
  skid["ankL.x"] = -0.4;
  skid["thR.x"] = 0.25;
  skid["knR.x"] = 1.2;
  skid["shL.x"] = 0.9;
  skid["shR.x"] = 0.7;
  skid["shL.z"] = 0.9;
  skid["shR.z"] = 0.9;
  skid["elL.x"] = -0.5;
  skid["elR.x"] = -0.5;
  skid["body.y"] = -0.15;
  skid["head.x"] = 0.2;
  mix(base, skid, Math.min(1, state.skid * 4));
}
function landPose(base: PoseMap, state: AnimState): PoseMap {
  const impact = state.land,
    pose = { ...base };
  pose["body.y"] -= 0.2 * impact;
  pose["torso.x"] += 0.35 * impact;
  pose.sq = 1 - 0.1 * impact;
  pose["head.x"] += 0.15 * impact;
  for (const side of ["L", "R"]) {
    pose[`th${side}.x`] -= 0.8 * impact;
    pose[`kn${side}.x`] += 1.5 * impact;
    pose[`ank${side}.x`] -= 0.6 * impact;
    pose[`sh${side}.z`] += 0.7 * impact;
    pose[`sh${side}.x`] -= 0.4 * impact;
  }
  return pose;
}
function groundPose(
  state: AnimState,
  time: number,
  speed: number,
  idle: PoseMap,
  loco: PoseMap
): PoseMap {
  const base = mix(idle, loco, Math.min(1, speed / 0.6));
  if (state.push) {
    pushOverlay(base, time);
  }
  if (state.skid > 0) {
    skidOverlay(base, state);
  }
  if (state.land > 0) {
    return landPose(base, state);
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
  h: HeroRig;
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

  constructor(hero: HeroRig) {
    this.h = hero;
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
  update(dt: number, state: AnimState) {
    const { t: time, speed } = state;
    // ----- walk and run cycles, matched to speed so the feet don't slide -----
    const runW = Math.min(1, Math.max(0, (speed - 2.4) / 2.2)),
      move = Math.min(1, speed / 1.2);
    const stride = 2.35 * runW + 1.2 * (1 - runW);
    if (!state.swim) {
      this.phase += dt * (speed / stride);
    }
    const { phase } = this;
    const loco = locoPose(
      this.h.shape.clips,
      phase,
      runW,
      move,
      state.accel || 0
    );
    // ----- idle: breathing, weight shifts, glances, and now and then a little action -----
    const idle = idlePose(time);
    this.idleTick(dt, state, speed, idle);
    this.idleActions(dt, idle);
    // ----- ground, air, roll, swim, climb -----
    this.airState(dt, state, phase);
    const base = this.basePose(state, time, speed, idle, loco);
    // ----- overlays: a celebration, banking into turns, looking at things -----
    this.overlays(base, state, dt);
    this.easeJoints(base, state, speed, dt);
    this.layerAttack(state);
    const { attacks } = this.h.shape.clips;
    this.trail =
      !!state.attack &&
      state.attack.f > attacks[state.attack.step].win[0] - 0.12 &&
      state.attack.f < attacks[state.attack.step].win[1] + 0.1;
    this.h.sword.visible = !!state.drawn;
    this.h.hilt.mesh.visible = !state.drawn;
    this.apply(dt);
    this.face(dt, state);
  }
  // when you stand still: the idle clock, where the head looks
  idleTick(dt: number, state: AnimState, speed: number, idle: PoseMap) {
    if (
      speed < 0.2 &&
      state.grounded &&
      !state.swim &&
      !state.talking &&
      !state.push
    ) {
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
      const weight = ease(
        Math.max(
          0,
          Math.min(1, this.actionT / 0.35, (dur - this.actionT) / 0.35)
        )
      );
      const pose = actionPose(this.action, idle, this.actionT);
      if (this.action === "stretch") {
        this.forceExpr = EXPR.blink;
      }
      if (this.action === "tap") {
        this.forceExpr = EXPR.determined;
      }
      mix(idle, pose, weight);
      if (this.actionT >= dur) {
        this.action = null;
        this.idleT = 0;
        this.nextAct = 4 + Math.random() * 5;
        this.forceExpr = null;
      }
    }
  }
  // leaving the ground, and how long we have been in the air
  airState(dt: number, state: AnimState, phase: number) {
    if (!state.grounded && this.wasGrounded && state.vy > 1) {
      this.takeoff = 1;
      this.leadLeg = Math.cos(6.283 * phase) > 0 ? 1 : -1;
    }
    if (state.grounded) {
      this.airTime = 0;
    } else {
      this.airTime += dt;
    }
    this.wasGrounded = state.grounded;
    this.takeoff = Math.max(0, this.takeoff - dt * 5);
  }
  basePose(
    state: AnimState,
    time: number,
    speed: number,
    idle: PoseMap,
    loco: PoseMap
  ): PoseMap {
    if (state.swim) {
      return this.swimPose(state, time);
    }
    if (state.mantle !== null && state.mantle >= 0) {
      return this.mantlePose(state.mantle);
    }
    if (state.dash >= 0) {
      return dashPose(state);
    }
    if (state.grounded) {
      return groundPose(state, time, speed, idle, loco);
    }
    return this.airPose(state, time);
  }
  overlays(base: PoseMap, state: AnimState, dt: number) {
    if (this.celebrate > 0) {
      this.celebrate -= dt;
      const cheer = { ...base },
        pump = Math.abs(Math.sin(this.celebrate * 9));
      cheer["shR.x"] = -2.7 - 0.25 * pump;
      cheer["shR.z"] = 0.25;
      cheer["elR.x"] = -0.6 - 0.6 * pump;
      cheer["shL.x"] = 0.3;
      cheer["shL.z"] = 0.35;
      cheer["elL.x"] = -1.6;
      cheer["torso.x"] -= 0.12;
      cheer["head.x"] = -0.25;
      cheer["torso.y"] = 0.2;
      mix(base, cheer, Math.min(1, this.celebrate * 4));
    }
    const { hurt, down } = this.h.shape.clips;
    if (state.hurt > 0) {
      mix(base, { ...base, ...hurt }, Math.min(1, state.hurt / 0.16));
    }
    if (state.down > 0) {
      mix(base, { ...base, ...down }, Math.min(1, (2.8 - state.down) / 0.3));
    }
    base["body.rz"] = state.bank || 0;
    if (state.lookYaw !== null && !state.swim) {
      base["head.y"] =
        base["head.y"] * 0.3 + clamp(state.lookYaw, -1.1, 1.1) * 0.7;
      base["head.x"] += state.lookPitch || 0;
    }
  }
  // ----- ease every joint toward the target (rolls go straight through) -----
  easeJoints(base: PoseMap, state: AnimState, speed: number, dt: number) {
    // the drawn sword held ready
    if (state.drawn && !state.swim) {
      for (const [chan, v] of Object.entries(this.h.shape.clips.guard)) {
        base[chan] += (v - base[chan]) * 0.85;
      }
    }
    const fast = animFast(state, speed),
      blend = damp(fast, dt);
    for (const chan of CHANNELS) {
      if (
        chan === "spin.x" &&
        (state.dash >= 0 || this.current["spin.x"] > 3)
      ) {
        this.current[chan] = base[chan];
        continue;
      }
      this.current[chan] += (base[chan] - this.current[chan]) * blend;
    }
    if (state.dash < 0 && this.current["spin.x"] > 3) {
      this.current["spin.x"] = 0;
    }
  }
  layerAttack(state: AnimState) {
    // an attack, laid straight over the joints (its keys are already smooth); after a spin, face front again
    if (state.attack) {
      const clip = this.h.shape.clips.attacks[state.attack.step],
        pose = sampleClip(clip, state.attack.f);
      for (const chan of clip.chans ?? []) {
        this.current[chan] +=
          (pose[chan] - this.current[chan]) * state.attack.w;
      }
    } else if (Math.abs(this.current["body.ry"]) > 3) {
      this.current["body.ry"] = 0;
    }
  }
  airPose(state: AnimState, time: number) {
    const pose = zero(),
      lead = this.leadLeg > 0 ? "L" : "R",
      trail = this.leadLeg > 0 ? "R" : "L";
    const rise = clamp(state.vy / 6, 0, 1),
      fall = clamp(-state.vy / 8, 0, 1);
    pose[`th${lead}.x`] = -1.3 * rise - 0.45 * fall;
    pose[`kn${lead}.x`] = 1.8 * rise + 0.7 * fall;
    pose[`th${trail}.x`] = 0.4 * rise - 0.15 * fall;
    pose[`kn${trail}.x`] = 0.9 * rise + 0.4 * fall;
    pose[`ank${trail}.x`] = 0.4 * rise;
    pose[`sh${trail}.x`] = -2.3 * rise - 0.3;
    pose[`sh${lead}.x`] = 0.6 * rise - 0.3;
    pose["shL.z"] = 0.3 + 1.0 * (1 - rise);
    pose["shR.z"] = 0.3 + 1.0 * (1 - rise);
    pose["elL.x"] = -0.5 - 0.4 * rise;
    pose["elR.x"] = -0.5 - 0.4 * rise;
    pose["torso.x"] = -0.1 * rise + 0.08 * fall;
    pose["head.x"] = -0.18 * rise + 0.12 * fall;
    pose.sq = 1 + 0.05 * this.takeoff;
    if (this.airTime > 0.9 && state.vy < -4) {
      const flail = time * 12;
      pose["shL.x"] = -1.6 + Math.sin(flail) * 1.3;
      pose["shR.x"] = -1.6 + Math.sin(flail + Math.PI) * 1.3;
      pose["shL.z"] = 1.0;
      pose["shR.z"] = 1.0;
      pose["thL.x"] = -0.6 + Math.sin(flail * 0.8) * 0.4;
      pose["thR.x"] = -0.6 - Math.sin(flail * 0.8) * 0.4;
      pose["knL.x"] = 0.9;
      pose["knR.x"] = 0.9;
    }
    return pose;
  }
  swimPose(state: AnimState, time: number) {
    void this.h;
    const pose = zero(),
      moving = Math.min(1, state.speed / 1.2),
      stroke = state.strokePhase ?? time * 6;
    if (state.dive) {
      const pull = (Math.sin(stroke) + 1) / 2;
      pose["spin.x"] = 1.35 + (state.divePitch || 0);
      pose["head.x"] = -0.9;
      pose["shL.x"] = -2.8 + pull * 1.9;
      pose["shR.x"] = -2.8 + pull * 1.9;
      pose["shL.z"] = 0.2 + pull * 1.2;
      pose["shR.z"] = 0.2 + pull * 1.2;
      pose["elL.x"] = -0.3 - pull * 0.9;
      pose["elR.x"] = -0.3 - pull * 0.9;
      pose["thL.x"] = -0.2 - (1 - pull) * 0.9;
      pose["thR.x"] = -0.2 - (1 - pull) * 0.9;
      pose["knL.x"] = 0.3 + (1 - pull) * 1.6;
      pose["knR.x"] = 0.3 + (1 - pull) * 1.6;
      pose["thL.z"] = 0.35 * (1 - pull);
      pose["thR.z"] = 0.35 * (1 - pull);
      return pose;
    }
    const tread = zero(),
      paddle = zero();
    tread["spin.x"] = 0.12;
    tread["head.x"] = -0.15;
    tread["shL.z"] = 0.95 + 0.25 * Math.sin(stroke);
    tread["shR.z"] = 0.95 + 0.25 * Math.sin(stroke);
    tread["shL.x"] = -0.4 + 0.2 * Math.cos(stroke);
    tread["shR.x"] = -0.4 + 0.2 * Math.cos(stroke);
    tread["elL.x"] = -0.6;
    tread["elR.x"] = -0.6;
    tread["thL.x"] = -0.6 + 0.45 * Math.sin(stroke);
    tread["thR.x"] = -0.6 - 0.45 * Math.sin(stroke);
    tread["knL.x"] = 1.0 + 0.5 * Math.cos(stroke);
    tread["knR.x"] = 1.0 - 0.5 * Math.cos(stroke);
    paddle["spin.x"] = 1.05;
    paddle["head.x"] = -0.95;
    paddle["torso.y"] = 0.15 * Math.sin(stroke * 0.5);
    for (const [sideKey, offset] of [
      ["L", 0],
      ["R", Math.PI],
    ] as [SideLR, number][]) {
      paddle[`sh${sideKey}.x`] = -2.0 + 0.8 * Math.sin(stroke + offset);
      paddle[`el${sideKey}.x`] = -1.0 + 0.6 * Math.cos(stroke + offset);
      paddle[`sh${sideKey}.z`] = 0.25;
      paddle[`th${sideKey}.x`] = 0.15 + 0.35 * Math.sin(stroke * 1.6 + offset);
      paddle[`kn${sideKey}.x`] = 0.35 + 0.3 * Math.cos(stroke * 1.6 + offset);
    }
    return mix(tread, paddle, moving);
  }
  mantlePose(progress: number) {
    void this.h;
    const pose = zero(),
      up = Math.min(1, progress * 1.6),
      over = Math.max(0, (progress - 0.5) * 2);
    pose["shL.x"] = -2.7 + 2.2 * up;
    pose["shR.x"] = -2.7 + 2.2 * up;
    pose["shL.z"] = 0.35;
    pose["shR.z"] = 0.35;
    pose["elL.x"] = -1.2 * up;
    pose["elR.x"] = -1.2 * up;
    pose["thL.x"] = -1.6 * over - 0.4;
    pose["knL.x"] = 1.9 * over + 0.4;
    pose["thR.x"] = 0.3 - 0.8 * over;
    pose["knR.x"] = 0.6 + 0.6 * over;
    pose["torso.x"] = 0.45 * up;
    pose["head.x"] = -0.3 + 0.3 * over;
    return pose;
  }
  apply(dt: number) {
    const { h: hero, current: pose } = this;
    hero.hips.rotation.set(pose["hips.x"], pose["hips.y"], pose["hips.z"]);
    hero.torso.rotation.set(pose["torso.x"], pose["torso.y"], pose["torso.z"]);
    hero.head.rotation.set(pose["head.x"], pose["head.y"], pose["head.z"]);
    hero.body.position.set(pose["body.x"], pose["body.y"], 0);
    hero.body.rotation.set(0, pose["body.ry"], pose["body.rz"]);
    hero.body.scale.set(
      1 + (1 - pose.sq) * 0.5,
      pose.sq,
      1 + (1 - pose.sq) * 0.5
    );
    hero.spin.rotation.x = pose["spin.x"];
    for (const [side, sideKey] of SIDES) {
      (hero[`sh${sideKey}`] as THREE.Group).rotation.set(
        pose[`sh${sideKey}.x`],
        side * pose[`sh${sideKey}.y`],
        side * pose[`sh${sideKey}.z`]
      );
      (hero[`el${sideKey}`] as THREE.Group).rotation.x = pose[`el${sideKey}.x`];
      (hero[`wr${sideKey}`] as THREE.Group).rotation.x = pose[`wr${sideKey}.x`];
      (hero[`th${sideKey}`] as THREE.Group).rotation.set(
        pose[`th${sideKey}.x`],
        0,
        side * pose[`th${sideKey}.z`]
      );
      (hero[`kn${sideKey}`] as THREE.Group).rotation.x = pose[`kn${sideKey}.x`];
      (hero[`ank${sideKey}`] as THREE.Group).rotation.x =
        pose[`ank${sideKey}.x`];
    }
    // the plume's root and the scabbard ride on springs (they lag the body, then settle)
    hero.root.updateMatrixWorld(true);
    const headPos = hero.head.getWorldPosition(new THREE.Vector3());
    if (this.first) {
      this.prevHead.copy(headPos);
      this.first = false;
    }
    const vel = headPos
      .clone()
      .sub(this.prevHead)
      .divideScalar(Math.max(dt, 1e-3));
    this.prevHead.copy(headPos);
    const acc = vel.clone().sub(this.headVel).divideScalar(Math.max(dt, 1e-3));
    this.headVel.copy(vel);
    acc.applyQuaternion(
      hero.head.getWorldQuaternion(new THREE.Quaternion()).invert()
    );
    const accX = clamp(acc.x, -40, 40),
      accZ = clamp(acc.z, -40, 40);
    this.capeVel.x +=
      (-160 * this.capeAccel.x - 12 * this.capeVel.x - accZ * 0.8) * dt;
    this.capeAccel.x += this.capeVel.x * dt;
    this.capeVel.y +=
      (-160 * this.capeAccel.y - 12 * this.capeVel.y + accX * 0.8) * dt;
    this.capeAccel.y += this.capeVel.y * dt;
    hero.hair.rotation.set(
      clamp(this.capeAccel.x, -0.3, 0.3),
      0,
      clamp(this.capeAccel.y, -0.3, 0.3)
    );
    this.scabbardVel.x +=
      (-70 * this.scabbardAccel.x - 5 * this.scabbardVel.x - accZ * 0.9) * dt;
    this.scabbardAccel.x += this.scabbardVel.x * dt;
    this.scabbardVel.y +=
      (-70 * this.scabbardAccel.y - 5 * this.scabbardVel.y + accX * 0.9) * dt;
    this.scabbardAccel.y += this.scabbardVel.y * dt;
    hero.pack.rotation.set(
      clamp(this.scabbardAccel.x, -0.5, 0.5) - pose["hips.x"],
      0,
      clamp(this.scabbardAccel.y, -0.5, 0.5) * 0.6 +
        Math.abs(pose["thL.x"]) * 0.22
    ); // swings out of the leg's way
  }
  face(dt: number, state: AnimState) {
    let expr = EXPR.neutral;
    if (state.down > 0) {
      expr = EXPR.blink;
    } else if (state.hurt > 0) {
      expr = EXPR.surprised;
    } else if (state.swim && state.dive) {
      expr = EXPR.determined;
    } else if (
      state.push ||
      state.attack ||
      state.dash >= 0 ||
      (state.mantle !== null && state.mantle >= 0)
    ) {
      expr = EXPR.effort;
    } else if (
      (!(state.grounded || state.swim) &&
        this.airTime > 0.9 &&
        state.vy < -4) ||
      state.surprise > 0
    ) {
      expr = EXPR.surprised;
    } else if (state.speed > 4.5 && state.grounded) {
      expr = EXPR.determined;
    }
    if (this.celebrate > 0) {
      expr = EXPR.joy;
    }
    if (this.forceExpr !== null) {
      expr = this.forceExpr;
    }
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.blinkT = 2.5 + Math.random() * 4;
    }
    if (
      this.blinkT < 0.12 &&
      (expr === EXPR.neutral || expr === EXPR.determined)
    ) {
      expr = EXPR.blink;
    }
    this.h.headMat.uniforms.uUvOff.value.set(
      ((expr % 2) * 64) / this.h.shape.ts,
      (-Math.floor(expr / 2) * 32) / this.h.shape.ts
    );
  }
}

// ---------- cloth: the scarf tails, the plume and the cloak ----------
const _tmpA = new THREE.Vector3(),
  _tmpB = new THREE.Vector3(),
  _side = new THREE.Vector3(),
  _delta = new THREE.Vector3(),
  _normal = new THREE.Vector3();
type Sphere = [THREE.Vector3, number];
interface ClothEnv {
  dt: number;
  windV: THREE.Vector3;
  keep: number;
  inWater: boolean;
  front: Sphere[];
  collide: (point: THREE.Vector3, list?: Sphere[]) => void;
}
export function updateScarf(
  hero: Hero,
  dt: number,
  time: number,
  groundY: number,
  inWater = false
) {
  hero.root.updateMatrixWorld(true);
  const bodies: Sphere[] = [
    [hero.torso.localToWorld(new THREE.Vector3(0, 0.2, -0.01)), 0.2],
    [hero.hips.localToWorld(new THREE.Vector3(0, -0.03, 0)), 0.19],
    [hero.head.localToWorld(new THREE.Vector3(0, 0.17, 0)), 0.175],
    [hero.thL.localToWorld(new THREE.Vector3(0, -0.2, 0)), 0.11],
    [hero.thR.localToWorld(new THREE.Vector3(0, -0.2, 0)), 0.11],
    [hero.knL.localToWorld(new THREE.Vector3(0, -0.12, 0)), 0.085],
    [hero.knR.localToWorld(new THREE.Vector3(0, -0.12, 0)), 0.085],
  ];
  const windV = new THREE.Vector3(
    Math.sin(time * 1.7) * 0.6 + 0.8,
    0,
    Math.cos(time * 1.1) * 0.5 - 0.4
  );
  const keep = inWater ? 0.85 : 0.97;
  // the scarf tails also lie over the breastplate, which sits proud of the torso sphere
  const front: Sphere[] = [
    ...bodies,
    [hero.torso.localToWorld(new THREE.Vector3(0, 0.22, 0.04)), 0.17],
  ];
  const collide = (point: THREE.Vector3, list: Sphere[] = bodies) => {
    for (const [center, radius] of list) {
      _delta.subVectors(point, center);
      const dist = _delta.length();
      if (dist < radius) {
        point.addScaledVector(_delta, (radius - dist) / (dist || 1));
      }
    }
    if (point.y < groundY + 0.02) {
      point.y = groundY + 0.02;
    }
  };
  const env: ClothEnv = { dt, windV, keep, inWater, front, collide };
  for (const tail of hero.tails) {
    updateTail(hero, tail, env);
  }
  updateCloak(hero, env);
}
function updateTail(hero: Hero, tail: RibbonCloth, env: ClothEnv) {
  const bone = hero[tail.bone],
    anchor = bone.localToWorld(_tmpA.copy(tail.anchor));
  if (!tail.init) {
    tail.pts.forEach((point, i) => {
      point
        .copy(anchor)
        .add(
          new THREE.Vector3(
            0,
            -i * tail.seg,
            (tail.bone === "hair" ? -0.03 : 0.02) * i
          )
        );
      tail.prev[i].copy(point);
    });
    tail.init = true;
  }
  tailVerlet(tail, env);
  tail.pts[0].copy(anchor);
  tail.prev[0].copy(anchor);
  const dirW =
    tail.dir && _normal.copy(tail.dir).transformDirection(bone.matrixWorld);
  for (let pass = 0; pass < 4; pass += 1) {
    // stiff hanks (the plume) keep their curve: each point is pulled toward where the segment before it points
    if (tail.stiff) {
      if (!dirW) {
        throw new Error(`stiff ribbon on ${tail.bone} has no dir`);
      }
      stiffPull(tail, dirW);
    }
    tailLinks(tail);
    for (let i = 1; i < tail.pts.length; i += 1) {
      env.collide(tail.pts[i], env.front);
    }
  }
  tailMesh(hero, tail);
}
function tailVerlet(
  tail: Pick<RibbonCloth, "pts" | "prev" | "grav" | "wind">,
  env: ClothEnv
) {
  const { dt, windV, keep, inWater } = env;
  for (let i = 1; i < tail.pts.length; i += 1) {
    const point = tail.pts[i],
      prev = tail.prev[i];
    _delta.subVectors(point, prev).multiplyScalar(keep);
    prev.copy(point);
    point
      .add(_delta)
      .addScaledVector(
        _tmpB
          .set(0, (inWater ? -1.5 : -9.8) * tail.grav, 0)
          .addScaledVector(windV, inWater ? 0 : tail.wind),
        dt * dt
      );
  }
}
function stiffPull(
  tail: Pick<RibbonCloth, "pts" | "seg" | "stiff">,
  dirW: THREE.Vector3Like
) {
  for (let i = 1; i < tail.pts.length; i += 1) {
    const a = tail.pts[i - 1],
      want =
        i === 1
          ? _tmpB.copy(dirW)
          : _tmpB.subVectors(a, tail.pts[i - 2]).normalize();
    _delta.copy(a).addScaledVector(want, tail.seg).sub(tail.pts[i]);
    tail.pts[i].addScaledVector(
      _delta,
      tail.stiff * (1 - (0.5 * i) / tail.pts.length)
    );
  }
}
function tailLinks(tail: Pick<RibbonCloth, "pts" | "seg">) {
  for (let i = 1; i < tail.pts.length; i += 1) {
    const a = tail.pts[i - 1],
      b = tail.pts[i];
    _delta.subVectors(b, a);
    const len = _delta.length() || 1e-6,
      stretch = (len - tail.seg) / len;
    if (i === 1) {
      b.addScaledVector(_delta, -stretch);
    } else {
      a.addScaledVector(_delta, stretch * 0.5);
      b.addScaledVector(_delta, -stretch * 0.5);
    }
  }
}
// the ribbon's quads, facing the way the knight faces
function tailMesh(
  hero: Pick<Hero, "torso">,
  tail: Pick<RibbonCloth, "geo" | "pts" | "w">
) {
  const positions = tail.geo.attributes.position.array,
    normals = tail.geo.attributes.normal.array;
  const fwd = hero.torso.getWorldDirection(new THREE.Vector3());
  for (let i = 0; i < tail.pts.length - 1; i += 1) {
    const a = tail.pts[i],
      b = tail.pts[i + 1];
    _delta.subVectors(b, a).normalize();
    _side.crossVectors(_delta, fwd);
    if (_side.lengthSq() < 1e-6) {
      _side.set(1, 0, 0);
    }
    _side.normalize().multiplyScalar(tail.w * 0.5 * (1 - i * 0.05));
    _normal.crossVectors(_side, _delta).normalize();
    const taper = (1 - (i + 1) * 0.05) / (1 - i * 0.05);
    positions.set(
      [
        a.x - _side.x,
        a.y - _side.y,
        a.z - _side.z,
        a.x + _side.x,
        a.y + _side.y,
        a.z + _side.z,
        b.x + _side.x * taper,
        b.y + _side.y * taper,
        b.z + _side.z * taper,
        a.x - _side.x,
        a.y - _side.y,
        a.z - _side.z,
        b.x + _side.x * taper,
        b.y + _side.y * taper,
        b.z + _side.z * taper,
        b.x - _side.x * taper,
        b.y - _side.y * taper,
        b.z - _side.z * taper,
      ],
      i * 18
    );
    for (let k = 0; k < 6; k += 1) {
      normals.set([_normal.x, _normal.y, _normal.z], i * 18 + k * 3);
    }
  }
  tail.geo.attributes.position.needsUpdate = true;
  tail.geo.attributes.normal.needsUpdate = true;
}
// the cloak: pinned across the back of the shoulders, under the pauldrons, falling to the backs of the knees
function cloakPin(
  hero: Pick<Hero, "torso">,
  cloak: Pick<GridCloth, "cols" | "width">,
  col: number
) {
  const u = (2 * col) / (cloak.cols - 1) - 1,
    x = (u * cloak.width) / 2,
    z = -0.135 - 0.04 * (1 - u * u);
  return hero.torso.localToWorld(_tmpA.set(x, 0.37, z)).clone();
}
function clothLink(
  a: THREE.Vector3,
  b: THREE.Vector3,
  restLen: number,
  weightA = 0.5
) {
  _delta.subVectors(b, a);
  const dist = _delta.length() || 1e-6,
    stretch = (dist - restLen) / dist;
  a.addScaledVector(_delta, stretch * weightA);
  b.addScaledVector(_delta, -stretch * (1 - weightA));
}
function updateCloak(hero: Pick<Hero, "cloak" | "torso">, env: ClothEnv) {
  const { collide } = env;
  const { cloak } = hero,
    { cols, rows } = cloak,
    idx = (row: number, col: number) => row * cols + col;
  if (!cloak.init) {
    cloakInit(hero, cloak);
  }
  cloakVerlet(cloak, env);
  for (let pass = 0; pass < 6; pass += 1) {
    for (let col = 0; col < cols; col += 1) {
      const pin = cloakPin(hero, cloak, col);
      cloak.pts[idx(0, col)].copy(pin);
      cloak.prev[idx(0, col)].copy(pin);
    }
    clothRelax(cloak);
    for (let row = 1; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        collide(cloak.pts[idx(row, col)]);
      }
    }
  }
  cloakMesh(cloak);
}
function cloakInit(hero: Pick<Hero, "torso">, cloak: GridCloth) {
  const { cols, rows, seg } = cloak;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const point = cloakPin(hero, cloak, col).add(
        new THREE.Vector3(0, -row * seg, -0.015 * row)
      );
      cloak.pts[row * cols + col].copy(point);
      cloak.prev[row * cols + col].copy(point);
    }
  }
  cloak.init = true;
}
function cloakVerlet(
  cloak: Pick<GridCloth, "pts" | "prev" | "cols" | "rows">,
  env: ClothEnv
) {
  const { dt, windV, keep, inWater } = env;
  const { cols, rows } = cloak;
  for (let row = 1; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const point = cloak.pts[row * cols + col],
        prev = cloak.prev[row * cols + col];
      _delta.subVectors(point, prev).multiplyScalar(keep);
      prev.copy(point);
      point
        .add(_delta)
        .addScaledVector(
          _tmpB
            .set(0, inWater ? -1.5 : -9.8, 0)
            .addScaledVector(windV, inWater ? 0 : 0.3),
          dt * dt
        );
    }
  }
}
// one pass over every link in the grid: down, across, and the two diagonals
function clothRelax(
  cloak: Pick<GridCloth, "width" | "pts" | "cols" | "rows" | "seg">
) {
  const { cols, rows, seg } = cloak;
  const idx = (row: number, col: number) => row * cols + col;
  const hseg = cloak.width / (cols - 1),
    diag = Math.hypot(hseg, seg);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const pinW = row === 0 ? 0 : 0.5;
      if (row + 1 < rows) {
        clothLink(
          cloak.pts[idx(row, col)],
          cloak.pts[idx(row + 1, col)],
          seg,
          pinW
        );
      }
      if (col + 1 < cols && row > 0) {
        clothLink(
          cloak.pts[idx(row, col)],
          cloak.pts[idx(row, col + 1)],
          hseg,
          0.5
        );
      }
      if (row + 1 < rows && col + 1 < cols) {
        clothLink(
          cloak.pts[idx(row, col)],
          cloak.pts[idx(row + 1, col + 1)],
          diag,
          pinW
        );
        clothLink(
          cloak.pts[idx(row, col + 1)],
          cloak.pts[idx(row + 1, col)],
          diag,
          pinW
        );
      }
    }
  }
}
function cloakMesh(cloak: Pick<GridCloth, "geo" | "pts" | "cols" | "rows">) {
  const { cols, rows } = cloak;
  const idx = (row: number, col: number) => row * cols + col;
  const positions = cloak.geo.attributes.position.array,
    normals = cloak.geo.attributes.normal.array,
    vertNormals = cloak.pts.map(() => new THREE.Vector3());
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const left = cloak.pts[idx(row, Math.max(0, col - 1))],
        right = cloak.pts[idx(row, Math.min(cols - 1, col + 1))],
        above = cloak.pts[idx(Math.max(0, row - 1), col)],
        below = cloak.pts[idx(Math.min(rows - 1, row + 1), col)];
      vertNormals[idx(row, col)]
        .crossVectors(
          _tmpA.subVectors(right, left),
          _tmpB.subVectors(below, above)
        )
        .normalize()
        .negate();
    }
  }
  let vert = 0;
  for (let row = 0; row < rows - 1; row += 1) {
    for (let col = 0; col < cols - 1; col += 1) {
      for (const [cornerRow, cornerCol] of [
        [row, col],
        [row, col + 1],
        [row + 1, col + 1],
        [row, col],
        [row + 1, col + 1],
        [row + 1, col],
      ]) {
        const point = cloak.pts[idx(cornerRow, cornerCol)],
          normal = vertNormals[idx(cornerRow, cornerCol)];
        positions[vert * 3] = point.x;
        positions[vert * 3 + 1] = point.y;
        positions[vert * 3 + 2] = point.z;
        normals[vert * 3] = normal.x;
        normals[vert * 3 + 1] = normal.y;
        normals[vert * 3 + 2] = normal.z;
        vert += 1;
      }
    }
  }
  cloak.geo.attributes.position.needsUpdate = true;
  cloak.geo.attributes.normal.needsUpdate = true;
}
