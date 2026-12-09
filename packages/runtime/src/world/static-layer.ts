// The static layer: the level's meshes that never move, kept by name (the
// export files them under those names, and a served bake hands them back
// under the same ones). Either they come from the files whole, or each
// builder is lit by the bake and set down static; a flat-lit part (water,
// which takes no shadows) gets one grey instead, and a late part (anything
// see-through) its render order.
import * as THREE from "three";
import type { BakeLight, BakeWorld } from "@df/render/bake/bake.ts";
import { bakedMesh } from "@df/render/bake/bake.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { MatMesh, Mat } from "@df/render/material/material.ts";

export interface StaticPart {
  name: string;
  builder: Builder;
  material: Mat;
  /** a flat vertex grey in place of the bake */
  flat?: number;
  renderOrder?: number;
}

/** the served meshes, into the scene and the record under their own names */
export function fileLayer(
  scene: THREE.Object3D,
  files: Record<string, MatMesh>,
  meshes: Record<string, MatMesh>
): void {
  for (const [name, mesh] of Object.entries(files)) {
    scene.add(mesh);
    meshes[name] = mesh;
  }
}

/** each part lit by the bake (or flat) and set down static, in order */
export function bakeLayer(
  scene: THREE.Object3D,
  parts: readonly StaticPart[],
  world: BakeWorld,
  light: BakeLight,
  sun: THREE.Vector3,
  meshes: Record<string, MatMesh>
): void {
  for (const { name, builder, material, flat, renderOrder } of parts) {
    let mesh: MatMesh;
    if (flat === undefined) {
      mesh = bakedMesh(builder, world, light, sun, material);
    } else {
      const colors = new Float32Array(builder.positions.length).fill(flat);
      mesh = new THREE.Mesh(builder.geometry({ colors }), material);
      mesh.matrixAutoUpdate = false;
    }
    if (renderOrder !== undefined) {
      mesh.renderOrder = renderOrder;
    }
    scene.add(mesh);
    meshes[name] = mesh;
  }
}
