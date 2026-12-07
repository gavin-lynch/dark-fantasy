// The compiled level's data half (tools/bake-level.ts): level.json and
// heights.bin booted straight into a collision World, with the content
// graph passed through for the game's data boot. The meshes load beside
// it (load-compiled.ts).
import type { LevelContent, LevelFiles } from "@df/core/world/data.ts";
import { World } from "./world.ts";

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
    const [resp, heightsResp] = await Promise.all([
      fetch(files.json),
      fetch(files.heights),
    ]);
    if (!(resp.ok && heightsResp.ok)) {
      return null;
    }
    const state = await resp.json();
    const world = new World(state.sun);
    world.waterY = state.waterY ?? 0;
    world.cell = state.cell;
    world.n = state.n;
    world.originX = state.originX;
    world.originZ = state.originZ;
    world.boxes = state.boxes;
    world.casters = state.casters;
    world.cylinders = state.cylinders;
    world.spheres = state.spheres;
    world.orientedBoxes = state.orientedBoxes;
    world.rooms = state.rooms;
    world.lights = state.lights;
    world.heights = new Float32Array(await heightsResp.arrayBuffer());
    return {
      W: world,
      content: (state.content ?? {}) as LevelContent,
      regions: state.regions ?? [],
    };
  } catch {
    return null;
  }
}
