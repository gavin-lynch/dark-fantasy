// The site a level's build passes work on: the four static builders (the lit
// level, the two-sided cards, the water, the decals), the collision world they
// write their solids into, and the seeded stream they draw from — in call
// order, which is why the passes run in the order level.ts calls them.
import type { Rng } from "@df/core/math/random.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";

export interface Site {
  level: Builder;
  twoSided: Builder;
  water: Builder;
  decals: Builder;
  world: World;
  rand: Rng;
}
