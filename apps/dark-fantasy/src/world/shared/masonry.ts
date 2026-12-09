// Castle masonry: the castle stone tile set and the deco blocks set into walls and towers.
import type { Builder } from "@df/render/mesh/builder.ts";

// the castle's dressed stone: walls in the castle tile, their tops in the paler top course
export const CASTLE_STONE = { side: "castle", top: "castleTop" };

// stone deco blocks (castle masonry) set into a wall or tower, one per face
export function deco2(
  builder: Builder,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  scale = 2
) {
  builder.box(x0, y0, z0, x1, y1, z1, {
    tiles: { ...CASTLE_STONE, bottom: "castle" },
    scale,
  });
}
