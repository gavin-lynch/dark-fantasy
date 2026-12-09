// Boot a world from its spec: the collision world with its sun and water
// level, and the texture atlas — loaded from the baked file when the spec
// names one and painting it here otherwise. The game's buildLevel() compiles
// its content (terrain, structures, lights, rooms) on top of what this
// returns.
import type * as THREE from "three";
import { World } from "@df/sim/world.ts";
import {
  layoutAtlas,
  loadBakedAtlas,
  loadBakedSprites,
  makeAtlas,
} from "@df/render/texture/textures.ts";
import type { WorldSpec } from "./world-spec.ts";

export async function loadWorld(spec: WorldSpec) {
  const world = new World(spec.sun, spec.grid);
  world.waterY = spec.waterY ?? 0;
  let atlas: THREE.Texture | null = null;
  if (spec.spritesFile) {
    // every sprite the manifest lists, loaded; unserved means sites paint
    await loadBakedSprites(spec.spritesFile);
  }
  if (spec.atlasFile) {
    try {
      atlas = await loadBakedAtlas(spec.atlasFile);
    } catch {
      atlas = null; // no bake served: paint it the old way below
    }
  }
  if (atlas) {
    layoutAtlas(spec.atlas()); // the UVs still need the tile layout
  } else {
    atlas = makeAtlas(spec.atlas());
  }
  return { world, atlas };
}
