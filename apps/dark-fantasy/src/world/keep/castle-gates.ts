// The keep's gates: the gatehouse with its pointed arch and the portcullis
// drawn up, and the west gate out over the gorge where the bridge comes in.
import type { CastleBase, CastleCtx } from "./castle.ts";
import { KEEP_Y } from "../../content/heights.ts";
import { brazier } from "../shared/furniture.ts";
import { decal } from "@df/render/mesh/decal.ts";
import { archSpandrels } from "../shared/arches.ts";
import { GLOW } from "../shared/walls.ts";
import type { Point3 } from "../shared/types.ts";
import { steps } from "@df/core/math/ring.ts";
import { wallTorch } from "@df/runtime/rooms/kit.ts";

export function cGate(c: CastleBase) {
  const {
    builder,
    cast,
    decals,
    deco,
    fires,
    southZ,
    twoSided,
    wallThick,
    world,
  } = c;

  // --- the gatehouse ---
  const GZ0 = southZ - 0.2,
    GZ1 = southZ + 6.4;
  const gateMerlons = (side: number, xMin: number, xMax: number) => {
    steps(xMin + 0.4, xMax - 0.3, 0.9, (a) => {
      deco(a, KEEP_Y + 13.0, GZ1, a + 0.3, KEEP_Y + 14, GZ1 + 0.4);
    });
    steps(xMin - 0.3, xMax, 1.6, (a) => {
      cast(a, KEEP_Y + 15, GZ1 - 0.25, a + 0.9, KEEP_Y + 16.4, GZ1 + 0.4, {
        scale: 2,
        cast: false,
      });
    });
    steps(GZ0 + 0.4, GZ1 - 0.6, 1.6, (a) => {
      const merlonX = side < 0 ? xMin - 0.4 : xMax - 0.3;
      cast(merlonX, KEEP_Y + 15, a, merlonX + 0.7, KEEP_Y + 16.4, a + 0.9, {
        scale: 2,
        cast: false,
      });
    });
  };
  const gateTower = (side: number) => {
    const xMin = side < 0 ? -8.6 : 2.8,
      xMax = side < 0 ? -2.8 : 8.6;
    cast(xMin, KEEP_Y - 5, GZ0, xMax, KEEP_Y + 15, GZ1);
    deco(xMin - 0.4, KEEP_Y + 14, GZ0, xMax + 0.4, KEEP_Y + 15, GZ1 + 0.4);
    gateMerlons(side, xMin, xMax);
    decal(
      twoSided,
      [side * 5.7, KEEP_Y + 8.0, GZ1 + 0.03],
      [0, 0, 1],
      2.8,
      7.6,
      "banner",
      {
        k: 1.05,
      }
    );
    decal(
      decals,
      [side * 5.7, KEEP_Y + 12.4, GZ1],
      [0, 0, 1],
      0.9,
      1.9,
      "castleWin",
      GLOW
    );
    decal(
      decals,
      [side < 0 ? xMin : xMax, KEEP_Y + 7, (GZ0 + GZ1) / 2],
      [side, 0, 0],
      0.9,
      1.8,
      "slit"
    );
    brazier(builder, world, fires, side * 5.8, KEEP_Y, GZ1 + 3.2, 1.2);
  };
  for (const side of [-1, 1]) {
    gateTower(side);
  }
  cast(-2.8, KEEP_Y + 6.5, GZ0, 2.8, KEEP_Y + 15, GZ1, { skip: [] });
  steps(-2.8, 2.6, 0.9, (a) => {
    deco(a + 0.1, KEEP_Y + 13.0, GZ1, a + 0.4, KEEP_Y + 14, GZ1 + 0.4);
  });
  deco(-2.8, KEEP_Y + 14, GZ1, 2.8, KEEP_Y + 15, GZ1 + 0.4);
  // the pointed arch: spandrels in the top corners of the opening, front and back
  const gateSpandrels = (faceZ: number, normalZ: number) =>
    archSpandrels(builder, {
      faceZ,
      normalZ,
      halfW: 2.8,
      springY: KEEP_Y + 3.9,
      rise: KEEP_Y + 6.5 - (KEEP_Y + 3.9),
      cornerY: KEEP_Y + 6.5,
      sweep: 0.86,
      uvScale: 3,
    });
  gateSpandrels(GZ1, 1);
  gateSpandrels(southZ - wallThick, -1);
  twoSided.patch(
    [-2.8, KEEP_Y + 3.4, southZ + 2.4],
    [2.8, KEEP_Y + 3.4, southZ + 2.4],
    [2.8, KEEP_Y + 6.5, southZ + 2.4],
    [-2.8, KEEP_Y + 6.5, southZ + 2.4],
    { tile: "portcullis", nu: 2, nv: 1, uRep: 2.8, vRep: 1 }
  );
  for (const side of [-1, 1]) {
    builder.box(
      side * 2.8 - 0.2 * (side > 0 ? 1 : 0),
      KEEP_Y + 2.5,
      southZ - 1.05,
      side * 2.8 + 0.2 * (side < 0 ? 1 : 0),
      KEEP_Y + 2.75,
      southZ - 0.75,
      { tile: "iron" }
    );
    wallTorch(
      fires,
      world.lights,
      {
        p: [side * 2.62, KEEP_Y + 2.9, southZ - 0.9],
        w: 0.35,
        h: 0.5,
        dir: [1, 0, 0],
      },
      { p: [side * 2.0, KEEP_Y + 3.1, southZ - 0.9], k: 1.3, r: 6.5 }
    );
  }
  decal(
    twoSided,
    [0, KEEP_Y + 9.8, southZ - wallThick - 0.03],
    [0, 0, -1],
    2.6,
    4.6,
    "banner",
    {
      k: 1.05,
    }
  );
}

export function cWest(c: CastleCtx) {
  const {
    builder,
    cast,
    decals,
    deco,
    fires,
    halfWidth,
    twoSided,
    wallThick,
    westGateZ,
    wg0,
    wg1,
    world,
  } = c;

  // --- the west gate: two towers out over the gorge's edge, the arch between them, the bridge coming straight in ---
  const WX0 = -halfWidth - 4.6,
    WX1 = -halfWidth + 0.2;
  const westTower = (zMin: number, zMax: number) => {
    cast(WX0, KEEP_Y - 6, zMin, WX1, KEEP_Y + 13, zMax);
    deco(WX0 - 0.4, KEEP_Y + 12, zMin - 0.4, WX1, KEEP_Y + 13, zMax + 0.4);
    steps(zMin - 0.3, zMax, 1.5, (a) => {
      cast(WX0 - 0.4, KEEP_Y + 13, a, WX0 + 0.3, KEEP_Y + 14.3, a + 0.8, {
        scale: 2,
        cast: false,
      });
    });
    steps(zMin + 0.4, zMax - 0.3, 0.9, (a) => {
      deco(WX0 - 0.4, KEEP_Y + 11, a, WX0, KEEP_Y + 12, a + 0.3);
    });
    decal(
      twoSided,
      [WX0 - 0.03, KEEP_Y + 6.6, (zMin + zMax) / 2],
      [-1, 0, 0],
      2.0,
      6.2,
      "banner",
      { k: 1.05 }
    );
    decal(
      decals,
      [WX0, KEEP_Y + 10.4, (zMin + zMax) / 2],
      [-1, 0, 0],
      0.8,
      1.7,
      "castleWin",
      GLOW
    );
  };
  for (const [zMin, zMax] of [
    [wg0 - 2.6, wg0],
    [wg1, wg1 + 2.6],
  ]) {
    westTower(zMin, zMax);
  }
  cast(WX0, KEEP_Y + 5.5, wg0, WX1, KEEP_Y + 13, wg1, { skip: [] });
  steps(wg0, wg1 - 0.5, 1.5, (z) => {
    cast(WX0 - 0.4, KEEP_Y + 13, z + 0.2, WX0 + 0.3, KEEP_Y + 14.3, z + 1.0, {
      scale: 2,
      cast: false,
    });
  });
  deco(WX0 - 0.4, KEEP_Y + 12, wg0, WX0, KEEP_Y + 13, wg1);
  const westArch = (faceX: number, normalX: number) => {
    for (const side of [-1, 1]) {
      const pts: Point3[] = [];
      for (let i = 0; i <= 7; i += 1) {
        const t = i / 7,
          sweep = (Math.PI / 2) * 0.86;
        pts.push([
          faceX + normalX * 0.01,
          KEEP_Y + 3.4 + (2.1 * Math.sin(t * sweep)) / Math.sin(sweep),
          westGateZ +
            side *
              (2.6 - (2.6 * (1 - Math.cos(t * sweep))) / (1 - Math.cos(sweep))),
        ]);
      }
      const corner = [
        faceX + normalX * 0.01,
        KEEP_Y + 5.5,
        westGateZ + side * 2.6,
      ];
      for (let i = 0; i < 7; i += 1) {
        builder.tri(
          corner,
          pts[i],
          pts[i + 1],
          [corner[2] / 3, corner[1] / 3],
          [pts[i][2] / 3, pts[i][1] / 3],
          [pts[i + 1][2] / 3, pts[i + 1][1] / 3],
          "castle",
          { want: [normalX, 0, 0] }
        );
      }
    }
  };
  for (const [faceX, normalX] of [
    [WX0, -1],
    [-halfWidth + wallThick, 1],
  ]) {
    westArch(faceX, normalX);
  }
  twoSided.patch(
    [-halfWidth - 1.6, KEEP_Y + 3.0, wg0],
    [-halfWidth - 1.6, KEEP_Y + 3.0, wg1],
    [-halfWidth - 1.6, KEEP_Y + 5.5, wg1],
    [-halfWidth - 1.6, KEEP_Y + 5.5, wg0],
    { tile: "portcullis", nu: 2, nv: 1, uRep: 2.6, vRep: 1 }
  );
  for (const side of [-1, 1]) {
    wallTorch(
      fires,
      world.lights,
      {
        p: [-halfWidth + 1.5, KEEP_Y + 2.9, westGateZ + side * 2.42],
        w: 0.35,
        h: 0.5,
        dir: [0, 0, 1],
      },
      {
        p: [-halfWidth + 1.5, KEEP_Y + 3.1, westGateZ + side * 1.8],
        k: 1.2,
        r: 6,
      }
    );
  }
}
