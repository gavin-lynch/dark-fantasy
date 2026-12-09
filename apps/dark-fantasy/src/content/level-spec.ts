// Hollowmere's world spec: the data part of the level (see
// @df/runtime/world/world-spec.ts). The dusk's sun, the mere's water level, and where the
// knight wakes. The assembled structures live in buildLevel(); this is what
// the engine needs before any of that runs.
import { WATER_Y } from "./heights.ts";
import { SUN } from "./lights.ts";
import { atlasSpec } from "../presentation/painters/atlas.ts";
import type { WorldSpec } from "@df/runtime/world/world-spec.ts";

export const HOLLOWMERE: WorldSpec = {
  sun: SUN,
  grid: { originX: -72, originZ: -120, cell: 2, n: 92 }, // x -72..112, z -120..64
  waterY: WATER_Y,
  spawn: [1.9, 1.0, 8.0],
  spawnYaw: Math.PI,
  atlas: atlasSpec,
  atlasFile: "/apps/dark-fantasy/assets/textures/atlas.png", // tools/bake-textures.ts; absent
  // from the server, loadWorld paints the atlas itself, as it always did
  spritesFile: "/apps/dark-fantasy/assets/textures/manifest.json", // same bake, round two:
  // the enemy page, fish skins, the rune circle, the banner
  levelFiles: {
    // tools/bake-level.ts: the static layer, the world's data half, the
    // height grid. The engine takes these from the spec (roadmap item 21) —
    // absent, buildLevel assembles Hollowmere in code, byte-identical.
    glb: "/apps/dark-fantasy/assets/level/level.glb",
    json: "/apps/dark-fantasy/assets/level/level.json",
    heights: "/apps/dark-fantasy/assets/level/heights.bin",
  },
};
