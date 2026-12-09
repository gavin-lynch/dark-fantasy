// The keep's grand stairs: two flights and a landing up inside each side wall
// to the wall-walk, with a parapet on the open side and a blind arch beneath.
import { solidBox } from "@df/runtime/world/solid.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";
import { KEEP, KEEP_Y } from "../../content/heights.ts";
import { brazier } from "../shared/furniture.ts";
import { decal } from "@df/render/mesh/decal.ts";
import { GLOW } from "../shared/structures.ts";
import type { FireSpot } from "../shared/types.ts";

export function castleStair(
  builder: Builder,
  world: World,
  decals: Builder,
  fires: FireSpot[],
  sign: number
) {
  const { X: halfWidth, ZS: southZ, T: wallThick } = KEEP;
  const wallX = sign * (halfWidth - wallThick),
    innerX = sign * (halfWidth - wallThick - 3.0),
    xMin = Math.min(wallX, innerX),
    xMax = Math.max(wallX, innerX),
    xp0 = sign < 0 ? xMax : xMin - 0.45,
    xp1 = xp0 + 0.45;
  const stepsPerFlight = 11,
    rise = 10 / 22,
    run = 0.56;
  let z = southZ - wallThick - 4.0,
    y = KEEP_Y;
  const step = (z0: number, z1: number, y1: number) => {
    solidBox(builder, world, xMin, KEEP_Y - 0.5, z0, xMax, y1, z1, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 2,
      skip: ["bottom"],
    });
    world.box(xp0, y1, z0, xp1, y1 + 0.95, z1, { cast: false });
  };
  // the open side: one masonry wall from the courtyard up to a coping that follows the flight (or lies level on a landing)
  const pxo = sign < 0 ? xp1 : xp0,
    pxi = sign < 0 ? xp0 : xp1,
    side = (
      zStart: number,
      yStart: number,
      zEnd: number,
      yEnd: number,
      level = false
    ) =>
      stairSide(
        builder,
        sign,
        pxo,
        pxi,
        rise,
        zStart,
        yStart,
        zEnd,
        yEnd,
        level
      );
  for (let flight = 0; flight < 2; flight += 1) {
    const z0 = z,
      y0 = y;
    for (let i = 0; i < stepsPerFlight; i += 1) {
      y += rise;
      step(z - run, z, y);
      z -= run;
    }
    side(z0, y0, z, y);
    if (flight === 0) {
      step(z - 3.0, z, y);
      side(z, y, z - 3.0, y, true);
      decal(
        decals,
        [wallX, y + 2.4, z - 1.5],
        [-sign, 0, 0],
        0.9,
        1.9,
        "castleWin",
        GLOW
      );
      brazier(builder, world, fires, wallX - sign * 0.6, y, z - 1.5, 0.7);
      z -= 3.0;
    }
  }
  // the head of the stair: a landing level with the wall-walk (open to it on the wall side), walled at its end
  step(z - 2.0, z, y);
  side(z, y, z - 2.0, y, true);
  solidBox(builder, world, xMin, y, z - 2.45, xMax, y + 0.95, z - 2.0, {
    tiles: { side: "castle", top: "castleTop" },
    scale: 2,
  });
  builder.box(
    xMin - 0.06,
    y + 0.95,
    z - 2.51,
    xMax + 0.06,
    y + 1.07,
    z - 1.94,
    {
      tile: "stone",
      scale: 2,
    }
  );
  world.box(xp0, y, z - 2.0, xp1, y + 0.95, z, { cast: false });
  // a blind arch under the first flight
  decal(
    decals,
    [sign < 0 ? xMax : xMin, KEEP_Y + 1.45, southZ - wallThick - 8.5],
    [-sign, 0, 0],
    1.6,
    2.5,
    "gate"
  );
}

// the open side of a stair: one masonry wall from the courtyard up to a coping that follows the flight (or lies level on a landing)
export function stairSide(
  builder: Builder,
  sign: number,
  pxo: number,
  pxi: number,
  rise: number,
  zStart: number,
  yStart: number,
  zEnd: number,
  yEnd: number,
  level: boolean
) {
  const coping = (z: number) =>
      level
        ? yStart + 0.95
        : yStart +
          ((yEnd - yStart) * (zStart - z)) / (zStart - zEnd) +
          rise * 0.5 +
          0.95,
    innerBottom = (z: number) => coping(z) - 1.4;
  const wallOpts = {
    tile: "castle",
    uv: "world",
    uDir: [0, 0, -1],
    vDir: [0, 1, 0],
    scale: 2,
    nu: 3,
    nv: 4,
  };
  builder.patch(
    [pxo, KEEP_Y - 0.5, zStart],
    [pxo, KEEP_Y - 0.5, zEnd],
    [pxo, coping(zEnd), zEnd],
    [pxo, coping(zStart), zStart],
    { ...wallOpts, want: [-sign, 0, 0] }
  );
  builder.patch(
    [pxi, innerBottom(zEnd), zEnd],
    [pxi, innerBottom(zStart), zStart],
    [pxi, coping(zStart), zStart],
    [pxi, coping(zEnd), zEnd],
    { ...wallOpts, nv: 1, want: [sign, 0, 0] }
  );
  const copeX0 = Math.min(pxo, pxi) - 0.06,
    copeX1 = Math.max(pxo, pxi) + 0.06;
  builder.patch(
    [copeX0, coping(zStart) + 0.12, zStart],
    [copeX1, coping(zStart) + 0.12, zStart],
    [copeX1, coping(zEnd) + 0.12, zEnd],
    [copeX0, coping(zEnd) + 0.12, zEnd],
    {
      tile: "castleTop",
      nu: 2,
      nv: 1,
      uRep: 0.3,
      vRep: Math.abs(zStart - zEnd) / 2,
      want: [0, 1, 0],
    }
  );
  for (const [endZ, normalZ] of [
    [zStart, 1],
    [zEnd, -1],
  ]) {
    builder.patch(
      [copeX0, coping(endZ), endZ],
      [copeX1, coping(endZ), endZ],
      [copeX1, coping(endZ) + 0.12, endZ],
      [copeX0, coping(endZ) + 0.12, endZ],
      {
        tile: "stone",
        nu: 1,
        nv: 1,
        uRep: 0.3,
        vRep: 0.1,
        want: [0, 0, normalZ],
      }
    );
  }
  for (const [edgeX, normalX] of [
    [copeX0, -1],
    [copeX1, 1],
  ]) {
    builder.patch(
      [edgeX, coping(zStart), zStart],
      [edgeX, coping(zEnd), zEnd],
      [edgeX, coping(zEnd) + 0.12, zEnd],
      [edgeX, coping(zStart) + 0.12, zStart],
      {
        tile: "stone",
        nu: 2,
        nv: 1,
        uRep: Math.abs(zStart - zEnd) / 2,
        vRep: 0.1,
        want: [normalX, 0, 0],
      }
    );
  }
  for (const [endZ, normalZ] of [
    [zStart, 1],
    [zEnd, -1],
  ]) {
    builder.patch(
      [pxo, KEEP_Y - 0.5, endZ],
      [pxi, KEEP_Y - 0.5, endZ],
      [pxi, coping(endZ), endZ],
      [pxo, coping(endZ), endZ],
      {
        tile: "castle",
        nu: 1,
        nv: 3,
        uRep: 0.25,
        vRep: (coping(endZ) - KEEP_Y) / 2,
        want: [0, 0, normalZ],
      }
    );
  }
}
