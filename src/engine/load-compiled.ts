// Boot the static layer from the compiled files (tools/bake-level.ts):
// the six builder meshes come off level.glb, their MatOpts restored from
// the material extras — materials shared by identity exactly as the code
// shares them, so a tween on one reaches every mesh that holds it. The
// collision world still builds in code, because the same builder calls
// also carry the dynamic content (doors, props, flames); the day
// level.ts splits static from dynamic, parseWorldState is what boots the
// world from its own files instead — the format is already loadable.
import type * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mat, renameAuthoredSlots } from "./ps1.ts";
import type { MatOpts } from "./ps1.ts";
import { World } from "./world.ts";

/** The static layer, or null when no compiled level is served (then the
 * game builds it in code, as it always did). */
export async function loadCompiledMeshes(
  atlas: THREE.Texture
): Promise<Record<string, THREE.Mesh> | null> {
  try {
    const resp = await fetch("/assets/level/level.glb");
    if (!resp.ok) {
      return null;
    }
    const gltf = await new GLTFLoader().parseAsync(
      await resp.arrayBuffer(),
      ""
    );
    const meshes: Record<string, THREE.Mesh> = {};
    const rebuilt = new Map<THREE.Material, THREE.ShaderMaterial>();
    gltf.scene.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) {
        return;
      }
      const mesh = child as THREE.Mesh;
      const src = mesh.material as THREE.MeshStandardMaterial;
      let m = rebuilt.get(src);
      if (!m) {
        // the MatOpts the exporter filed in the material extras; a file
        // without them (a third-party glb) gets the plain defaults —
        // spreading undefined is spreading nothing
        const o = src.userData.psx as MatOpts;
        m = mat({ ...o, map: atlas });
        rebuilt.set(src, m);
      }
      mesh.material = m;
      renameAuthoredSlots(mesh.geometry);
      const ro = mesh.userData.renderOrder as number | undefined;
      mesh.renderOrder = ro ?? 0;
      meshes[mesh.name] = mesh;
    });
    return meshes;
  } catch {
    return null; // 404, a torn file, a parse hiccup: build in code instead
  }
}

/** The world's data half from its own files — collision primitives, rooms
 * with doors, lights, and the height grid. Game boot does not need it (the
 * builders still run for the dynamic content); it is what makes the format
 * a level format: anything can boot Hollowmere's ground without the code
 * that authored it. */
export async function parseWorldState(): Promise<World | null> {
  try {
    const [resp, hb] = await Promise.all([
      fetch("/assets/level/level.json"),
      fetch("/assets/level/heights.bin"),
    ]);
    if (!(resp.ok && hb.ok)) {
      return null;
    }
    const state = await resp.json();
    const W = new World(state.sun);
    W.waterY = state.waterY ?? 0;
    W.cell = state.cell;
    W.n = state.n;
    W.originX = state.originX;
    W.originZ = state.originZ;
    W.boxes = state.boxes;
    W.casters = state.casters;
    W.cylinders = state.cylinders;
    W.spheres = state.spheres;
    W.orientedBoxes = state.orientedBoxes;
    W.rooms = state.rooms;
    W.lights = state.lights;
    W.heights = new Float32Array(await hb.arrayBuffer());
    return W;
  } catch {
    return null;
  }
}
