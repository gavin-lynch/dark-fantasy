// The square: the old granary, the fountain, the market stall, the benches and lanterns, the weed beds.
// Build passes over the level's site (see site.ts), called by level.ts in this order.
import type { Signs } from "./village.ts";
import type { Site } from "../site.ts";
import { solidBox } from "@df/runtime/world/solid.ts";
import { crate, barrel, addProp, lamp } from "../shared/furniture.ts";
import { add } from "@df/core/math/vec3.ts";
import * as THREE from "three";

export function granary(site: Site) {
  const { decals, level, world } = site;
  // --- the old granary (flat roof, climb the crates) ---
  solidBox(level, world, 6.5, 0.4, -14, 10.5, 4.05, -9.5, {
    tiles: { side: "stone", top: "planks" },
    skip: ["bottom"],
  });
  decals.patch(
    [6.47, 1.0, -12.4],
    [6.47, 1.0, -11.15],
    [6.47, 3.0, -11.15],
    [6.47, 3.0, -12.4],
    { tile: "doorArch", uv: "cell", nu: 1, nv: 1, want: [-1, 0, 0] }
  );
  crate(level, world, 8.0, 1.0, -8.85, 1, { mass: 140 });
  crate(level, world, 8.0, 2.0, -8.85, 1, { mass: 140 });
  crate(level, world, 8.0, 1.0, -7.8, 1, { mass: 140 });
  crate(level, world, 9.6, 1.0, -8.9, 0.8);
  barrel(level, world, 5.7, 1.0, -9.0);
  barrel(level, world, 5.75, 1.0, -10.0);
  crate(level, world, 9.0, 4.05, -13.2, 0.8);
}

export function fountain(site: Site) {
  const { level, water, world } = site;
  // --- the fountain in the square ---
  const fountainX = 0,
    fountainZ = -4;
  level.prism(fountainX, fountainZ, 0.6, 1.55, 2.4, 2.4, 8, {
    tile: "stone",
    top: false,
    a0: Math.PI / 8,
  });
  level.prism(fountainX, fountainZ, 1.55, 1.62, 2.5, 2.5, 8, {
    tile: "stone",
    top: false,
    a0: Math.PI / 8,
  });
  for (let k = 0; k < 8; k += 1) {
    const angle0 = Math.PI / 8 + (k / 8) * Math.PI * 2,
      angle1 = Math.PI / 8 + ((k + 1) / 8) * Math.PI * 2;
    const rimPoint = (angle: number, radius: number) => [
      fountainX + Math.cos(angle) * radius,
      1.62,
      fountainZ + Math.sin(angle) * radius,
    ];
    level.patch(
      rimPoint(angle0, 2.5),
      rimPoint(angle1, 2.5),
      rimPoint(angle1, 2.05),
      rimPoint(angle0, 2.05),
      {
        tile: "stone",
        nu: 1,
        nv: 1,
        uRep: 1,
        vRep: 0.25,
        want: [0, 1, 0],
      }
    );
    const inner0 = [
        fountainX + Math.cos(angle0) * 2.05,
        1.62,
        fountainZ + Math.sin(angle0) * 2.05,
      ],
      inner1 = [
        fountainX + Math.cos(angle1) * 2.05,
        1.62,
        fountainZ + Math.sin(angle1) * 2.05,
      ];
    level.patch(
      add(inner0, [0, -0.6, 0]),
      add(inner1, [0, -0.6, 0]),
      inner1,
      inner0,
      {
        tile: "stone",
        nu: 1,
        nv: 1,
        uRep: 0.8,
        vRep: 0.3,
        want: [
          -Math.cos((angle0 + angle1) / 2),
          0,
          -Math.sin((angle0 + angle1) / 2),
        ],
      }
    );
  }
  level.prism(fountainX, fountainZ, 0.9, 1.18, 2.05, 2.05, 8, {
    tile: "stone",
    a0: Math.PI / 8,
    hint: { k: 0.8 },
  }); // the basin floor, well clear of the cobbles under it
  level.prism(fountainX, fountainZ, 1.0, 2.35, 0.36, 0.3, 8, {
    tile: "stone",
    top: false,
  });
  level.prism(fountainX, fountainZ, 2.25, 2.55, 0.45, 0.95, 8, {
    tile: "stone",
    a0: Math.PI / 8,
  });
  level.prism(fountainX, fountainZ, 2.55, 2.95, 0.16, 0.05, 6, {
    tile: "stone",
  });
  water.prism(fountainX, fountainZ, 1.36, 1.36, 2.05, 2.05, 8, {
    tile: "water",
    a0: Math.PI / 8,
    uRep: 2,
  });
  water.prism(fountainX, fountainZ, 2.5, 2.5, 0.88, 0.88, 8, {
    tile: "water",
    a0: Math.PI / 8,
    uRep: 1,
  });
  world.cyl(fountainX, fountainZ, 2.5, 0.5, 1.62, {
    ri: 2.05,
    innerTop: 1.18,
  });
  world.cyl(fountainX, fountainZ, 0.42, 0.5, 2.25);
  world.cyl(fountainX, fountainZ, 0.95, 2.25, 2.55);
  world.casters.push({
    x0: fountainX - 0.7,
    y0: 2.25,
    z0: fountainZ - 0.7,
    x1: fountainX + 0.7,
    y1: 2.55,
    z1: fountainZ + 0.7,
  });
  return { fz: fountainZ };
}

export function stall(site: Site, { sign }: { sign: Signs["sign"] }) {
  const { level, twoSided, world } = site;
  // --- the market stall ---
  const stallX = -7,
    stallZ = -6.2;
  solidBox(
    level,
    world,
    stallX - 1.6,
    1.0,
    stallZ - 0.4,
    stallX + 1.6,
    2.0,
    stallZ + 0.4,
    { tiles: { side: "planks", top: "wood" } }
  );
  for (const [postX, postZ] of [
    [stallX - 1.75, stallZ - 1.4],
    [stallX + 1.75, stallZ - 1.4],
    [stallX - 1.75, stallZ + 0.55],
    [stallX + 1.75, stallZ + 0.55],
  ]) {
    level.prism(postX, postZ, 1.0, 3.25, 0.08, 0.08, 4, {
      tile: "wood",
      a0: Math.PI / 4,
    });
    world.cyl(postX, postZ, 0.12, 1.0, 3.3);
  }
  twoSided.patch(
    [stallX - 2.0, 2.75, stallZ + 1.0],
    [stallX + 2.0, 2.75, stallZ + 1.0],
    [stallX + 2.0, 3.4, stallZ - 1.6],
    [stallX - 2.0, 3.4, stallZ - 1.6],
    { tile: "awning", nu: 3, nv: 1, uRep: 2, vRep: 1, hint: { k: 1.05 } }
  );
  world.box(stallX - 2.0, 2.7, stallZ - 1.6, stallX + 2.0, 3.4, stallZ + 1.0, {
    solid: false,
  });
  for (let i = 0; i < 5; i += 1) {
    addProp({
      kind: "loaf",
      x: stallX - 1.12 + i * 0.55,
      y: 2.0,
      z: stallZ + 0.02,
    });
  }
  sign(stallX - 0.37, 1.12, stallZ + 0.4, "signBread", "z");
  crate(level, world, stallX + 2.6, 1.0, stallZ - 0.6, 0.8);
  crate(level, world, stallX + 2.6, 1.8, stallZ - 0.6, 0.6);
  barrel(level, world, stallX - 2.6, 1.0, stallZ - 0.9);
  // a candle lantern on the stall
  level.prism(stallX + 1.2, stallZ, 2.0, 2.3, 0.1, 0.12, 4, {
    tile: "lamp",
    a0: Math.PI / 4,
    top: false,
    hint: { mode: 2, k: 1.3 },
  });
  world.lights.push({
    p: [stallX + 1.2, 2.5, stallZ + 0.4],
    col: new THREE.Color("#ffb060"),
    k: 1.0,
    r: 5,
  });
  return { sx: stallX, sz: stallZ };
}

export function benches(site: Site) {
  const { level, world } = site;
  // --- benches and lanterns ---
  for (const [benchX, benchZ] of [
    [3.6, 0.4],
    [-3.6, 0.4],
  ]) {
    level.box(
      benchX - 1.0,
      1.42,
      benchZ - 0.25,
      benchX + 1.0,
      1.52,
      benchZ + 0.25,
      {
        tile: "planks",
      }
    );
    for (const legX of [-0.75, 0.75]) {
      level.box(
        benchX + legX - 0.12,
        1.0,
        benchZ - 0.22,
        benchX + legX + 0.12,
        1.42,
        benchZ + 0.22,
        {
          tile: "stone",
          skip: ["bottom", "top"],
        }
      );
    }
    world.box(
      benchX - 1.0,
      1.0,
      benchZ - 0.25,
      benchX + 1.0,
      1.52,
      benchZ + 0.25
    );
  }
  for (const [x, z] of [
    [-10.5, -15.6],
    [-10.5, 4.5],
    [5.0, 4.5],
    [0.2, 9.8],
    [3.6, 9.8],
    [-21.6, -18.3],
    [-24.6, -19.9],
    [-44, -16.6],
    [-57.6, -30.5],
    [-61.0, -41.0],
  ]) {
    lamp(level, world, x, z);
  }
  lamp(level, world, -2.9, 26.9, 1.15);
}

export function weeds(site: Site) {
  const { level, world } = site;
  // weed beds in front of the houses
  for (const [x0, x1, z0, z1] of [
    [-14.9, -13.75, -16.85, -16.1],
    [-9.6, -8.4, -16.85, -16.1],
    [-8.6, -7.4, 5.75, 6.5],
    [-2.6, -1.4, 5.75, 6.5],
  ]) {
    solidBox(level, world, x0, 1.0, z0, x1, 1.35, z1, {
      tiles: { side: "stone", top: "flowers" },
      skip: ["bottom"],
    });
  }
}
