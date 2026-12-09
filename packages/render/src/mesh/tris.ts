// The plain-array sink: triangles built as flat xyz and uv lists (an index
// optional) become a geometry with three's computed normals. Unindexed,
// every face keeps its own normal — the era's faceted look.
import * as THREE from "three";

export function trisGeometry(
  positions: number[],
  uv: number[],
  index?: number[]
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (index) {
    geometry.setIndex(index);
  }
  geometry.computeVertexNormals();
  return geometry;
}
