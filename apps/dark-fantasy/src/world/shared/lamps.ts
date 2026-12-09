// Lights you can place: a lantern's glass and frame, a lamp post with its pool of light, and an
// iron brazier whose fire is a flame spot.
import type { Builder, PrismOpts } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";
import type { FireSpot } from "./types.ts";
import { pushLight } from "@df/runtime/rooms/kit.ts";

// a lantern's glass: four glowing panes turned to the diagonals, open at the top
export function lanternGlass(
  builder: Pick<Builder, "prism">,
  x: number,
  z: number,
  y0: number,
  y1: number,
  radius0: number,
  radius1: number,
  extra: PrismOpts = {}
) {
  builder.prism(x, z, y0, y1, radius0, radius1, 4, {
    tile: "lamp",
    a0: Math.PI / 4,
    top: false,
    hint: { mode: 2, k: 1.3 },
    ...extra,
  });
}

// an iron lantern post; its light is baked into the ground round it
export function lamp(
  builder: Builder,
  world: World,
  x: number,
  z: number,
  groundY = world.H(x, z)
) {
  builder.prism(x, z, groundY, groundY + 0.3, 0.22, 0.18, 6, { tile: "iron" });
  builder.prism(x, z, groundY + 0.3, groundY + 3.0, 0.07, 0.06, 5, {
    tile: "iron",
    top: false,
  });
  lanternGlass(builder, x, z, groundY + 3.0, groundY + 3.45, 0.2, 0.24, {
    uRep: 4,
    vRep: 1,
    hint: { mode: 2, k: 1.25 },
  });
  builder.prism(x, z, groundY + 3.45, groundY + 3.75, 0.32, 0.02, 4, {
    tile: "iron",
    a0: Math.PI / 4,
  });
  world.cyl(x, z, 0.2, groundY, groundY + 3.8);
  pushLight(world.lights, [x, groundY + 3.2, z], "#ffb060", 1.4, 8.5);
}

// an iron brazier with a fire in it
export function brazier(
  builder: Builder,
  world: World,
  fires: FireSpot[],
  x: number,
  y: number,
  z: number,
  scale = 1,
  /** where its light goes; null: the caller lights it */
  lights: Parameters<typeof pushLight>[0] | null = world.lights
) {
  builder.prism(x, z, y, y + 0.95 * scale, 0.09, 0.07, 4, {
    tile: "iron",
    top: false,
  });
  builder.prism(x, z, y, y + 0.12, 0.35 * scale, 0.3 * scale, 6, {
    tile: "iron",
  });
  builder.prism(
    x,
    z,
    y + 0.9 * scale,
    y + 1.25 * scale,
    0.22 * scale,
    0.46 * scale,
    6,
    {
      tile: "iron",
      capTile: "iron",
    }
  );
  fires.push({
    p: [x, y + 1.1 * scale, z],
    w: 0.85 * scale,
    h: 0.95 * scale,
    dir: [0, 0, 1],
  });
  world.cyl(x, z, 0.42 * scale, y, y + 1.25 * scale);
  if (lights) {
    pushLight(lights, [x, y + 1.8 * scale, z], "#ff8a3a", 1.7, 8.5);
  }
}
