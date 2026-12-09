// The mill on its terrace: the stairs up to it, the mill with its torn sails, its fence and its crates.
// Build passes over the level's site (see site.ts).
import type { Site } from "@df/runtime/world/site.ts";
import { solidBox } from "@df/runtime/world/solid.ts";
import { add, mul } from "@df/core/math/vec3.ts";
import * as THREE from "three";
import { crate, barrel } from "../shared/furniture.ts";
import { ringAngle, turn } from "@df/core/math/ring.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import { mat } from "@df/render/material/material.ts";

export function millStairs(site: Site) {
  const { level, world } = site;
  // --- the stairs up to the mill terrace ---
  const steps = 9,
    sx0 = 9.6,
    sx1 = 14.0,
    rise = 3.0 / steps,
    run = (sx1 - sx0) / steps;
  for (let i = 0; i < steps; i += 1) {
    const stepX0 = sx0 + i * run,
      stepX1 = stepX0 + run,
      top = 1.0 + (i + 1) * rise;
    level.box(stepX0, 0.4, -5.7, stepX1, top, -2.3, {
      tile: "stone",
      skip: ["bottom", "e"],
    });
    world.box(
      stepX0,
      0.4,
      -5.7,
      stepX1 + (i === steps - 1 ? 0.5 : 0),
      top,
      -2.3
    );
    for (const [z0, z1] of [
      [-6.15, -5.7],
      [-2.3, -1.85],
    ]) {
      solidBox(level, world, stepX0, 0.4, z0, stepX1, top + 0.55, z1, {
        tile: "stone",
        skip: ["bottom"],
      });
    }
  }
}

export function terrace(site: Site) {
  const { decals, level, world } = site;
  // --- the terrace: the old mill with its torn sails, a fence, crates ---
  const millX = 25,
    millZ = -13,
    millBase = world.H(millX, millZ) - 0.3;
  level.prism(millX, millZ, millBase, millBase + 7.2, 2.6, 1.85, 8, {
    tile: (_k) => "stone",
    top: false,
    nv: 4,
    a0: Math.PI / 8,
  });
  {
    const edgeA = ringAngle(4, 8, 0, Math.PI / 8),
      edgeB = ringAngle(3, 8, 0, Math.PI / 8);
    const midA = (edgeA + edgeB) / 2,
      out = [Math.cos(midA), 0, Math.sin(midA)],
      side = [-out[2], 0, out[0]];
    const apothem = (y: number) =>
      (2.6 - (0.75 * (y - millBase)) / 7.2) * Math.cos(Math.PI / 8) + 0.03;
    const y0 = millBase + 0.32,
      y1 = y0 + 2.2;
    const doorBottom = [
        millX + out[0] * apothem(y0),
        y0,
        millZ + out[2] * apothem(y0),
      ],
      doorTop = [
        millX + out[0] * apothem(y1),
        y1,
        millZ + out[2] * apothem(y1),
      ];
    decals.patch(
      add(doorBottom, mul(side, 0.65)),
      add(doorBottom, mul(side, -0.65)),
      add(doorTop, mul(side, -0.65)),
      add(doorTop, mul(side, 0.65)),
      { tile: "doorArch", uv: "cell", nu: 1, nv: 1, want: out }
    );
  }
  level.prism(millX, millZ, millBase + 7.2, millBase + 7.45, 2.15, 2.15, 8, {
    tile: "wood",
    a0: Math.PI / 8,
    top: false,
  });
  level.prism(millX, millZ, millBase + 7.45, millBase + 10.6, 2.3, 0.05, 8, {
    tile: "roofRed",
    a0: Math.PI / 8,
    uRep: 4,
    vRep: 1.5,
  });
  world.cyl(millX, millZ, 2.55, millBase, millBase + 10);
  const hub = new THREE.Vector3(millX, millBase + 7.0, millZ + 2.35);
  level.box(
    millX - 0.3,
    millBase + 6.7,
    millZ + 1.6,
    millX + 0.3,
    millBase + 7.3,
    millZ + 2.3,
    {
      tile: "wood",
    }
  );
  for (const [x0, z0, x1, z1] of [
    [14.6, -24, 14.75, -15.5],
    [14.6, -1.2, 14.75, 1.5],
  ]) {
    const n = Math.round((z1 - z0) / 1.6);
    for (let i = 0; i <= n; i += 1) {
      const z = z0 + ((z1 - z0) * i) / n,
        ground = world.H(14.7, z);
      level.box(14.55, ground - 0.2, z - 0.08, 14.8, ground + 1.05, z + 0.08, {
        tile: "wood",
        skip: ["bottom"],
      });
    }
    for (const y of [0.45, 0.85]) {
      const ground = world.H(14.7, (z0 + z1) / 2);
      level.box(x0, ground + y, z0, x1, ground + y + 0.1, z1, {
        tile: "wood",
      });
    }
    world.box(
      x0 - 0.05,
      world.H(14.7, z0) - 0.5,
      z0,
      x1 + 0.05,
      world.H(14.7, z0) + 1.0,
      z1
    );
  }
  crate(site.props, 21.5, world.H(21.5, -17.5), -17.5);
  crate(site.props, 22.6, world.H(22.6, -17.6), -17.6, 0.9);
  barrel(site.props, 21.6, world.H(21.6, -16.2), -16.2);
  // a bench at the terrace's edge, off the path to the bridge, looking out to the tower
  for (const [benchX, benchZ] of [[26.0, 1.3]]) {
    const ground = world.H(benchX, benchZ);
    level.box(
      benchX - 1,
      ground + 0.42,
      benchZ - 0.25,
      benchX + 1,
      ground + 0.52,
      benchZ + 0.25,
      {
        tile: "planks",
      }
    );
    for (const legX of [-0.75, 0.75]) {
      level.box(
        benchX + legX - 0.1,
        ground - 0.1,
        benchZ - 0.2,
        benchX + legX + 0.1,
        ground + 0.42,
        benchZ + 0.2,
        { tile: "wood", skip: ["bottom"] }
      );
    }
    world.box(
      benchX - 1,
      ground,
      benchZ - 0.25,
      benchX + 1,
      ground + 0.52,
      benchZ + 0.25
    );
  }
  return { hub };
}

// the mill's torn sails: four arms of laths and tatters on a hub, a moving mesh lit by the GTE lights, not baked
export function millSails(hub: THREE.Vector3, atlas: THREE.Texture) {
  const sails = new THREE.Group();
  sails.position.copy(hub);
  {
    const sailBuilder = new Builder();
    sailBuilder.box(-0.22, -0.22, -0.15, 0.22, 0.22, 0.3, { tile: "wood" });
    for (let k = 0; k < 4; k += 1) {
      const angle = turn(k, 2),
        dir = [Math.cos(angle), Math.sin(angle), 0],
        perp = [-Math.sin(angle), Math.cos(angle), 0];
      const point = (along: number, across: number) =>
        add(mul(dir, along), mul(perp, across));
      sailBuilder.patch(
        point(0.3, -0.06),
        point(5.4, -0.06),
        point(5.4, 0.06),
        point(0.3, 0.06),
        {
          tile: "wood",
          nu: 2,
          nv: 1,
          uRep: 2,
          vRep: 0.1,
          want: [0, 0, 1],
        }
      );
      sailBuilder.patch(
        point(1.0, 0.08),
        point(5.3, 0.08),
        point(5.3, 1.05),
        point(1.0, 1.05),
        {
          tile: "tatter",
          nu: 2,
          nv: 1,
          uRep: 1,
          vRep: 0.5,
          want: [0, 0, 1],
        }
      );
    }
    const mesh = new THREE.Mesh(
      sailBuilder.geometry(),
      mat({ map: atlas, tiled: true, side: THREE.DoubleSide, amb: 0.45 })
    );
    sails.add(mesh);
  }
  return sails;
}
