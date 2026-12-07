// The lake's isles: Sword Isle, a colossal blade driven into a rock with runes glowing on it, and the
// ruined chapel on its islet with the broken causeway.
import * as THREE from "three";
import { Builder } from "@df/render/mesh/builder.ts";
import { rbox } from "../shared/structures.ts";
import type { FarCtx } from "./ctx.ts";
import { spire } from "./pieces.ts";

export function swordIsle(ctx: FarCtx) {
  const { landBuilder, rand } = ctx;
  // --- Sword Isle: a colossal blade driven into the rock, runes still burning down it ---
  const swRot = [0.06, 0.5, 0.2],
    swC = [-76, 17, 148];
  const bladeAt = rbox(landBuilder, swC, [1.7, 21, 0.45], swRot, {
    tile: "iron",
  });
  rbox(landBuilder, bladeAt(0, 22.1, 0), [9, 1.1, 1.3], swRot, {
    tile: "bronze",
  });
  rbox(landBuilder, bladeAt(0, 27.6, 0), [0.9, 4.4, 0.9], swRot, {
    tile: "wood",
  });
  rbox(landBuilder, bladeAt(0, 33.6, 0), [1.7, 1.6, 1.7], swRot, {
    tile: "bronze",
  });
  const runes = new Builder();
  for (let i = 0; i < 7; i += 1) {
    for (const side of [-1, 1]) {
      rbox(
        runes,
        bladeAt(i % 2 ? 0.3 : -0.3, -10 + i * 4.4, side * 0.48),
        [0.35 + (i % 3) * 0.12, 0.8, 0.05],
        swRot,
        { tile: "snow" }
      );
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const angle = rand() * 6.28,
      dist = 8 + rand() * 12;
    spire(
      landBuilder,
      -78 + Math.cos(angle) * dist,
      150 + Math.sin(angle) * dist,
      -5,
      2 + rand() * 6,
      3 + rand() * 2,
      1 + rand(),
      rand,
      "seaRock"
    );
  }
  return { sw: bladeAt, runes };
}

export function chapelIsle(ctx: FarCtx) {
  const { H, cardBuilder, landBuilder, level, lights, rand } = ctx;
  // --- Chapel Isle: a ruined chapel, its roof long gone; a broken causeway running off toward the far shore ---
  {
    const groundY = H(104, 122) - 0.3,
      x0 = 97,
      x1 = 111,
      z0 = 118.5,
      z1 = 125.5,
      wallT = 0.8,
      wallTile = { tile: "castle", scale: 3 };
    landBuilder.box(x0, groundY - 2, z0, x1, groundY + 0.4, z1, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 3,
      skip: ["bottom"],
    });
    for (let i = 0; i < 4; i += 1) {
      const bayX0 = x0 + i * 3.5,
        bayX1 = bayX0 + 3.5,
        northH = [7, 5.5, 7, 3][i],
        southH = [7, 7, 2.5, 6][i];
      landBuilder.box(
        bayX0,
        groundY,
        z0,
        bayX1 - (i < 3 ? 1.2 : 0),
        groundY + northH,
        z0 + wallT,
        wallTile
      );
      landBuilder.box(
        bayX0,
        groundY,
        z1 - wallT,
        bayX1 - (i % 2 ? 1.2 : 0),
        groundY + southH,
        z1,
        wallTile
      );
    }
    landBuilder.box(x0, groundY, z0, x0 + wallT, groundY + 8, z1, wallTile);
    landBuilder.tri(
      [x0, groundY + 8, z1],
      [x0, groundY + 8, z0],
      [x0, groundY + 12, (z0 + z1) / 2],
      [0, 0],
      [3, 0],
      [1.5, 1.5],
      "castle",
      { want: [-1, 0, 0] }
    ); // the west gable
    landBuilder.tri(
      [x0 + wallT, groundY + 8, z0],
      [x0 + wallT, groundY + 8, z1],
      [x0 + wallT, groundY + 12, (z0 + z1) / 2],
      [0, 0],
      [3, 0],
      [1.5, 1.5],
      "castle",
      { want: [1, 0, 0] }
    );
    landBuilder.box(
      x0 - 0.2,
      groundY + 12,
      121.4,
      x0 + 1.0,
      groundY + 14,
      122.6,
      {
        tile: "castle",
      }
    ); // the bell-cote
    landBuilder.box(x1 - wallT, groundY, z0, x1, groundY + 4, z0 + 3, wallTile); // what's left of the east end
    for (const [x, z, size] of [
      [100, 128.5, 1.5],
      [110, 116, 1.3],
      [94, 120, 1.1],
    ]) {
      cardBuilder.cards(
        x,
        H(x, z) - 0.2,
        z,
        4.2 * size,
        5.4 * size,
        "deadTree",
        {
          n: 2,
          a0: rand() * Math.PI,
        }
      );
    }
    lights.push({
      p: [104, groundY + 2, 122],
      col: new THREE.Color("#6ae8d0"),
      k: 1.6,
      r: 12,
    });
    level.farWisps = [[104, groundY + 2.5, 122]];
    // the causeway: piers striding off across the water, some spans fallen
    for (let i = 0; i < 7; i += 1) {
      const z = 134 + i * 16,
        x = 112 + i * 2.2;
      landBuilder.box(
        x - 1.6,
        -5,
        z - 1.6,
        x + 1.6,
        8.5 - (i === 4 ? 4 : 0),
        z + 1.6,
        {
          tiles: { side: "castle", top: "castleTop" },
          scale: 3,
        }
      );
      if (i < 6 && i !== 2 && i !== 4) {
        landBuilder.box(x - 1.4, 8.5, z + 1.6, x + 3.6, 10.2, z + 14.4, {
          tiles: { side: "castle", top: "castleTop" },
          scale: 3,
        });
      }
    }
  }
}
