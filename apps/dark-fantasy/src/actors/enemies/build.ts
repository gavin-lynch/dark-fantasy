// The foes' models: joints are Groups and each part a Mesh on its joint; the
// thrall, the brute and the bat on the runtime's joint rig.
import * as THREE from "three";
import type { Rng } from "@df/core/math/random.ts";
import { geo, WING_TRIS } from "./geo.ts";
import type { WalkerFoe, Rig, BatFoe } from "./types.ts";
import { jointRig } from "@df/runtime/rig/joints.ts";

type RigKit = ReturnType<typeof jointRig>;

// a walker's arms and legs: shoulder, elbow, wrist off the chest and hip, knee, ankle off the hips, left then right
interface LimbSpec {
  shoulder: [x: number, y: number];
  upper: THREE.BufferGeometry;
  elbow: number;
  fore: THREE.BufferGeometry;
  wrist: number;
  hand: THREE.BufferGeometry;
  hip: [x: number, y: number];
  thigh: THREE.BufferGeometry;
  knee: number;
  shin: THREE.BufferGeometry;
  ankle: number;
  foot: THREE.BufferGeometry;
}

function limbs(
  { joint, part }: Pick<RigKit, "joint" | "part">,
  solidMat: THREE.Material,
  spec: LimbSpec
) {
  for (const [tag, side] of [
    ["L", 1],
    ["R", -1],
  ] as [string, number][]) {
    joint(`sh${tag}`, "chest", side * spec.shoulder[0], spec.shoulder[1], 0);
    part(`sh${tag}`, spec.upper, solidMat);
    joint(`el${tag}`, `sh${tag}`, 0, spec.elbow, 0);
    part(`el${tag}`, spec.fore, solidMat);
    joint(`wr${tag}`, `el${tag}`, 0, spec.wrist, 0);
    part(`wr${tag}`, spec.hand, solidMat);
    joint(`th${tag}`, "hips", side * spec.hip[0], spec.hip[1], 0);
    part(`th${tag}`, spec.thigh, solidMat);
    joint(`kn${tag}`, `th${tag}`, 0, spec.knee, 0);
    part(`kn${tag}`, spec.shin, solidMat);
    joint(`ft${tag}`, `kn${tag}`, 0, spec.ankle, 0);
    part(`ft${tag}`, spec.foot, solidMat);
  }
}

// ---- models: joints are Groups; each part is a Mesh on its joint ----
export function thrallModel(foe: WalkerFoe, rand: Rng): Rig {
  const geos = geo(),
    solidMat = foe.mat,
    thinMat = foe.thin,
    { eyeMat } = foe,
    { root, J: joints, parts, joint, part } = jointRig();
  joint("hips", "body", 0, 0.92, 0);
  part("hips", geos.pelvis, solidMat);
  part("hips", geos.rag, thinMat);
  joint("spine", "hips", 0, 0.05, -0.01);
  part("spine", geos.spine, solidMat);
  joint("chest", "spine", 0, 0.2, 0);
  part("chest", geos.ribs, thinMat);
  part("chest", geos.collar, solidMat);
  joint("neck", "chest", 0, 0.36, 0.01);
  part("neck", geos.neck, solidMat);
  joint("head", "neck", 0, 0.07, 0.01);
  joints.head.scale.setScalar(1.22);
  part("head", geos.cranium, solidMat);
  part("head", geos.face, solidMat);
  for (const side of [-1, 1]) {
    part("head", geos.eye, eyeMat, side * 0.034, 0.112, 0.128);
  }
  if (foe.o.shroud ?? rand() < 0.6) {
    joint("cape", "chest", 0, 0.35, -0.08);
    part("cape", geos.shroud, thinMat);
  }
  if (foe.o.helm ?? rand() < 0.45) {
    part("head", geos.helm, solidMat);
  }
  joint("jaw", "head", 0, 0.03, 0.02);
  part("jaw", geos.jaw, solidMat);
  limbs({ joint, part }, solidMat, {
    shoulder: [0.21, 0.33],
    upper: geos.upper,
    elbow: -0.3,
    fore: geos.fore,
    wrist: -0.28,
    hand: geos.hand,
    hip: [0.1, -0.03],
    thigh: geos.thigh,
    knee: -0.42,
    shin: geos.shin,
    ankle: -0.43,
    foot: geos.foot,
  });
  joint("blade", "wrR", 0, -0.08, 0.01);
  joints.blade.rotation.x = 1.15;
  part("blade", geos.sword, solidMat); // held point-forward, a little down
  if (foe.o.shield ?? rand() < 0.4) {
    part("wrL", geos.buckler, solidMat, 0.06, -0.08, 0.02);
  }
  return { root, J: joints, parts };
}

export function bruteModel(foe: WalkerFoe, _r: Rng): Rig {
  const geos = geo(),
    solidMat = foe.mat,
    thinMat = foe.thin,
    { eyeMat } = foe,
    { root, J: joints, parts, joint, part } = jointRig();
  joint("hips", "body", 0, 1.24, 0);
  part("hips", geos.bPelvis, solidMat);
  part("hips", geos.bLoin, thinMat);
  joint("spine", "hips", 0, 0.12, 0);
  part("spine", geos.bBelly, solidMat);
  joint("chest", "spine", 0, 0.24, 0.02);
  part("chest", geos.bTorso, solidMat);
  for (const side of [-1, 1]) {
    const pauldron = part("chest", geos.bPaul, solidMat, side * 0.46, 0.64, 0);
    pauldron.rotation.z = -side * 0.35;
  }
  joint("neck", "chest", 0, 0.68, 0.16);
  joint("head", "neck", 0, 0.02, 0.02);
  part("head", geos.bHead, solidMat);
  part("head", geos.bSlit, eyeMat, 0, 0.16, 0.162);
  for (const side of [-1, 1]) {
    const horn = part("head", geos.bHorn, solidMat, side * 0.14, 0.2, 0);
    horn.rotation.set(-0.3, 0, -side * 0.9);
  }
  joint("jaw", "head", 0, 0, 0);
  limbs({ joint, part }, solidMat, {
    shoulder: [0.5, 0.58],
    upper: geos.bUpper,
    elbow: -0.5,
    fore: geos.bFore,
    wrist: -0.48,
    hand: geos.bHand,
    hip: [0.2, -0.08],
    thigh: geos.bThigh,
    knee: -0.52,
    shin: geos.bShin,
    ankle: -0.55,
    foot: geos.bFoot,
  });
  joint("blade", "wrR", 0, -0.1, 0.02);
  joints.blade.rotation.x = 0.55;
  part("blade", geos.maul, solidMat);
  return { root, J: joints, parts };
}

export function batModel(foe: BatFoe, _r: Rng): Rig {
  const geos = geo(),
    solidMat = foe.mat,
    thinMat = foe.thin,
    { eyeMat } = foe,
    { root, J: joints, parts, joint, part } = jointRig();
  joints.body.scale.setScalar(1.3);
  joint("torso", "body", 0, 0, 0);
  part("torso", geos.batBody, solidMat);
  joint("head", "torso", 0, 0.035, 0.2);
  part("head", geos.batHead, solidMat);
  part("head", geos.batSnout, solidMat);
  part("head", geos.batEars, thinMat);
  for (const side of [-1, 1]) {
    part("head", geos.batEye, eyeMat, side * 0.04, 0.03, 0.078);
  }
  joint("jaw", "head", 0, -0.02, 0.06);
  part("jaw", geos.batJaw, solidMat);
  for (const [tag, side] of [
    ["L", 1],
    ["R", -1],
  ] as [string, number][]) {
    joint(`leg${tag}`, "torso", side * 0.045, -0.06, -0.15);
    part(`leg${tag}`, geos.batLeg, solidMat);
  }
  joint("tail", "torso", 0, -0.03, -0.2);
  part("tail", geos.batTail, thinMat);
  // the wings: rebuilt every frame from the frame of bones (see wing())
  foe.wings = [1, -1].map((side) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 9), 3)
    );
    geometry.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 6), 2)
    );
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 9), 3)
    );
    const wingMesh = part("torso", geometry, thinMat);
    wingMesh.frustumCulled = false;
    return { sd: side, g: geometry };
  });
  foe.wp = { a: 0.4, ao: 0.4, fold: 0.2, sweep: 0 };
  return { root, J: joints, parts };
}
