// Boot the static layer from the compiled files (tools/bake-level.ts):
// the six builder meshes come off level.glb, their MatOpts restored from
// the material extras — materials shared by identity exactly as the code
// shares them, so a tween on one reaches every mesh that holds it. The
// world's data half (collision, rooms, lights, heights) loads beside it,
// in load-level.ts.
import type * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mat } from "../material/material.ts";
import { renameAuthoredSlots } from "../material/psx.ts";
import type { MatMesh } from "../material/material.ts";
import type { Mat } from "../material/material.ts";
import type { MatOpts } from "../material/material.ts";
import type { LevelFiles } from "@df/core/world/data.ts";

/** The static layer, or null when no compiled level is served (then the
 * game builds it in code, as it always did). */
export async function loadCompiledMeshes(
  atlas: THREE.Texture,
  files?: LevelFiles
): Promise<Record<string, MatMesh> | null> {
  if (!files) {
    return null;
  }
  try {
    const resp = await fetch(files.glb);
    if (!resp.ok) {
      return null;
    }
    const gltf = await new GLTFLoader().parseAsync(
      await resp.arrayBuffer(),
      ""
    );
    const meshes: Record<string, MatMesh> = {};
    const rebuilt = new Map<THREE.Material, Mat>();
    gltf.scene.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) {
        return;
      }
      const mesh = child as THREE.Mesh;
      const src = mesh.material as THREE.MeshStandardMaterial;
      let material = rebuilt.get(src);
      if (!material) {
        // the MatOpts the exporter filed in the material extras; a file
        // without them (a third-party glb) gets the plain defaults —
        // spreading undefined is spreading nothing
        const opts = src.userData.psx as MatOpts;
        material = mat({ ...opts, map: atlas });
        rebuilt.set(src, material);
      }
      mesh.material = material;
      renameAuthoredSlots(mesh.geometry);
      const order = mesh.userData.renderOrder as number | undefined;
      mesh.renderOrder = order ?? 0;
      meshes[mesh.name] = mesh as MatMesh;
    });
    return meshes;
  } catch {
    return null; // 404, a torn file, a parse hiccup: build in code instead
  }
}
