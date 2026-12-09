// Small scene-graph helpers shared by the hand-built set pieces.
import type * as THREE from "three";

/** set a mesh's position and hand it back, for building groups inline */
export const placeAt = <T extends THREE.Object3D>(
  mesh: T,
  x: number,
  y: number,
  z: number
) => {
  mesh.position.set(x, y, z);
  return mesh;
};
