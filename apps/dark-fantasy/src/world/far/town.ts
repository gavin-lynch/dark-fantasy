// The settled far lands: the town along the far shore, and the farmsteads, fields and windmills of
// the plateau to the east.
import * as THREE from "three";
import { pick } from "@df/core/math/random.ts";
import { FARMS, MILLS, TOWN } from "../../content/far-places.ts";
import type { FarCtx } from "./ctx.ts";
import { farShore } from "./heights.ts";
import { farGable, farHouse, windowOn } from "./pieces.ts";

export function farTown(ctx: FarCtx) {
  const { H, landBuilder, lights, rand } = ctx;
  // --- the far town on the south shore, climbing its hill; a church on top, a quay with lamps ---
  for (let x = TOWN.x0; x < TOWN.x1; x += 9) {
    const shoreZ = farShore(x);
    for (let row = 0; row < 4; row += 1) {
      if (rand() < 0.25) {
        continue;
      }
      const houseX = x + (rand() - 0.5) * 3,
        houseZ = shoreZ + 6 + row * 10 + (rand() - 0.5) * 3,
        groundY = H(houseX, houseZ);
      if (groundY < 1) {
        continue;
      }
      farHouse(
        landBuilder,
        houseX,
        houseZ,
        5 + rand() * 2.5,
        4.5 + rand() * 2,
        3.8 + rand() * 2.2,
        groundY,
        pick(rand, ["roofRed", "roof", "roofTeal", "roofPlum", "roofRed"]),
        rand
      );
      if (rand() < 0.6) {
        lights.push({
          p: [houseX, groundY + 2, houseZ - 4],
          col: new THREE.Color("#ffb060"),
          k: 1.0,
          r: 9,
        });
      }
    }
  }
  {
    const churchX = -150,
      churchZ = farShore(-150) + 46,
      groundY = H(churchX, churchZ);
    landBuilder.box(
      churchX - 3,
      groundY - 3,
      churchZ - 3,
      churchX + 3,
      groundY + 19,
      churchZ + 3,
      {
        tiles: { side: "stone", top: "roof" },
        scale: 3,
      }
    );
    landBuilder.prism(churchX, churchZ, groundY + 19, groundY + 31, 4.4, 0, 4, {
      tile: "roofTeal",
      a0: Math.PI / 4,
      uRep: 2,
      vRep: 3,
    });
    windowOn(
      landBuilder,
      churchX,
      groundY + 14,
      churchZ - 3,
      [0, 0, -1],
      1.2,
      2.4
    );
    landBuilder.box(
      churchX - 3.5,
      groundY - 3,
      churchZ + 3,
      churchX + 3.5,
      groundY + 8,
      churchZ + 16,
      {
        tiles: { side: "stone", top: "roof" },
        scale: 3,
        skip: ["top"],
      }
    );
    farGable(
      landBuilder,
      churchX - 3.5,
      churchZ + 3,
      churchX + 3.5,
      churchZ + 16,
      groundY + 8,
      4.5,
      "roof",
      false,
      "stone"
    );
    lights.push({
      p: [churchX, groundY + 4, churchZ - 6],
      col: new THREE.Color("#ffb060"),
      k: 1.2,
      r: 14,
    });
    // the quay
    const quayZ = farShore(-150) - 3;
    landBuilder.box(-200, -3, quayZ, -105, 1.6, quayZ + 5, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 3,
    });
    for (let x = -192; x < -105; x += 21) {
      landBuilder.box(x - 0.3, 1.6, quayZ + 0.6, x + 0.3, 5, quayZ + 1.2, {
        tile: "iron",
      });
      landBuilder.box(x - 0.6, 5, quayZ + 0.3, x + 0.6, 6.2, quayZ + 1.5, {
        tile: "lamp",
        hint: { mode: 2, k: 1.3 },
      });
      lights.push({
        p: [x, 4, quayZ + 1],
        col: new THREE.Color("#ffa850"),
        k: 1.4,
        r: 10,
      });
    }
  }
}

export function farms(ctx: FarCtx) {
  const { H, landBuilder, lights, rand } = ctx;
  // --- farm country east: farmsteads with lit windows; windmills (their sails turn) ---
  for (const [x, z] of FARMS) {
    const groundY = H(x, z);
    farHouse(
      landBuilder,
      x,
      z,
      7,
      5.5,
      4.2,
      groundY,
      pick(rand, ["roofRed", "roof", "roofPlum"]),
      rand,
      [-1, 0, 0]
    );
    const barnX = x + 2,
      barnZ = z + 9,
      barnY = H(barnX, barnZ);
    landBuilder.box(
      barnX - 5,
      barnY - 2.5,
      barnZ - 3,
      barnX + 5,
      barnY + 4.5,
      barnZ + 3,
      {
        tiles: { side: "planks", top: "roof" },
        scale: 3,
        skip: ["top"],
      }
    );
    farGable(
      landBuilder,
      barnX - 5,
      barnZ - 3,
      barnX + 5,
      barnZ + 3,
      barnY + 4.5,
      3.4,
      "hay",
      true,
      "planks"
    );
    lights.push({
      p: [x - 4.5, groundY + 2, z],
      col: new THREE.Color("#ffb060"),
      k: 1.1,
      r: 10,
    });
  }
  const mills = MILLS.map(([x, z]) => {
    const groundY = H(x, z) - 0.5;
    landBuilder.prism(x, z, groundY - 2, groundY + 13, 3.2, 2.3, 8, {
      tile: "plaster",
      top: false,
      uRep: 4,
      vRep: 3,
    });
    landBuilder.prism(x, z, groundY + 13, groundY + 17, 2.9, 0, 8, {
      tile: "roof",
      uRep: 4,
      vRep: 2,
    });
    windowOn(landBuilder, x - 2.75, groundY + 8, z, [-1, 0, 0], 0.8, 1.1);
    return [x - 3.1, groundY + 13.5, z];
  });
  return { mills };
}
