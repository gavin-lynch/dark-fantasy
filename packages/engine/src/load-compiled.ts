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
import type { Mat, MatMesh, MatOpts } from "./ps1.ts";
import { World } from "./world.ts";

/** Where the game's compiled level files are served (tools/bake-level.ts
 * writes the trio into one directory). The engine never names them — like
 * atlasFile, the spec injects the URLs and a game without a bake simply
 * omits this and boots built-in-code, as it always did. */
export interface LevelFiles {
  glb: string;
  json: string;
  heights: string;
}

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
      meshes[mesh.name] = mesh as MatMesh;
    });
    return meshes;
  } catch {
    return null; // 404, a torn file, a parse hiccup: build in code instead
  }
}

/** The content graph the bake files alongside the world (roadmap 3c):
 * the build passes' pure-data output — placements and anchors, nothing
 * with behaviour. The engine passes it through uninterpreted; the game's
 * data boot reads it. Absent (an older bake) means every key undefined
 * and the data boot simply declines. */
export interface LevelContent {
  fires?: {
    p: number[];
    dir?: number[] | false | null;
    w?: number;
    h?: number;
  }[];
  props?: Record<string, unknown>[];
  trees?: { variant: string; x: number; z: number; s: number }[];
  chimneys?: number[][];
  signs?: { pivot: number[]; tile: string }[];
  gemSpots?: number[][];
  hub?: number[];
  npcSpots?: Record<string, { pos: number[]; yaw: number }>;
  bell?: number[];
}

/** The world's data half from its own files — collision primitives, rooms
 * with doors, lights, the height grid, and the content graph. Game boot
 * takes it up (roadmap 3c's data path); it is also what makes the format a
 * level format: anything can boot a compiled ground without the code
 * that authored it. */
export async function parseWorldState(files?: LevelFiles): Promise<{
  W: World;
  content: LevelContent;
  regions: unknown[];
} | null> {
  if (!files) {
    return null;
  }
  try {
    const [resp, hb] = await Promise.all([
      fetch(files.json),
      fetch(files.heights),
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
    return {
      W,
      content: (state.content ?? {}) as LevelContent,
      regions: state.regions ?? [],
    };
  } catch {
    return null;
  }
}
