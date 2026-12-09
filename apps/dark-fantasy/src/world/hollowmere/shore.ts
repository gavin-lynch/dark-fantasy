// The shore and the mere: the jetty, the drowned stones, the west hill, the things by the water, and
// the mere itself. Build passes over the level's site (see site.ts); the rand draws are in call order.
import type { Signs } from "./village.ts";
import type { BuiltFire } from "../shared/types.ts";
import type { Site } from "../site.ts";
import {
  crate,
  barrel,
  rock,
  mushrooms,
  netRack,
  cart,
  decal,
} from "../shared/furniture.ts";
import { graveyard, gibbet } from "./graveyard.ts";
import { castle } from "../keep/castle.ts";
import { keepHall } from "../keep/hall.ts";
import { grandStair } from "./stair.ts";
import { bridge } from "../keep/bridge.ts";
import { solidBox } from "@df/runtime/world/solid.ts";
import { noticeRoof } from "../shared/structures.ts";
import { WATER_Y } from "../../content/heights.ts";

export function jetty(site: Site, { signs }: { signs: Signs["signs"] }) {
  const { level, world } = site;
  // --- the jetty out into the mere ---
  const deck = 1.15;
  level.box(0.5, deck - 0.22, 10.2, 3.5, deck, 24.0, {
    tiles: { top: "planks", side: "wood", bottom: "wood" },
  });
  level.box(-3.5, deck - 0.22, 24.0, 7.5, deck, 27.6, {
    tiles: { top: "planks", side: "wood", bottom: "wood" },
  });
  world.box(0.5, deck - 0.22, 10.2, 3.5, deck, 24.0);
  world.box(-3.5, deck - 0.22, 24.0, 7.5, deck, 27.6);
  for (let z = 12; z <= 24; z += 3) {
    for (const x of [0.6, 3.4]) {
      level.prism(x, z, -3.5, deck + 0.25, 0.14, 0.14, 6, { tile: "wood" });
      world.cyl(x, z, 0.16, -3.5, deck + 0.25);
    }
  }
  for (const [x, z] of [
    [-3.4, 24.1],
    [-3.4, 27.5],
    [7.4, 24.1],
    [7.4, 27.5],
    [2, 27.5],
    [-0.8, 27.5],
    [4.8, 27.5],
  ]) {
    level.prism(x, z, -3.5, deck + 0.3, 0.16, 0.16, 6, { tile: "wood" });
    world.cyl(x, z, 0.18, -3.5, deck + 0.3);
  }
  for (const [x, z] of [
    [-2.6, 24.6],
    [6.6, 24.6],
  ]) {
    level.prism(x, z, deck, deck + 0.4, 0.16, 0.13, 6, { tile: "iron" });
    level.prism(x, z, deck + 0.4, deck + 0.48, 0.2, 0.2, 6, {
      tile: "iron",
    });
    world.cyl(x, z, 0.2, deck, deck + 0.48);
  }
  crate(level, world, 4.3, deck, 25.0, 0.9);
  crate(level, world, 5.25, deck, 25.05, 0.9);
  crate(level, world, 4.75, deck + 0.9, 25.0, 0.8);
  barrel(level, world, 3.2, deck, 25.0);
  barrel(level, world, 1.2, deck, 22.8);
  {
    const ground = world.H(-0.4, 10.6);
    level.prism(-0.4, 10.6, ground - 0.3, ground + 2.5, 0.08, 0.07, 5, {
      tile: "wood",
    });
    world.cyl(-0.4, 10.6, 0.12, ground - 0.3, ground + 2.5);
    level.box(-0.45, ground + 2.3, 10.56, 0.5, ground + 2.38, 10.64, {
      tile: "wood",
    });
    signs.push({ pivot: [0.1, ground + 2.3, 10.6], tile: "signFish" });
  }
  return { deck };
}

export function drowned(site: Site) {
  const { level, rand, world } = site;
  // --- the drowned stones out in the mere, and boulders ---
  const pillars = [
    [-8.5, 17.8, 1.0],
    [-11.7, 20.4, 1.6],
    [-15.2, 22.4, 2.2],
    [-18.8, 23.6, 2.85],
  ];
  for (const [x, z, top] of pillars) {
    const ground = world.H(x, z) - 0.3;
    level.prism(x, z, ground, top, 1.05, 0.85, 7, {
      tile: "seaRock",
      capTile: "stone",
      uRep: 3,
      vRep: 1,
    });
    world.cyl(x, z, 0.88, ground, top);
  }
  for (const [x, z, size, height] of [
    [10.5, 19.5, 1.4, 2.0],
    [-23, 15.5, 1.8, 2.6],
    [24, 16.5, 1.6, 2.2],
    [-27, 9, 1.4, 1.6],
    [30, 12, 2.2, 2.8],
    [-4.5, 15.5, 0.8, 0.9],
    [8.5, 14.2, 0.7, 0.8],
  ]) {
    rock(level, world, x, z, size, height, "seaRock", rand);
  }
  for (const [x, z, size, height] of [
    [-29.5, 0.8, 1.6, 2.0],
    [-19, 2.5, 0.9, 0.9],
    [19, -22, 1.2, 1.4],
    [32, -9, 1.3, 1.5],
    [-43, -41, 1.4, 1.8],
    [-36, -50, 1.6, 2.0],
    [-41, -58, 1.3, 1.5],
    [-38, -27, 1.0, 1.2],
    [-44.5, -30, 1.2, 1.4],
  ]) {
    rock(level, world, x, z, size, height, "rock", rand);
  }
}

export function westHill(site: Site, { fires }: { fires: BuiltFire[] }) {
  const { decals, level, rand, twoSided, world } = site;
  // --- the west hill: the graveyard; the keep road with its gibbet; the keep on its crag ---
  const graveyardParts = graveyard(level, twoSided, decals, world, fires, rand);
  gibbet(level, twoSided, world, -55.5, -27.5);
  const keep = castle(level, twoSided, decals, world, fires);
  const hall = keepHall(level, twoSided, decals, world, fires);
  const stair = grandStair(level, twoSided, decals, world, fires);
  const bridgeParts = bridge(level, twoSided, decals, world, fires);
  // the gorge under the bridge: glowing mushrooms, rocks, dead trees
  for (const [x, z, count, tile] of [
    [-40, -30, 6, "ember"],
    [-37, -44, 5, "roofPlum"],
    [-42, -52, 6, "bronze"],
    [-39, -62, 5, "ember"],
    [-44, -36, 4, "roofPlum"],
    [-35.5, -27, 4, "bronze"],
    [-38, -70, 6, "roofPlum"],
    [-34, -33, 3, "ember"],
    [-35, -8.5, 3, "ember"],
    [-38, -1.6, 3, "roofPlum"],
    [-30.8, -13.4, 3, "bronze"],
  ] as [number, number, number, string][]) {
    mushrooms(level, world, x, z, count, tile, rand);
  }
  return { gy: graveyardParts, keep, hall, stair, br: bridgeParts };
}

export function byWater(site: Site) {
  const { decals, level, twoSided, world } = site;
  // by the water: reeds already; a rack of nets, a hay cart by the granary, a notice board in the square
  netRack(level, twoSided, world, -16.2, 13.8, 0.15);
  netRack(level, twoSided, world, 11.8, 13.0, -0.2);
  cart(level, world, 11.8, -7.6);
  for (const [x, z, height] of [
    [12.6, -12.6, 0.8],
    [12.6, -13.8, 0.8],
    [12.6, -13.2, 1.6],
  ]) {
    const ground = world.H(x, z);
    solidBox(
      level,
      world,
      x - 0.45,
      ground + height - 0.8,
      z - 0.6,
      x + 0.45,
      ground + height,
      z + 0.6,
      { tile: "hay", skip: ["bottom"] }
    );
  }
  {
    const x = -11.7,
      z = -1.5;
    for (const dz of [-0.8, 0.8]) {
      level.box(x - 0.06, 1.0, z + dz - 0.06, x + 0.06, 2.5, z + dz + 0.06, {
        tile: "wood",
      });
    }
    level.box(x - 0.08, 1.4, z - 1.0, x + 0.08, 2.4, z + 1.0, {
      tile: "planks",
    });
    noticeRoof(level, x, z);
    world.box(x - 0.1, 1.0, z - 1.0, x + 0.1, 2.5, z + 1.0);
    decal(decals, [x + 0.08, 2.0, z - 0.45], [1, 0, 0], 0.5, 0.6, "sail");
    decal(decals, [x + 0.08, 1.95, z + 0.4], [1, 0, 0], 0.5, 0.5, "signSkull");
  }
}

export function mere(site: Site) {
  const { water } = site;
  // --- the mere ---
  // one sheet out to the horizon: 4 m cells round the valley, each further one a little bigger (so the texture
  // never jumps from fine to smeared at a seam); the bed under it is the valley's ground, then far.js's
  const graded = (lo: number, hi: number, fineFrom: number, fineTo: number) => {
    const out: number[] = [];
    for (let v = fineFrom; v <= fineTo + 1e-6; v += 4) {
      out.push(v);
    }
    let stepSize = 4,
      coord = fineTo;
    while (coord < hi) {
      stepSize *= 1.16;
      coord = Math.min(hi, coord + stepSize);
      out.push(coord);
    }
    stepSize = 4;
    coord = fineFrom;
    const neg: number[] = [];
    while (coord > lo) {
      stepSize *= 1.16;
      coord = Math.max(lo, coord - stepSize);
      neg.push(coord);
    }
    return [...neg.reverse(), ...out];
  };
  const gridX = graded(-1000, 1000, -120, 120),
    gridZ = graded(10, 1000, 10, 160).filter((z) => z >= 10);
  for (let j = 0; j < gridZ.length - 1; j += 1) {
    for (let i = 0; i < gridX.length - 1; i += 1) {
      const x0 = gridX[i],
        x1 = gridX[i + 1],
        z0 = gridZ[j],
        z1 = gridZ[j + 1];
      water.patch(
        [x0, WATER_Y, z1],
        [x1, WATER_Y, z1],
        [x1, WATER_Y, z0],
        [x0, WATER_Y, z0],
        {
          tile: "water",
          nu: 1,
          nv: 1,
          uv: "world",
          uDir: [1, 0, 0],
          vDir: [0, 0, -1],
          scale: 4,
          want: [0, 1, 0],
        }
      );
    }
  }
}
