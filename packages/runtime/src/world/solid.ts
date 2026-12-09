// A solid: one box that is both seen and stood on — the mesh's box and the
// collision world's box from the same six numbers, so the two cannot drift
// apart. One bag of options carries both halves (the mesh's tiles, the
// collider's solid/cast/house). Where a collider is deliberately not the mesh
// (a padded post, one box round a cart), the title writes the two calls itself.
import type { BoxOpts, Builder } from "@df/render/mesh/builder.ts";
import type { World, WorldBoxOpts } from "@df/sim/world.ts";

export type SolidOpts = BoxOpts & WorldBoxOpts;

export function solidBox(
  mesh: Pick<Builder, "box">,
  world: Pick<World, "box">,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  opts: SolidOpts = {}
) {
  const { solid, cast, house, ...meshOpts } = opts;
  mesh.box(x0, y0, z0, x1, y1, z1, meshOpts);
  world.box(x0, y0, z0, x1, y1, z1, { solid, cast, house });
}

/** a solid-box maker with a run's shared options set once (the masonry's
 * tiles, scale, skip and house); each box may override any of them. No
 * collider at all is `{ solid: false, cast: false }`. */
export const solids =
  (
    mesh: Pick<Builder, "box">,
    world: Pick<World, "box">,
    defaults: SolidOpts
  ) =>
  (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    opts: SolidOpts = {}
  ) =>
    solidBox(mesh, world, x0, y0, z0, x1, y1, z1, { ...defaults, ...opts });
