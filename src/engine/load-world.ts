// Boot a world from its spec: the collision world with its sun and water
// level, and the texture atlas. The game's buildLevel() compiles its content
// (terrain, structures, lights, rooms) on top of what this returns.
import { World } from "./world.ts";
import { makeAtlas } from "./textures.ts";
import type { WorldSpec } from "./world-spec.ts";

export function loadWorld(spec: WorldSpec) {
  const world = new World(spec.sun);
  world.waterY = spec.waterY ?? 0;
  const atlas = makeAtlas(spec.atlas());
  return { world, atlas };
}
