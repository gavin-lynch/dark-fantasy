// The Grand Stair: three flights of solid stone steps between sloping balustrades with copings; pedestals at
// the ends of every flight, braziers burning on the landings' corner pillars, banners on poles, stone knights
// at the top looking down, a paved forecourt at the foot behind the bakery, and an arched gate in the alley
// that leads to it. (The stair's own geometry — the flights it climbs — is terrain.ts's STAIR.)
import type { Builder } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";
import * as THREE from "three";
import { brazier, decal, lamp, statue } from "../shared/structures.ts";
import { FLIGHTS, KEEP_Y, STAIR, STAIR_TOP } from "./terrain.ts";

type Vec3 = number[];
type Flight = (typeof FLIGHTS)[number];
interface FireSpot {
  p: number[];
  dir?: number[] | false | null;
  w?: number;
  h?: number;
}

// ---------- the Grand Stair ----------
export function grandStair(
  builder: Builder,
  twoSided: Builder,
  _decals: Builder,
  world: World,
  fires: FireSpot[]
) {
  const { hw: halfW } = STAIR,
    tiles = { top: "castleTop", side: "stone" };
  for (const flight of FLIGHTS) {
    stairFlight(builder, world, flight, tiles);
    // the balustrades: sloping walls with a coping, following the flight
    for (const side of [-1, 1]) {
      balustrade(builder, world, flight, side);
    }
  }
  // the landings: flagged platforms wider than the flights, a low wall round their open sides, braziers, banners
  for (let i = 0; i < 2; i += 1) {
    const landingY = FLIGHTS[i].y1,
      za = FLIGHTS[i + 1].z0,
      zb = FLIGHTS[i].z1,
      landHalfW = halfW + 2.2;
    builder.box(-landHalfW, landingY - 1.4, za, landHalfW, landingY, zb, {
      tiles,
      scale: 2,
      skip: ["bottom"],
    });
    world.box(-landHalfW, landingY - 1.4, za, landHalfW, landingY, zb);
    for (const side of [-1, 1]) {
      const x0 = Math.min(side * landHalfW, side * (landHalfW - 0.5)),
        x1 = Math.max(side * landHalfW, side * (landHalfW - 0.5));
      builder.box(x0, landingY, za + 0.05, x1, landingY + 0.8, zb - 0.05, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 2,
        skip: ["bottom"],
      });
      world.box(x0, landingY, za + 0.05, x1, landingY + 0.8, zb - 0.05, {
        cast: false,
      });
      brazier(
        builder,
        world,
        fires,
        side * (landHalfW - 0.25),
        landingY + 0.8,
        (za + zb) / 2,
        0.85
      );
      const poleX = side * (landHalfW + 0.7),
        poleZ = (za + zb) / 2;
      builder.prism(
        poleX,
        poleZ,
        landingY - 1.0,
        landingY + 6.0,
        0.08,
        0.06,
        5,
        { tile: "wood" }
      );
      builder.prism(
        poleX,
        poleZ,
        landingY + 6.0,
        landingY + 6.3,
        0.12,
        0.02,
        4,
        { tile: "bronze" }
      );
      builder.box(
        poleX - 0.04,
        landingY + 5.7,
        poleZ - 1.0,
        poleX + 0.04,
        landingY + 5.78,
        poleZ + 1.0,
        {
          tile: "wood",
        }
      );
      twoSided.patch(
        [poleX, landingY + 3.2, poleZ - 0.95],
        [poleX, landingY + 3.2, poleZ + 0.95],
        [poleX, landingY + 5.7, poleZ + 0.95],
        [poleX, landingY + 5.7, poleZ - 0.95],
        { tile: "banner", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [side, 0, 0] }
      );
      world.cyl(poleX, poleZ, 0.12, landingY - 1.0, landingY + 6.0);
    }
  }
  // the forecourt at the foot, behind the houses, where the Pilgrim Gate stands over the first step
  // stone knights at the top, either side, looking down the stair
  for (const side of [-1, 1]) {
    statue(builder, world, side * (halfW + 3.4), KEEP_Y, STAIR_TOP - 2.2);
  }
  pilgrimGate(builder, twoSided, world, fires);
  return { landing2: [0, FLIGHTS[1].y1, (FLIGHTS[1].z1 + FLIGHTS[2].z0) / 2] };
}
export function pilgrimGate(
  builder: Builder,
  twoSided: Builder,
  world: World,
  fires: FireSpot[]
) {
  // the avenue from the square to the foot of the stair, where the bakery used to stand; the Pilgrim Gate at its end
  // (its flags are the ground itself, see paved()); a low stone kerb down either side
  for (const side of [-1, 1]) {
    builder.box(
      side * 6.0 - 0.14,
      0.85,
      -24.0,
      side * 6.0 + 0.14,
      1.14,
      -16.0,
      {
        tile: "stone",
        scale: 2,
        skip: ["bottom"],
      }
    );
    world.box(side * 6.0 - 0.14, 0.85, -24.0, side * 6.0 + 0.14, 1.14, -16.0, {
      cast: false,
    });
  }
  for (const side of [-1, 1]) {
    lamp(builder, world, side * 5.3, -21.0, 1.0);
  }
  const gz0 = -26.3,
    gz1 = -25.1,
    cast2 = (
      x0: number,
      y0: number,
      z0: number,
      x1: number,
      y1: number,
      z1: number,
      scale = 2
    ) => {
      builder.box(x0, y0, z0, x1, y1, z1, {
        tiles: { side: "castle", top: "castleTop" },
        scale,
        skip: ["bottom"],
      });
      world.box(x0, y0, z0, x1, y1, z1);
    };
  for (const [x0, x1] of [
    [-6.3, -5.0],
    [5.0, 6.2],
  ]) {
    cast2(x0, 0.9, gz0, x1, 6.9, gz1);
    builder.box(x0 - 0.12, 6.9, gz0 - 0.12, x1 + 0.12, 7.15, gz1 + 0.12, {
      tiles: { side: "stone", top: "castleTop" },
      scale: 2,
    });
  }
  cast2(-5.0, 5.7, gz0, 5.0, 6.9, gz1);
  for (let x = -6.3; x < 6.0; x += 1.05) {
    cast2(x, 7.15, gz0 + 0.15, x + 0.55, 7.75, gz1 - 0.15);
  }
  for (const [faceZ, normalZ] of [
    [gz1, 1],
    [gz0, -1],
  ]) {
    for (const side of [-1, 1]) {
      const pts: Vec3[] = [];
      for (let i = 0; i <= 7; i += 1) {
        const frac = i / 7,
          sweep = (Math.PI / 2) * 0.8;
        pts.push([
          side *
            (5.0 -
              (5.0 * (1 - Math.cos(frac * sweep))) / (1 - Math.cos(sweep))),
          4.3 + (1.4 * Math.sin(frac * sweep)) / Math.sin(sweep),
          faceZ + normalZ * 0.01,
        ]);
      }
      const corner = [side * 5.0, 5.7, faceZ + normalZ * 0.01];
      for (let i = 0; i < 7; i += 1) {
        builder.tri(
          corner,
          pts[i],
          pts[i + 1],
          [corner[0] / 2, corner[1] / 2],
          [pts[i][0] / 2, pts[i][1] / 2],
          [pts[i + 1][0] / 2, pts[i + 1][1] / 2],
          "castle",
          { want: [0, 0, normalZ] }
        );
      }
    }
  }
  for (const side of [-1, 1]) {
    decal(
      twoSided,
      [side * 5.65, 3.4, gz1 + 0.03],
      [0, 0, 1],
      1.1,
      3.6,
      "banner",
      {
        k: 1.05,
      }
    );
    builder.box(
      side * 4.9 - 0.05,
      3.7,
      gz1 - 0.05,
      side * 4.9 + 0.05,
      3.8,
      gz1 + 0.35,
      {
        tile: "iron",
      }
    );
    fires.push({
      p: [side * 4.9, 3.8, gz1 + 0.3],
      w: 0.35,
      h: 0.5,
      dir: [0, 0, 1],
    });
    world.lights.push({
      p: [side * 4.9, 4.1, gz1 + 0.9],
      col: new THREE.Color("#ff9a48"),
      k: 1.2,
      r: 6.5,
    });
  }
}
// the solid steps of one flight, each with its nosing
export function stairFlight(
  builder: Builder,
  world: World,
  flight: Flight,
  tiles: { top: string; side: string }
) {
  const { hw: halfW, steps, run, rise } = STAIR;
  for (let k = 0; k < steps; k += 1) {
    const za = flight.z0 - (k + 1) * run,
      zb = flight.z0 - k * run,
      top = flight.y0 + (k + 1) * rise;
    builder.box(-halfW, top - 0.9, za, halfW, top, zb, {
      tiles,
      scale: 2,
      skip: ["bottom", "e", "w"],
    });
    builder.box(-halfW, top - 0.07, zb, halfW, top + 0.01, zb + 0.06, {
      tile: "stone",
      scale: 2,
      skip: ["bottom"],
    }); // a nosing (in front, not lying over the tread)
    world.box(-halfW, top - 1.0, za, halfW, top, zb);
  }
}
// a sloping wall with a coping down one side of a flight, its pedestals at both ends
export function balustrade(
  builder: Builder,
  world: World,
  flight: Flight,
  side: number
) {
  const { hw: halfW, steps, run, rise } = STAIR,
    wallW = 0.55;
  const slopeY = (z: number) =>
    flight.y0 +
    ((flight.y1 - flight.y0) * (flight.z0 - z)) / (flight.z0 - flight.z1);
  const innerX = side * halfW,
    outerX = side * (halfW + wallW),
    at = (x: number, z: number, dy: number) => [x, slopeY(z) + dy, z];
  const { z0, z1 } = flight;
  builder.patch(
    at(innerX, z0, -0.9),
    at(innerX, z1, -0.9),
    at(innerX, z1, 1.05),
    at(innerX, z0, 1.05),
    {
      tile: "castle",
      nu: 4,
      nv: 1,
      uRep: (z0 - z1) / 2,
      vRep: 1.0,
      want: [-side, 0, 0],
    }
  );
  builder.patch(
    at(outerX, z0, -1.6),
    at(outerX, z1, -1.6),
    at(outerX, z1, 1.05),
    at(outerX, z0, 1.05),
    {
      tile: "castle",
      nu: 4,
      nv: 1,
      uRep: (z0 - z1) / 2,
      vRep: 1.3,
      want: [side, 0, 0],
    }
  );
  builder.patch(
    at(innerX - side * 0.08, z0, 1.05),
    at(innerX - side * 0.08, z1, 1.05),
    at(outerX + side * 0.08, z1, 1.05),
    at(outerX + side * 0.08, z0, 1.05),
    {
      tile: "castleTop",
      nu: 4,
      nv: 1,
      uRep: (z0 - z1) / 2,
      vRep: 0.3,
      want: [0, 1, 0],
    }
  );
  for (const [faceX, normalX] of [
    [innerX - side * 0.08, -side],
    [outerX + side * 0.08, side],
  ]) {
    builder.patch(
      at(faceX, z0, 0.9),
      at(faceX, z1, 0.9),
      at(faceX, z1, 1.05),
      at(faceX, z0, 1.05),
      {
        tile: "stone",
        nu: 2,
        nv: 1,
        uRep: 1,
        vRep: 0.1,
        want: [normalX, 0, 0],
      }
    );
  }
  for (let k = 0; k < steps; k += 1) {
    const za = z0 - (k + 1) * run,
      zb = z0 - k * run,
      top = flight.y0 + (k + 1) * rise;
    world.box(
      Math.min(innerX, outerX),
      top - 1.0,
      za,
      Math.max(innerX, outerX),
      top + 1.05,
      zb,
      {
        cast: false,
      }
    );
  }
  // pedestals at both ends of the flight
  for (const [z, y] of [
    [z0 + 0.4, flight.y0],
    [z1 - 0.4, flight.y1],
  ]) {
    const x = side * (halfW + wallW / 2);
    builder.box(x - 0.55, y - 0.6, z - 0.55, x + 0.55, y + 1.5, z + 0.55, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 2,
      skip: ["bottom"],
    });
    builder.box(x - 0.68, y + 1.5, z - 0.68, x + 0.68, y + 1.68, z + 0.68, {
      tiles: { side: "stone", top: "castleTop" },
      scale: 2,
    });
    world.box(x - 0.55, y - 0.6, z - 0.55, x + 0.55, y + 1.68, z + 0.55);
  }
}
