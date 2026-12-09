// The keep's curtain: the walls round the courtyard with the south and west
// gate passages left open, the machicolated outer edge and its merlons, the
// parapet along the wall-walk, and the buttresses down the outer faces.
import type { CastleBase, CastleCtx } from "./castle.ts";
import { KEEP_Y } from "../../content/heights.ts";
import { decal } from "@df/render/mesh/decal.ts";
import { rbox } from "@df/render/mesh/shapes.ts";
import { steps } from "@df/core/math/ring.ts";

// one outer face of the curtain wall: its run along `axis`, the fixed coordinate across it, and which way is out
interface WallEdge {
  a0: number;
  a1: number;
  fixed: number;
  axis: "x" | "z";
  out: number;
}
// a point on a wall edge: `along` it, `depth` out from its face, as [x, z]
type EdgePoint = (along: number, depth: number) => [number, number];

export function cWalls(c: CastleBase) {
  const { cast, halfWidth, northZ, southZ, top, wallThick } = c;

  // --- the curtain walls ---
  cast(-halfWidth, KEEP_Y - 5, southZ - wallThick, -2.8, top, southZ);
  cast(2.8, KEEP_Y - 5, southZ - wallThick, halfWidth, top, southZ);
  cast(-2.8, KEEP_Y + 6.5, southZ - wallThick, 2.8, top, southZ, {
    skip: [],
  });
  cast(-halfWidth, KEEP_Y - 5, northZ, halfWidth, top, northZ + wallThick);
  const westGateZ = -96,
    wg0 = westGateZ - 2.6,
    wg1 = westGateZ + 2.6; // the west gate's passage (the bridge comes in here)
  cast(
    -halfWidth,
    KEEP_Y - 5,
    northZ + wallThick,
    -halfWidth + wallThick,
    top,
    wg0
  );
  cast(
    -halfWidth,
    KEEP_Y - 5,
    wg1,
    -halfWidth + wallThick,
    top,
    southZ - wallThick
  );
  cast(-halfWidth, KEEP_Y + 5.5, wg0, -halfWidth + wallThick, top, wg1, {
    skip: [],
  });
  cast(
    halfWidth - wallThick,
    KEEP_Y - 5,
    northZ + wallThick,
    halfWidth,
    top,
    southZ - wallThick
  );
  const towers = [
    [-25.6, -64.4],
    [25.6, -64.4],
    [-25.6, -109.6],
    [25.6, -109.6],
  ];
  const nearTower = (x: number, z: number, pad = 5.0) =>
    towers.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < pad);
  const gateZone = (x: number, z: number) =>
    (z > southZ - 4 && Math.abs(x) < 9.5) ||
    (x < -halfWidth + 4 && Math.abs(z - westGateZ) < 6);
  return { westGateZ, wg0, wg1, towers, nearTower, gateZone };
}

export function cEdge(c: CastleCtx) {
  const { cast, deco, gateZone, halfWidth, nearTower, northZ, southZ, top } = c;

  // the outer edge: a machicolated band on corbels, and merlons on it
  const edges: WallEdge[] = [
    { a0: -halfWidth, a1: halfWidth, fixed: southZ, axis: "x", out: 1 },
    { a0: -halfWidth, a1: halfWidth, fixed: northZ, axis: "x", out: -1 },
    { a0: northZ, a1: southZ, fixed: -halfWidth, axis: "z", out: -1 },
    { a0: northZ, a1: southZ, fixed: halfWidth, axis: "z", out: 1 },
  ];
  const band = (edge: WallEdge, edgePoint: EdgePoint, along: number) => {
    const [x, z] = edgePoint(along + 0.5, 0.3);
    if (nearTower(x, z) || gateZone(x, z)) {
      return;
    }
    const [ax, az] = edgePoint(along, 0),
      [bx, bz] = edgePoint(along + 1.0, 0.6);
    deco(
      Math.min(ax, bx),
      top - 0.8,
      Math.min(az, bz),
      Math.max(ax, bx),
      top + 0.05,
      Math.max(az, bz)
    ); // the band
    const corbelWidth = 0.3,
      fixed0 = Math.min(edge.fixed, edge.fixed + 0.55 * edge.out),
      fixed1 = Math.max(edge.fixed, edge.fixed + 0.55 * edge.out);
    if (edge.axis === "x") {
      deco(
        along + 0.35,
        top - 1.9,
        fixed0,
        along + 0.35 + corbelWidth,
        top - 0.8,
        fixed1
      );
    } else {
      deco(
        fixed0,
        top - 1.9,
        along + 0.35,
        fixed1,
        top - 0.8,
        along + 0.35 + corbelWidth
      );
    }
  };
  const merlon = (edgePoint: EdgePoint, along: number) => {
    const [x, z] = edgePoint(along + 0.5, 0.3);
    if (nearTower(x, z, 5.4) || gateZone(x, z)) {
      return;
    }
    const [ax, az] = edgePoint(along, -0.1),
      [bx, bz] = edgePoint(along + 1.0, 0.6);
    cast(
      Math.min(ax, bx),
      top,
      Math.min(az, bz),
      Math.max(ax, bx),
      top + 1.3,
      Math.max(az, bz),
      { scale: 2, cast: false }
    );
  };
  for (const edge of edges) {
    const edgePoint: EdgePoint = (along, depth) =>
      edge.axis === "x"
        ? [along, edge.fixed + depth * edge.out]
        : [edge.fixed + depth * edge.out, along];
    steps(edge.a0 + 0.5, edge.a1 - 0.5, 1.0, (a) => {
      band(edge, edgePoint, a);
    });
    steps(edge.a0 + 0.6, edge.a1 - 1.0, 2.0, (a) => {
      merlon(edgePoint, a);
    });
  }
}

export function cParapet(c: CastleBase) {
  const { cast, halfWidth, northZ, southZ, top, wallThick } = c;

  // a parapet along the inside of the wall-walk, open where the stairs come up
  const stairGap = (x: number, z: number) =>
    Math.abs(Math.abs(x) - (halfWidth - wallThick / 2)) < 2 &&
    z < -81.5 &&
    z > -91.0;
  for (const [x0, z0, x1, z1] of [
    [
      -halfWidth + wallThick,
      southZ - wallThick,
      halfWidth - wallThick,
      southZ - wallThick + 0.45,
    ],
    [
      -halfWidth + wallThick,
      northZ + wallThick - 0.45,
      halfWidth - wallThick,
      northZ + wallThick,
    ],
    [
      -halfWidth + wallThick - 0.45,
      northZ + wallThick,
      -halfWidth + wallThick,
      southZ - wallThick,
    ],
    [
      halfWidth - wallThick,
      northZ + wallThick,
      halfWidth - wallThick + 0.45,
      southZ - wallThick,
    ],
  ]) {
    const along = x1 - x0 > z1 - z0,
      span = along ? x1 - x0 : z1 - z0,
      n = Math.round(span / 3);
    for (let i = 0; i < n; i += 1) {
      const seg0 = (along ? x0 : z0) + (i * span) / n,
        seg1 = seg0 + span / n - 0.02;
      const segBox = along ? [seg0, z0, seg1, z1] : [x0, seg0, x1, seg1],
        midX = (segBox[0] + segBox[2]) / 2,
        midZ = (segBox[1] + segBox[3]) / 2;
      if (stairGap(midX, midZ)) {
        continue;
      }
      cast(segBox[0], top, segBox[1], segBox[2], top + 0.9, segBox[3], {
        scale: 2,
        cast: false,
      });
    }
  }
}

export function cButtress(c: CastleCtx) {
  const { builder, cast, decals, halfWidth, northZ, southZ, top, westGateZ } =
    c;

  // buttresses down the outer faces
  for (const x of [-16, -11, 11, 16]) {
    cast(x - 0.9, KEEP_Y - 5, southZ, x + 0.9, top - 3, southZ + 1.3);
    rbox(builder, [x, top - 2.6, southZ + 0.5], [0.9, 0.75, 0.6], [0.6, 0, 0], {
      tile: "castle",
    });
  }
  for (const x of [-16, -6, 6, 16]) {
    cast(x - 0.9, KEEP_Y - 5, northZ - 1.3, x + 0.9, top - 3, northZ);
  }
  for (const z of [-78, -86]) {
    cast(-halfWidth - 1.3, KEEP_Y - 5, z - 0.9, -halfWidth, top - 3, z + 0.9);
  }
  for (const z of [-78, -88, -98]) {
    cast(halfWidth, KEEP_Y - 5, z - 0.9, halfWidth + 1.3, top - 3, z + 0.9);
  }
  // arrow slits and a few lit windows down the outer faces
  steps(-halfWidth + 4, halfWidth - 3, 4, (a) => {
    if (Math.abs(a) > 11) {
      decal(decals, [a, KEEP_Y + 4.5, southZ], [0, 0, 1], 0.9, 1.8, "slit");
    }
  });
  steps(northZ + 6, southZ - 5, 6, (a) => {
    if (Math.abs(a - westGateZ) > 6) {
      decal(
        decals,
        [-halfWidth, KEEP_Y + 4.5, a],
        [-1, 0, 0],
        0.9,
        1.8,
        "slit"
      );
    }
    decal(decals, [halfWidth, KEEP_Y + 4.5, a], [1, 0, 0], 0.9, 1.8, "slit");
  });
}
