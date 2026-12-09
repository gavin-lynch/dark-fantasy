// The world spec: the data the engine needs to boot a world, before any
// content-specific building happens. A game supplies one (see
// apps/dark-fantasy/src/content/level-spec.ts); loadWorld() (load-world.ts) turns it into the live world and
// atlas. What the structures ARE, where they stand, and how the level is
// assembled is content — the game-side buildLevel() compiles that on top of
// what this boots.

import type { AtlasSpec } from "@df/render/texture/textures.ts";
import type { HeightGrid, LevelFiles } from "@df/core/world/data.ts";

export interface WorldSpec {
  /** the sun's direction, for shadow queries and the light bake */
  sun: { x: number; y: number; z: number };
  /** the terrain grid's extents (the height field the level is built on) */
  grid: HeightGrid;
  /** the water's rest height (waves, splashes, fog; default 0) */
  waterY?: number;
  /** where the player starts, and which way they face (radians) */
  spawn: [number, number, number];
  spawnYaw: number;
  /** the painted tiles: the atlas to build (the game's presentation/painters) */
  atlas: () => AtlasSpec;
  /** the baked atlas file, if the game has one (tools/bake-textures.ts);
   * loadWorld prefers it and falls back to painting when it is not there */
  atlasFile?: string;
  /** the manifest of baked sprites (the same bake, round two); loadWorld
   * loads the names it lists so spriteTex sites read files instead of
   * painting — absent or unserved, every site paints as it always did */
  spritesFile?: string;
  /** the compiled level trio (tools/bake-level.ts); buildLevel loads its
   * static layer and data half from these URLs — absent, the level is
   * assembled in code from this spec, exactly as before the bake existed */
  levelFiles?: LevelFiles;
}
