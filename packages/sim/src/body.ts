// Rigid-body plumbing shared by the movers, the props and the water: a
// body-local point turned into the world, a three.js quaternion handed to
// Rapier, and a kinematic body led along a scripted path.
import type * as RapierNS from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { Vec3 } from "@df/core/math/vec3.ts";

const _scratchQuat = new THREE.Quaternion(),
  _scratchVec = new THREE.Vector3();
/** a body-local point turned by the body's rotation (a shared scratch vector: copy it to keep it) */
export const rot = (quat: RapierNS.Rotation, point: number[]) =>
  _scratchVec
    .set(point[0], point[1], point[2])
    .applyQuaternion(_scratchQuat.set(quat.x, quat.y, quat.z, quat.w));

/** a quaternion's four numbers, as Rapier's setRotation takes them */
export const asRotation = (quat: Readonly<RapierNS.Rotation>) => ({
  x: quat.x,
  y: quat.y,
  z: quat.z,
  w: quat.w,
});

/** a kinematic body follows (x, y + lift, z) on the next physics step: its feet at pos, its centre `lift` above */
export function followAt(
  body: RapierNS.RigidBody,
  pos: Readonly<Vec3>,
  lift: number
): void {
  body.setNextKinematicTranslation({ x: pos.x, y: pos.y + lift, z: pos.z });
}
