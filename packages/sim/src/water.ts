// The water's surface as the simulation sees it: the same waves the water's
// vertex shader makes, so things float on what is drawn — and buoyancy,
// sampled at points on a body against those waves.

import type * as RapierNS from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { GRAVITY } from "./rapier.ts";
import { ringAngle } from "@df/core/math/ring.ts";

/** level is the water's rest height, which the game decides (the mere's WATER_Y) */
export function waveY(x: number, z: number, t: number, level = 0) {
  return (
    level +
    (Math.sin(t * 1.3 + x * 0.55 + z * 0.35) +
      Math.sin(t * 0.9 - x * 0.23 + z * 0.71) * 0.6) *
      0.06
  );
}

/** buoyancy sample points (body-local), lift strength and the depth for full lift */
export interface FloatSpec {
  pts: number[][];
  k: number;
  h: number;
}

const _scratchQuat = new THREE.Quaternion(),
  _scratchVec = new THREE.Vector3();
/** a body-local point turned by the body's rotation (a shared scratch vector: copy it to keep it) */
export const rot = (quat: RapierNS.Rotation, point: number[]) =>
  _scratchVec
    .set(point[0], point[1], point[2])
    .applyQuaternion(_scratchQuat.set(quat.x, quat.y, quat.z, quat.w));

/** push up at each sample point under the waves (resting at `level`), in
 * proportion to how deep it is; returns how many points were under */
export function buoy(
  body: RapierNS.RigidBody,
  spec: FloatSpec,
  dt: number,
  time: number,
  level = 0
) {
  const pos = body.translation(),
    rotation = body.rotation(),
    per = (spec.k * body.mass() * GRAVITY) / spec.pts.length;
  let sub = 0;
  for (const localPt of spec.pts) {
    const offset = rot(rotation, localPt);
    const worldX = offset.x + pos.x,
      worldY = offset.y + pos.y,
      worldZ = offset.z + pos.z;
    const depth = waveY(worldX, worldZ, time, level) - worldY;
    if (depth > 0) {
      body.applyImpulseAtPoint(
        { x: 0, y: per * Math.min(1, (depth / spec.h) * 2) * dt, z: 0 },
        { x: worldX, y: worldY, z: worldZ },
        true
      );
      sub += 1;
    }
  }
  return sub;
}

/** float points at a box's eight corners (pulled in a little) */
export function boxPoints(halfX: number, halfY: number, halfZ: number) {
  const points: number[][] = [];
  for (const x of [-halfX, halfX]) {
    for (const y of [-halfY, halfY]) {
      for (const z of [-halfZ, halfZ]) {
        points.push([x * 0.9, y * 0.9, z * 0.9]);
      }
    }
  }
  return points;
}

/** float points round a cylinder's two rims */
export function ringPoints(r: number, halfHeight: number, segments = 6) {
  const points: number[][] = [];
  for (const y of [-halfHeight, halfHeight]) {
    for (let k = 0; k < segments; k += 1) {
      const a = ringAngle(k, segments);
      points.push([Math.cos(a) * r * 0.85, y * 0.9, Math.sin(a) * r * 0.85]);
    }
  }
  return points;
}
