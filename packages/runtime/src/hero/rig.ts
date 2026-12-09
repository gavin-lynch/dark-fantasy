// The hero rig: assembles a HeroShape (bones, mesh, painted pages) into a
// scene object with one-bone CPU skinning, and hangs its animation (anim.ts)
// and cloth (cloth.ts) on it. CONTENT lives in the game:
// apps/dark-fantasy/src/actors/player/knight.ts is the knight; this is the generic
// machinery any such definition rides.

import type { Mat } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import * as THREE from "three";
import type { HeroClips } from "@df/core/hero/channels.ts";
import { HeroAnim } from "./anim.ts";
import type {
  GridCloth,
  GridOptions,
  RibbonCloth,
  RibbonOptions,
} from "./cloth.ts";
import { makeCloth, makeRibbon } from "./cloth.ts";

export type Tuple3 = [number, number, number];
export type BoneDef = [string, number, Tuple3];
/** the biped skeleton the Hero's bones and the pose keys name: [name, parent index, offset from the parent],
 * in the rest pose with the feet at 0, facing +z, x > 0 the left; a HeroShape may bring its own proportions */
export const BIPED_BONES: BoneDef[] = [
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
export const BIPED_INDEX: Record<string, number> = Object.fromEntries(
  BIPED_BONES.map((b, i) => [b[0], i])
);
/** a skinned mesh's raw data: p positions, uv, b the bone per vertex, s the smoothing group per vertex (0 = flat) */
export interface HeroMesh {
  p: number[];
  uv: number[];
  b: number[];
  s: number[];
}

export interface Skinned {
  bi: Uint8Array;
  bones: THREE.Object3D[];
  groups: number[][];
  local: Float32Array;
  mats: THREE.Matrix4[];
  mesh: THREE.Mesh;
  n: number;
  update: (rootInv: THREE.Matrix4) => void;
}

export interface Hero {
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
export type HeroRig = Omit<Hero, "anim">;
export type HeroBones = Pick<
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

/** one ribbon of cloth off a bone, on the body page or on the head page with its clear cut-outs (a plume) */
export interface HeroTail extends Omit<RibbonOptions, "ts"> {
  page: "body" | "head";
}
/** a hero's cloth: its ribbons (scarf tails, a plume), made in this order, and its cloak */
export interface HeroCloth {
  tails: HeroTail[];
  cloak: Omit<GridOptions, "ts">;
}
/** a biped's two scarf tails off the collar, a long one and a short one, cut
 * from the body page's region `reg` */
export const bipedScarf = (reg: number[]): HeroTail[] => [
  {
    page: "body",
    bone: "torso",
    anchor: [0.075, 0.44, 0.12],
    n: 4,
    seg: 0.072,
    w: 0.08,
    reg,
  },
  {
    page: "body",
    bone: "torso",
    anchor: [0.1, 0.43, 0.105],
    n: 3,
    seg: 0.07,
    w: 0.068,
    reg,
  },
];
/** a biped's cloak down the back, from the body page's region `reg` */
export const bipedCloak = (reg: number[]): HeroCloth["cloak"] => ({
  cols: 7,
  rows: 9,
  width: 0.44,
  seg: 0.1,
  reg,
});
/** A hero's whole CONTENT, injected: the rig machinery assembles any shape
 * satisfying this contract (the knight's definition lives in the game at
 * apps/dark-fantasy/src/actors/player/knight.ts). Bone names are the pose-key contract the animation
 * rides: hips/torso/head/spin plus L/R limbs (th/kn/ank/sh/el/hand). The
 * cloth hangs where the shape says, from regions of its own pages. */
export interface HeroShape {
  ts: number;
  bones: BoneDef[];
  cloth: HeroCloth;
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
): Hero {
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
  const tails = shape.cloth.tails.map(({ page, ...tail }) =>
    makeRibbon(scene, page === "head" ? plumeMat : scarfMat, {
      ...tail,
      ts: shape.ts,
    })
  );
  const cloakMat = mat({
    map: SHARED.body,
    amb,
    sunK,
    side: THREE.DoubleSide,
    alphaTest: 0.5,
  });
  const cloak = makeCloth(scene, cloakMat, {
    ...shape.cloth.cloak,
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
