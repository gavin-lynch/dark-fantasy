// The building vocabulary: walls with their cells (windows, doors, their own tiles), gable roofs,
// whole cottages you can walk into, their door steps and lamps, timbers, chimneys and the notice
// board's roof. The graveyard, the keep, the bridge and the houses are assembled from these, the
// tilted boxes of shapes.ts and the furniture of furniture.ts.
import { lanternGlass } from "./furniture.ts";
import type { Site } from "@df/runtime/world/site.ts";
import { rectFaces } from "@df/core/math/frames.ts";
import { solidBox } from "@df/runtime/world/solid.ts";
import * as THREE from "three";
import type { Builder } from "@df/render/mesh/builder.ts";
import { add, cross, len, mul, sub } from "@df/core/math/vec3.ts";
import type { World } from "@df/sim/world.ts";
import type { WallFace } from "@df/core/math/frames.ts";
import type { Hint, OpenMap, OpenSlot, Point3 } from "./types.ts";

// one wall's run of cells: its start corner, the direction along it, the cell width and its outward normal
interface WallFrame {
  o: Point3;
  u: Point3;
  cw: number;
  want: Point3;
}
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
interface DoorStepBounds {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  base: number;
  y0: number;
}

export const GLOW = { mode: 2, k: 0.95 }; // a lit window: drawn at full brightness
// walls as a grid of 1.25 m cells, so windows and doors are their own tiles (no decals to flicker)
export function walls(
  builder: Pick<Builder, "patch" | "box">,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y0: number,
  wallH: number,
  open: OpenMap = {}
) {
  const rows = [0.8, 1.25, wallH - 2.05];
  for (const [face, { o: start, u: along, L: wallLen }] of Object.entries(
    rectFaces(x0, z0, x1, z1, y0)
  )) {
    const cols = Math.max(1, Math.round(wallLen / 1.25)),
      cellW = wallLen / cols,
      want = cross(along, [0, 1, 0]);
    const ops = (open[face] || []).map((slot) => ({
      ...slot,
      col: Math.min(cols - 1, Math.floor(slot.at * cols)),
    }));
    for (let colIndex = 0; colIndex < cols; colIndex += 1) {
      wallColumn(
        builder,
        { o: start, u: along, cw: cellW, want },
        colIndex,
        ops,
        rows,
        y0
      );
    }
  }
}
// one column of a wall: its cells from the ground up (a door covers the first two rows)
function wallColumn(
  builder: Pick<Builder, "patch" | "box">,
  frame: WallFrame,
  colIndex: number,
  ops: OpenSlot[],
  rows: number[],
  y0: number
) {
  let y = y0;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    y += wallCell(
      builder,
      frame,
      colIndex,
      rowIndex,
      rows,
      ops.find((slot) => slot.col === colIndex),
      y
    );
  }
}
// one wall cell at height y; returns how far up it reaches (0 if a door already covers it)
function wallCell(
  builder: Pick<Builder, "patch" | "box">,
  frame: WallFrame,
  colIndex: number,
  rowIndex: number,
  rows: number[],
  slot: OpenSlot | undefined,
  y: number
) {
  const { o: start, u: along, cw: cellW, want } = frame;
  const rowH = rows[rowIndex];
  let tile = "plaster",
    uvMode = "world",
    cellH = rowH,
    hint: Hint | undefined;
  if (slot && slot.k === "door") {
    if (rowIndex === 0) {
      tile = "door";
      uvMode = "cell";
      cellH = rows[0] + rows[1];
    } else if (rowIndex === 1) {
      return 0;
    }
  } // the door already covers this row (and moved y past it)
  if (
    slot &&
    slot.k === "window" &&
    (rowIndex === 1 || (rowIndex === 2 && slot.up))
  ) {
    tile = slot.dark ? "windowIn" : "window";
    uvMode = "cell";
    hint = slot.dark ? undefined : GLOW;
  }
  const bottomLeft = add(start, mul(along, colIndex * cellW));
  bottomLeft[1] = y;
  const bottomRight = add(bottomLeft, mul(along, cellW)),
    topRight = add(bottomRight, [0, cellH, 0]),
    topLeft = add(bottomLeft, [0, cellH, 0]);
  builder.patch(bottomLeft, bottomRight, topRight, topLeft, {
    tile,
    uv: uvMode,
    uDir: along,
    vDir: [0, 1, 0],
    scale: 2,
    nu: 1,
    nv: uvMode === "cell" ? 1 : Math.ceil(cellH / 1.3),
    want,
    hint,
  });
  if (tile === "window") {
    windowBox(builder, bottomLeft, along, cellW, want);
  }
  return cellH;
}
// a window box of flowers under it
function windowBox(
  builder: Pick<Builder, "box">,
  corner: readonly number[],
  along: readonly number[],
  cellW: number,
  want: readonly number[]
) {
  const boxStart = add(add(corner, mul(along, cellW * 0.1)), [0, -0.22, 0]),
    boxEnd = add(add(corner, mul(along, cellW * 0.9)), mul(want, 0.3));
  builder.box(
    Math.min(boxStart[0], boxEnd[0]),
    boxStart[1],
    Math.min(boxStart[2], boxEnd[2]),
    Math.max(boxStart[0], boxEnd[0]),
    corner[1] + 0.02,
    Math.max(boxStart[2], boxEnd[2]),
    { tiles: { top: "flowers", side: "wood" }, skip: ["bottom"] }
  );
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
// a timber-framed house: stone plinth, black oak corner posts and a jetty beam, a steep slate roof, lit windows
export function house(
  builder: Builder,
  world: World,
  chimneys: Site["chimneys"],
  spec: {
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    wallH?: number;
    rise?: number;
    ridge?: string;
    open?: OpenMap;
    base?: number;
    roof?: string;
    chimney?: [number, number];
  }
) {
  const {
    x0,
    z0,
    x1,
    z1,
    wallH = 3.0,
    rise = 2.6,
    ridge = "x",
    open = {},
  } = spec;
  const base =
    spec.base ??
    Math.max(
      world.H(x0, z0),
      world.H(x1, z0),
      world.H(x0, z1),
      world.H(x1, z1),
      1.0
    );
  builder.box(
    x0 - 0.12,
    base - 1.6,
    z0 - 0.12,
    x1 + 0.12,
    base + 0.32,
    z1 + 0.12,
    {
      tile: "stone",
      skip: ["bottom"],
    }
  );
  const y0 = base + 0.32,
    y1 = y0 + wallH;
  walls(builder, x0, z0, x1, z1, y0, wallH, open);
  timbers(builder, x0, z0, x1, z1, y0, y1);
  gable(
    builder,
    world,
    x0,
    z0,
    x1,
    z1,
    y1,
    rise,
    ridge,
    0.45,
    "plaster",
    spec.roof ?? "roof"
  );
  world.box(x0 - 0.12, base - 1.6, z0 - 0.12, x1 + 0.12, y1, z1 + 0.12);
  // a stone step in front of each door
  for (const [face, list] of Object.entries(open) as [WallFace, OpenSlot[]][]) {
    for (const slot of list) {
      if (slot.k === "door") {
        doorStep(builder, world, { x0, z0, x1, z1, base, y0 }, face, slot);
      }
    }
  }
  if (spec.chimney) {
    chimney(builder, world, chimneys, spec.chimney, y1, rise);
  }
  return { base, y0, y1 };
}
// a stone step in front of a door, and a lamp over it
function doorStep(
  builder: Pick<Builder, "box" | "prism">,
  world: Pick<World, "box" | "lights">,
  bounds: DoorStepBounds,
  face: WallFace,
  slot: OpenSlot
) {
  const { x0, z0, x1, z1, base, y0 } = bounds;
  const wallLen = face === "s" || face === "n" ? x1 - x0 : z1 - z0,
    cols = Math.max(1, Math.round(wallLen / 1.25)),
    cellW = wallLen / cols,
    col = Math.min(cols - 1, Math.floor(slot.at * cols));
  const doorOffset =
    (face === "s" || face === "w" ? col + 0.5 : cols - col - 0.5) * cellW;
  let stepRect: number[] | undefined;
  if (face === "s") {
    stepRect = [
      x0 + doorOffset - 0.8,
      z1 + 0.12,
      x0 + doorOffset + 0.8,
      z1 + 0.75,
    ];
  }
  if (face === "n") {
    stepRect = [
      x0 + doorOffset - 0.8,
      z0 - 0.75,
      x0 + doorOffset + 0.8,
      z0 - 0.12,
    ];
  }
  if (face === "e") {
    stepRect = [
      x1 + 0.12,
      z0 + doorOffset - 0.8,
      x1 + 0.75,
      z0 + doorOffset + 0.8,
    ];
  }
  if (face === "w") {
    stepRect = [
      x0 - 0.75,
      z0 + doorOffset - 0.8,
      x0 - 0.12,
      z0 + doorOffset + 0.8,
    ];
  }
  if (!stepRect) {
    throw new Error(`doorStep: no wall face "${face}"`);
  }
  solidBox(
    builder,
    world,
    stepRect[0],
    base - 0.6,
    stepRect[1],
    stepRect[2],
    base + 0.16,
    stepRect[3],
    { tile: "stone", skip: ["bottom"] }
  );
  const doorFrame = {
    s: [
      [x0 + doorOffset, z1],
      [1, 0],
      [0, 1],
    ],
    n: [
      [x0 + doorOffset, z0],
      [-1, 0],
      [0, -1],
    ],
    e: [
      [x1, z0 + doorOffset],
      [0, -1],
      [1, 0],
    ],
    w: [
      [x0, z0 + doorOffset],
      [0, 1],
      [-1, 0],
    ],
  }[face];
  doorLamp(
    builder,
    world,
    [
      doorFrame[0][0] + doorFrame[1][0] * 0.95,
      y0 + 2.1,
      doorFrame[0][1] + doorFrame[1][1] * 0.95,
    ],
    [doorFrame[2][0], 0, doorFrame[2][1]]
  );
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

// a little iron lantern on a bracket by a door
export function doorLamp(
  builder: Pick<Builder, "box" | "prism">,
  world: Pick<World, "lights">,
  mount: readonly number[],
  out: readonly number[]
) {
  const lampPos = add(mount, mul(out, 0.32)),
    bracketMin = [
      Math.min(mount[0], lampPos[0]) - 0.025,
      mount[1] + 0.3,
      Math.min(mount[2], lampPos[2]) - 0.025,
    ],
    bracketMax = [
      Math.max(mount[0], lampPos[0]) + 0.025,
      mount[1] + 0.36,
      Math.max(mount[2], lampPos[2]) + 0.025,
    ];
  builder.box(
    bracketMin[0],
    bracketMin[1],
    bracketMin[2],
    bracketMax[0],
    bracketMax[1],
    bracketMax[2],
    { tile: "iron" }
  );
  lanternGlass(
    builder,
    lampPos[0],
    lampPos[2],
    mount[1] - 0.05,
    mount[1] + 0.25,
    0.11,
    0.13
  );
  builder.prism(
    lampPos[0],
    lampPos[2],
    mount[1] + 0.25,
    mount[1] + 0.36,
    0.17,
    0.02,
    4,
    {
      tile: "iron",
      a0: Math.PI / 4,
    }
  );
  world.lights.push({
    p: add(lampPos, [0, 0, 0]),
    col: new THREE.Color("#ffb060"),
    k: 0.95,
    r: 5.5,
  });
}
export function timbers(
  builder: Pick<Builder, "box">,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y0: number,
  y1: number
) {
  for (const [x, z] of [
    [x0, z0],
    [x1, z0],
    [x0, z1],
    [x1, z1],
  ]) {
    builder.box(x - 0.1, y0 - 0.02, z - 0.1, x + 0.1, y1, z + 0.1, {
      tile: "wood",
      skip: ["bottom", "top"],
      hint: { k: 0.7 },
    });
  }
  builder.box(x0 - 0.1, y0 + 2.06, z0 - 0.1, x1 + 0.1, y0 + 2.22, z1 + 0.1, {
    tile: "wood",
    skip: [],
    hint: { k: 0.7 },
  });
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

export interface SpandrelSpec {
  faceZ: number;
  normalZ: number;
  halfW: number;
  springY: number;
  rise: number;
  cornerY: number;
  sweep: number;
  uvScale: number;
}
// the spandrels of a round-headed opening centred on x = 0 in a wall facing normalZ: on each side, the fan
// between the arch (springing at springY halfW out, rising rise to the crown over sweep x 90 degrees) and the
// opening's square corner at cornerY, a hair proud of the face
export function archSpandrels(
  builder: Pick<Builder, "tri">,
  {
    faceZ,
    normalZ,
    halfW,
    springY,
    rise,
    cornerY,
    sweep,
    uvScale,
  }: SpandrelSpec
) {
  for (const side of [-1, 1]) {
    const pts: Point3[] = [];
    for (let i = 0; i <= 7; i += 1) {
      const frac = i / 7,
        arc = (Math.PI / 2) * sweep;
      pts.push([
        side *
          (halfW - (halfW * (1 - Math.cos(frac * arc))) / (1 - Math.cos(arc))),
        springY + (rise * Math.sin(frac * arc)) / Math.sin(arc),
        faceZ + normalZ * 0.01,
      ]);
    }
    const corner = [side * halfW, cornerY, faceZ + normalZ * 0.01];
    for (let i = 0; i < 7; i += 1) {
      builder.tri(
        corner,
        pts[i],
        pts[i + 1],
        [corner[0] / uvScale, corner[1] / uvScale],
        [pts[i][0] / uvScale, pts[i][1] / uvScale],
        [pts[i + 1][0] / uvScale, pts[i + 1][1] / uvScale],
        "castle",
        { want: [0, 0, normalZ] }
      );
    }
  }
}
