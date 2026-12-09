// Roofs: the gable over a house with its slopes and end walls, chimneys, and the little roof
// over the notice board.
import type { Site } from "@df/runtime/world/site.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import { len, sub, mul } from "@df/core/math/vec3.ts";
import type { World } from "@df/sim/world.ts";
import type { Point3 } from "./types.ts";

// a gable roof's measurements, shared by both slopes
interface GableRoof {
  P: (along: number, y: number, across: number) => Point3;
  a0: number;
  a1: number;
  c0: number;
  c1: number;
  cm: number;
  half: number;
  yE: number;
  yR: number;
  oh: number;
  rise: number;
  roofTile: string;
}

// a gable roof; ridge along 'x' or 'z'
export function gable(
  builder: Builder,
  world: World,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  yEave: number,
  rise: number,
  ridge: string,
  overhang = 0.45,
  endTile = "plaster",
  roofTile = "roof"
) {
  const alongX = ridge === "x";
  const ridgeLo = (alongX ? x0 : z0) - overhang,
    ridgeHi = (alongX ? x1 : z1) + overhang,
    crossLo = alongX ? z0 : x0,
    crossHi = alongX ? z1 : x1,
    crossMid = (crossLo + crossHi) / 2,
    half = (crossHi - crossLo) / 2;
  const toWorld = (along: number, y: number, across: number) =>
    alongX ? [along, y, across] : [across, y, along];
  const eaveY = yEave - (overhang * rise) / half,
    ridgeY = yEave + rise;
  const roof: GableRoof = {
    P: toWorld,
    a0: ridgeLo,
    a1: ridgeHi,
    c0: crossLo,
    c1: crossHi,
    cm: crossMid,
    half,
    yE: eaveY,
    yR: ridgeY,
    oh: overhang,
    rise,
    roofTile,
  };
  for (const side of [1, -1]) {
    gableSlope(builder, roof, side);
  }
  // the gable ends (triangles above the wall)
  for (const endPos of [alongX ? x0 : z0, alongX ? x1 : z1]) {
    const sgn = endPos === (alongX ? x1 : z1) ? 1 : -1;
    const eaveLeft = toWorld(endPos, yEave, crossLo),
      eaveRight = toWorld(endPos, yEave, crossHi),
      apex = toWorld(endPos, ridgeY, crossMid);
    const uvf = (point: readonly number[]) => [
      (alongX ? point[2] : point[0]) / 2,
      point[1] / 2,
    ];
    builder.tri(
      eaveLeft,
      eaveRight,
      apex,
      uvf(eaveLeft),
      uvf(eaveRight),
      uvf(apex),
      endTile,
      { want: toWorld(sgn, 0, 0) }
    );
  }
  // ridge cap
  if (alongX) {
    builder.box(
      ridgeLo,
      ridgeY - 0.06,
      crossMid - 0.16,
      ridgeHi,
      ridgeY + 0.1,
      crossMid + 0.16,
      {
        tile: roofTile,
        hint: { k: 0.8 },
        skip: ["bottom"],
      }
    );
  } else {
    builder.box(
      crossMid - 0.16,
      ridgeY - 0.06,
      ridgeLo,
      crossMid + 0.16,
      ridgeY + 0.1,
      ridgeHi,
      {
        tile: roofTile,
        hint: { k: 0.8 },
        skip: ["bottom"],
      }
    );
  }
  // shadow caster for the roof
  if (alongX) {
    world.box(
      ridgeLo,
      yEave,
      crossLo - overhang,
      ridgeHi,
      yEave + rise * 0.6,
      crossHi + overhang,
      {
        solid: false,
      }
    );
  } else {
    world.box(
      crossLo - overhang,
      yEave,
      ridgeLo,
      crossHi + overhang,
      yEave + rise * 0.6,
      ridgeHi,
      {
        solid: false,
      }
    );
  }
}

// one slope of a gable roof: the slates, the boarding under them, the fascia and the barge boards
function gableSlope(
  builder: Pick<Builder, "patch">,
  roof: GableRoof,
  side: number
) {
  const {
    P: toWorld,
    a0: ridgeLo,
    a1: ridgeHi,
    c1: crossHi,
    c0: crossLo,
    cm: crossMid,
    half,
    yE: eaveY,
    yR: ridgeY,
    oh: overhang,
    rise,
    roofTile,
  } = roof;
  const eaveCross = side > 0 ? crossHi + overhang : crossLo - overhang;
  const eaveStart = toWorld(ridgeLo, eaveY, eaveCross),
    eaveEnd = toWorld(ridgeHi, eaveY, eaveCross),
    ridgeEnd = toWorld(ridgeHi, ridgeY, crossMid),
    ridgeStart = toWorld(ridgeLo, ridgeY, crossMid);
  const want = toWorld(0, 1, ((side * rise) / half) * 0.5 + side * 0.4);
  builder.patch(eaveStart, eaveEnd, ridgeEnd, ridgeStart, {
    tile: roofTile,
    want,
    uRep: (ridgeHi - ridgeLo) / 2,
    vRep: len(sub(ridgeStart, eaveStart)) / 2,
    cell: 1.6,
  });
  builder.patch(eaveStart, eaveEnd, ridgeEnd, ridgeStart, {
    tile: "wood",
    want: mul(want, -1),
    uRep: (ridgeHi - ridgeLo) / 2,
    vRep: len(sub(ridgeStart, eaveStart)) / 2,
    cell: 2,
    hint: { k: 0.8 },
  });
  // fascia board along the eave, and the barge boards along the gable edges
  builder.patch(
    toWorld(ridgeLo, eaveY - 0.16, eaveCross),
    toWorld(ridgeHi, eaveY - 0.16, eaveCross),
    toWorld(ridgeHi, eaveY, eaveCross),
    toWorld(ridgeLo, eaveY, eaveCross),
    {
      tile: "wood",
      want: toWorld(0, 0, side),
      uRep: (ridgeHi - ridgeLo) / 2,
      vRep: 0.1,
    }
  );
  for (const endPos of [ridgeLo, ridgeHi]) {
    builder.patch(
      toWorld(endPos, eaveY - 0.16, eaveCross),
      toWorld(endPos, ridgeY - 0.16, crossMid),
      toWorld(endPos, ridgeY, crossMid),
      toWorld(endPos, eaveY, eaveCross),
      {
        tile: "wood",
        want: toWorld(endPos === ridgeHi ? 1 : -1, 0, 0),
        uRep: 1.5,
        vRep: 0.1,
        nu: 1,
        nv: 1,
      }
    );
  }
}

// a notice board's little roof: a narrow slate gable just wider than the board, boarded underneath, closed at the ends
export function noticeRoof(builder: Builder, x: number, z: number) {
  const halfW = 0.36,
    eaveY = 2.44,
    ridgeY = 2.72,
    zStart = z - 1.2,
    zEnd = z + 1.2,
    slopeLen = Math.hypot(halfW, ridgeY - eaveY);
  for (const side of [1, -1]) {
    const eaveStart = [x + side * halfW, eaveY, zStart],
      eaveEnd = [x + side * halfW, eaveY, zEnd],
      ridgeEnd = [x, ridgeY, zEnd],
      ridgeStart = [x, ridgeY, zStart],
      want = [side * 0.6, 0.8, 0];
    builder.patch(eaveStart, eaveEnd, ridgeEnd, ridgeStart, {
      tile: "roof",
      want,
      uRep: (zEnd - zStart) / 2,
      vRep: slopeLen / 2,
      nu: 2,
      nv: 1,
    });
    builder.patch(eaveStart, eaveEnd, ridgeEnd, ridgeStart, {
      tile: "wood",
      want: mul(want, -1),
      uRep: (zEnd - zStart) / 2,
      vRep: slopeLen / 2,
      nu: 2,
      nv: 1,
      hint: { k: 0.8 },
    });
  }
  for (const endZ of [zStart, zEnd]) {
    const left = [x - halfW, eaveY, endZ],
      right = [x + halfW, eaveY, endZ],
      apex = [x, ridgeY, endZ],
      uvOf = (point: readonly number[]) => [point[0] / 2, point[1] / 2];
    builder.tri(
      left,
      right,
      apex,
      uvOf(left),
      uvOf(right),
      uvOf(apex),
      "wood",
      {
        want: [0, 0, endZ < z ? -1 : 1],
      }
    );
  }
  builder.box(
    x - 0.05,
    ridgeY - 0.03,
    zStart - 0.02,
    x + 0.05,
    ridgeY + 0.04,
    zEnd + 0.02,
    {
      tile: "wood",
      hint: { k: 0.8 },
      skip: ["bottom"],
    }
  );
}

export function chimney(
  builder: Pick<Builder, "box">,
  world: Pick<World, "box">,
  chimneys: Site["chimneys"],
  [cx, cz]: readonly [number, number],
  eaveY: number,
  rise: number
) {
  builder.box(
    cx - 0.35,
    eaveY - 0.2,
    cz - 0.35,
    cx + 0.35,
    eaveY + rise + 0.9,
    cz + 0.35,
    {
      tile: "stone",
      skip: ["bottom"],
    }
  );
  builder.box(
    cx - 0.42,
    eaveY + rise + 0.9,
    cz - 0.42,
    cx + 0.42,
    eaveY + rise + 1.05,
    cz + 0.42,
    { tile: "stone", hint: { k: 0.9 } }
  );
  world.box(
    cx - 0.35,
    eaveY,
    cz - 0.35,
    cx + 0.35,
    eaveY + rise + 1.05,
    cz + 0.35,
    {
      solid: false,
    }
  );
  chimneys.push([cx, eaveY + rise + 1.1, cz]);
}

/** a verdigris spire's parts, each [y0, y1, ...radii] in absolute heights */
export interface SpireCap {
  /** the teal cone, from its foot (radius r) up to its point */
  cone: [y0: number, y1: number, r: number];
  /** the bronze band round the cone's foot, and its uRep */
  band?: [y0: number, y1: number, r0: number, r1: number, uRep: number];
  /** the iron finial, foot and tip radius */
  finial: [y0: number, y1: number, r0: number, r1: number];
  /** the cone's (and band's) sides and first angle */
  sides: number;
  a0?: number;
  /** the cone's texture repeats */
  uRep: number;
  vRep: number;
}

// a tower's spire: the teal cone, the bronze band at its foot, the iron finial on its point
export function spireCap(
  builder: Builder,
  x: number,
  z: number,
  cap: SpireCap
) {
  const { cone, band, finial, sides, a0 } = cap;
  builder.prism(x, z, cone[0], cone[1], cone[2], 0.0, sides, {
    tile: "roofTeal",
    uRep: cap.uRep,
    vRep: cap.vRep,
    a0,
  });
  if (band) {
    builder.prism(x, z, band[0], band[1], band[2], band[3], sides, {
      tile: "bronze",
      top: false,
      uRep: band[4],
      vRep: 0.2,
      a0,
    });
  }
  builder.prism(x, z, finial[0], finial[1], finial[2], finial[3], 4, {
    tile: "iron",
  });
}
