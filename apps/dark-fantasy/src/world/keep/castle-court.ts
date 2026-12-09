// The keep's courtyard: the well, braziers, the cart and hay, a weapon rack,
// a training dummy, and the stone knights either side of the keep door.
import type { CastleBase } from "./castle.ts";
import { solidBox } from "@df/runtime/world/solid.ts";
import { add } from "@df/core/math/vec3.ts";
import { KEEP_Y } from "../../content/heights.ts";
import { brazier } from "../shared/lamps.ts";
import { cart, statue } from "../shared/furniture.ts";
import { rbox } from "@df/render/mesh/shapes.ts";
import { ringAngle } from "@df/core/math/ring.ts";

export function cCourt(c: CastleBase) {
  const { builder, fires, world } = c;

  // --- the courtyard: a well, braziers, a cart, hay, a weapon rack, a training dummy, statues ---
  const wellX = -9,
    wellZ = -75;
  builder.prism(wellX, wellZ, KEEP_Y - 0.3, KEEP_Y + 0.8, 1.0, 1.0, 8, {
    tile: "stone",
    top: false,
  });
  for (let k = 0; k < 8; k += 1) {
    const startAngle = ringAngle(k, 8),
      endAngle = ringAngle(k, 8, 1),
      rimPoint = (angle: number, radius: number) => [
        wellX + Math.cos(angle) * radius,
        KEEP_Y + 0.8,
        wellZ + Math.sin(angle) * radius,
      ];
    builder.patch(
      rimPoint(startAngle, 1.0),
      rimPoint(endAngle, 1.0),
      rimPoint(endAngle, 0.72),
      rimPoint(startAngle, 0.72),
      {
        tile: "stone",
        nu: 1,
        nv: 1,
        uRep: 1,
        vRep: 0.2,
        want: [0, 1, 0],
      }
    );
    const inner0 = rimPoint(startAngle, 0.72),
      inner1 = rimPoint(endAngle, 0.72);
    builder.patch(
      add(inner0, [0, -1.0, 0]),
      add(inner1, [0, -1.0, 0]),
      inner1,
      inner0,
      {
        tile: "stone",
        nu: 1,
        nv: 1,
        uRep: 0.6,
        vRep: 0.5,
        want: [
          -Math.cos((startAngle + endAngle) / 2),
          0,
          -Math.sin((startAngle + endAngle) / 2),
        ],
      }
    );
  }
  builder.prism(wellX, wellZ, KEEP_Y - 0.25, KEEP_Y - 0.2, 0.72, 0.72, 8, {
    tile: "water",
    hint: { k: 0.5 },
  });
  for (const side of [-1, 1]) {
    builder.box(
      wellX + side * 0.9 - 0.08,
      KEEP_Y + 0.8,
      wellZ - 0.08,
      wellX + side * 0.9 + 0.08,
      KEEP_Y + 2.6,
      wellZ + 0.08,
      { tile: "wood" }
    );
    world.cyl(wellX + side * 0.9, wellZ, 0.1, KEEP_Y + 0.8, KEEP_Y + 2.6);
  }
  builder.box(
    wellX - 1.05,
    KEEP_Y + 2.5,
    wellZ - 0.07,
    wellX + 1.05,
    KEEP_Y + 2.66,
    wellZ + 0.07,
    {
      tile: "wood",
    }
  );
  builder.prism(wellX + 0.3, wellZ, KEEP_Y + 1.9, KEEP_Y + 2.3, 0.18, 0.2, 6, {
    tile: "barrel",
  });
  world.cyl(wellX, wellZ, 1.0, KEEP_Y - 0.3, KEEP_Y + 0.8, {
    ri: 0.72,
    innerTop: KEEP_Y - 0.2,
  });
  for (const side of [-1, 1]) {
    brazier(builder, world, fires, side * 9.5, KEEP_Y, -79, 1.0);
  }
  cart(builder, world, 9.5, -73, KEEP_Y);
  for (const [x, z, height] of [
    [14.6, -74.2, 0.8],
    [14.6, -75.4, 0.8],
    [14.6, -74.8, 1.6],
    [16.2, -74.6, 0.8],
  ]) {
    solidBox(
      builder,
      world,
      x - 0.6,
      KEEP_Y + height - 0.8,
      z - 0.45,
      x + 0.6,
      KEEP_Y + height,
      z + 0.45,
      { tile: "hay", skip: ["bottom"] }
    );
  }
  // a weapon rack and a straw training dummy
  {
    const rackX = 6.5,
      rackZ = -78.5;
    builder.box(
      rackX - 1.2,
      KEEP_Y,
      rackZ - 0.1,
      rackX - 1.05,
      KEEP_Y + 1.6,
      rackZ + 0.1,
      {
        tile: "wood",
      }
    );
    builder.box(
      rackX + 1.05,
      KEEP_Y,
      rackZ - 0.1,
      rackX + 1.2,
      KEEP_Y + 1.6,
      rackZ + 0.1,
      {
        tile: "wood",
      }
    );
    builder.box(
      rackX - 1.2,
      KEEP_Y + 1.4,
      rackZ - 0.08,
      rackX + 1.2,
      KEEP_Y + 1.55,
      rackZ + 0.08,
      {
        tile: "wood",
      }
    );
    for (let i = 0; i < 5; i += 1) {
      const spearX = rackX - 0.85 + i * 0.42;
      rbox(
        builder,
        [spearX, KEEP_Y + 1.25, rackZ + 0.12],
        [0.03, 1.2, 0.03],
        [0.12, 0, 0],
        {
          tile: "wood",
        }
      );
      builder.prism(
        spearX,
        rackZ + 0.26,
        KEEP_Y + 2.35,
        KEEP_Y + 2.6,
        0.06,
        0.0,
        4,
        {
          tile: "iron",
        }
      );
    }
    world.box(
      rackX - 1.2,
      KEEP_Y,
      rackZ - 0.3,
      rackX + 1.2,
      KEEP_Y + 1.6,
      rackZ + 0.3
    );
  }
  {
    const x = 3.5,
      z = -76;
    builder.prism(x, z, KEEP_Y, KEEP_Y + 1.9, 0.07, 0.07, 5, {
      tile: "wood",
    });
    builder.prism(x, z, KEEP_Y + 0.8, KEEP_Y + 1.6, 0.3, 0.26, 6, {
      tile: "sack",
    });
    builder.prism(x, z, KEEP_Y + 1.6, KEEP_Y + 1.95, 0.16, 0.14, 6, {
      tile: "sack",
    });
    rbox(builder, [x, KEEP_Y + 1.45, z], [0.7, 0.05, 0.05], [0, 0, 0], {
      tile: "wood",
    });
    world.cyl(x, z, 0.32, KEEP_Y, KEEP_Y + 1.9);
  }
  // stone knights either side of the keep door
  for (const side of [-1, 1]) {
    statue(builder, world, side * 4.9, KEEP_Y, -82.4);
  }
  // the bell's place
  return { wellX, wellZ };
}
