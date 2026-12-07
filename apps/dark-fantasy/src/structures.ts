// The building vocabulary: walls with their cells (windows, doors, their own tiles), gable roofs,
// whole cottages you can walk into, the furniture props (crates and barrels are physics props), the
// trees, bushes and rocks, wall decals, and the tilted-box builder rbox. Everything the graveyard, the
// keep, the bridge and the houses are assembled from.

import type { Builder } from "@df/render/mesh/builder.ts";
import { add, cross, len, mul, norm, sub } from "@df/core/math/vec3.ts";
import type { World, WorldBoxOpts } from "@df/engine/world.ts";
import * as THREE from "three";

export type Vec3 = number[];
export type Rng = () => number;
// a fire for the flame sprites: where it burns, how big, and which way its card faces (none: camera-facing)
export interface FireSpot {
  p: Vec3;
  dir?: Vec3 | false | null;
  w?: number;
  h?: number;
}
export type WallFace = "s" | "n" | "e" | "w";
export interface OpenSlot {
  at: number;
  k: string;
  dark?: boolean;
  up?: boolean;
  col?: number;
}
export type OpenMap = Record<string, OpenSlot[]>;
export type FaceEntry = [number[], number[], number];
export interface PropDef {
  kind: string;
  x: number;
  y: number;
  z: number;
  s?: number;
  r?: number;
  rot?: number | null;
  mass?: number;
  tile?: string;
  restitution?: number;
}
export interface PatchOpts {
  cell?: number;
  scale?: number;
  nu?: number;
  nv?: number;
  want?: number[];
  uDir?: number[];
  vDir?: number[];
  uRep?: number;
  vRep?: number;
  uOff?: number;
  vOff?: number;
  uv?: string;
  tile?: string | ((i: number, j: number) => string | null | undefined);
  hint?: Hint;
}
export interface BoxOpts {
  tile?: string;
  tiles?: Record<string, string>;
  skip?: string[];
  uv?: string;
  scale?: number;
  cell?: number;
  hint?: Hint;
  solid?: boolean;
  cast?: boolean;
  house?: unknown;
}
export interface PrismOpts {
  a0?: number;
  scale?: number;
  uRep?: number;
  vRep?: number;
  tile?: string | ((k: number) => string | null | undefined);
  hint?: Hint;
  nv?: number;
  top?: boolean;
  bottom?: boolean;
  capTile?: string;
}
export interface Hint {
  mode?: number;
  k?: number;
}

// one wall's run of cells: its start corner, the direction along it, the cell width and its outward normal
interface WallFrame {
  o: Vec3;
  u: Vec3;
  cw: number;
  want: Vec3;
}
// a gable roof's measurements, shared by both slopes
interface GableRoof {
  P: (along: number, y: number, across: number) => Vec3;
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
// the options halfTurn mirrors: a box's or a patch's
type MirrorOpts = Omit<BoxOpts, "tile"> & PatchOpts;
type BoxFn<O, R> = (
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  options?: O
) => R;
export type MirrorBuilder = Pick<Builder, "box" | "prism" | "patch">;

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
  const faces: Record<string, FaceEntry> = {
    s: [[x0, y0, z1], [1, 0, 0], x1 - x0],
    n: [[x1, y0, z0], [-1, 0, 0], x1 - x0],
    e: [[x1, y0, z1], [0, 0, -1], z1 - z0],
    w: [[x0, y0, z0], [0, 0, 1], z1 - z0],
  };
  const rows = [0.8, 1.25, wallH - 2.05];
  for (const [face, [start, along, wallLen]] of Object.entries(faces)) {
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
    chimney(builder, world, spec.chimney, y1, rise);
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
  builder.box(
    stepRect[0],
    base - 0.6,
    stepRect[1],
    stepRect[2],
    base + 0.16,
    stepRect[3],
    {
      tile: "stone",
      skip: ["bottom"],
    }
  );
  world.box(
    stepRect[0],
    base - 0.6,
    stepRect[1],
    stepRect[2],
    base + 0.16,
    stepRect[3]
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
  builder.prism(
    lampPos[0],
    lampPos[2],
    mount[1] - 0.05,
    mount[1] + 0.25,
    0.11,
    0.13,
    4,
    {
      tile: "lamp",
      a0: Math.PI / 4,
      top: false,
      hint: { mode: 2, k: 1.3 },
    }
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
export const CHIMNEYS: [number, number, number][] = [];
export function chimney(
  builder: Pick<Builder, "box">,
  world: Pick<World, "box">,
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
  CHIMNEYS.push([cx, eaveY + rise + 1.1, cz]);
}

// a box turned by a rotation (yaw, then tilt) about its centre: headstones, braces, crosses
export function rbox(
  builder: Pick<Builder, "patch">,
  center: readonly number[],
  halfSize: readonly number[],
  rot: readonly (number | undefined)[],
  {
    tile = "stone",
    front = null,
    hint,
    top = true,
  }: {
    tile?: string;
    front?: string | null;
    hint?: Hint;
    top?: boolean;
  } = {}
) {
  const quat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rot[0], rot[1], rot[2], "YXZ")
  );
  const toWorld = (x: number, y: number, z: number) =>
    new THREE.Vector3(x * halfSize[0], y * halfSize[1], z * halfSize[2])
      .applyQuaternion(quat)
      .add(new THREE.Vector3(...center))
      .toArray();
  const corners = [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ].map(([x, y, z]) => toWorld(x, y, z));
  const faces: [number, number, number, number, string][] = [
    [4, 5, 6, 7, "s"],
    [1, 0, 3, 2, "n"],
    [5, 1, 2, 6, "e"],
    [0, 4, 7, 3, "w"],
    [7, 6, 2, 3, "top"],
  ];
  for (const [v0, v1, v2, v3, face] of faces) {
    if (face === "top" && !top) {
      continue;
    }
    const faceTile = (face === "s" || face === "n") && front ? front : tile,
      one = faceTile === front;
    builder.patch(corners[v0], corners[v1], corners[v2], corners[v3], {
      tile: faceTile,
      nu: 1,
      nv: 1,
      uRep: one ? 1 : len(sub(corners[v1], corners[v0])) / 2,
      vRep: one ? 1 : len(sub(corners[v3], corners[v0])) / 2,
      want: norm(
        cross(sub(corners[v1], corners[v0]), sub(corners[v3], corners[v0]))
      ),
      hint,
    });
  }
  return (x: number, y: number, z: number) =>
    new THREE.Vector3(x, y, z)
      .applyQuaternion(quat)
      .add(new THREE.Vector3(...center))
      .toArray(); // local -> world
}

// a half turn about (cx, cz): wraps a builder so furniture laid out for one spot is set down at the mirror-image
// spot facing the other way (box faces and their tiles swap sides; patches and prisms turn with it)
export function halfTurn(cx: number, cz: number) {
  const mirrorX = (x: number) => 2 * cx - x,
    mirrorZ = (z: number) => 2 * cz - z,
    mirrorPoint = (p: readonly number[]) => [
      mirrorX(p[0]),
      p[1],
      mirrorZ(p[2]),
    ];
  function mirrorDir(v: readonly number[]): Vec3;
  function mirrorDir<F extends false | null | undefined>(
    v: readonly number[] | F
  ): Vec3 | F;
  function mirrorDir(v: readonly number[] | false | null | undefined) {
    return v && [-v[0], v[1], -v[2]];
  }
  const swap: Record<string, string> = { n: "s", s: "n", e: "w", w: "e" },
    keys = (byFace: Record<string, string> | undefined) =>
      byFace &&
      Object.fromEntries(
        Object.entries(byFace).map(([face, v]) => [swap[face] ?? face, v])
      );
  const opts = <O extends MirrorOpts>(options: O) => ({
    ...options,
    tiles: keys(options.tiles),
    skip: options.skip?.map((face) => swap[face] ?? face),
    want: mirrorDir(options.want),
    uDir: mirrorDir(options.uDir),
    vDir: mirrorDir(options.vDir),
  });
  const mirrorBox =
    <O, R>(boxFn: BoxFn<O, R>): BoxFn<O, R> =>
    (x0, y0, z0, x1, y1, z1, options) =>
      boxFn(
        Math.min(mirrorX(x0), mirrorX(x1)),
        y0,
        Math.min(mirrorZ(z0), mirrorZ(z1)),
        Math.max(mirrorX(x0), mirrorX(x1)),
        y1,
        Math.max(mirrorZ(z0), mirrorZ(z1)),
        options
      );
  return {
    X: mirrorX,
    Z: mirrorZ,
    P: mirrorPoint,
    V: mirrorDir,
    B: (builder: MirrorBuilder): MirrorBuilder => ({
      box: (
        x0: number,
        y0: number,
        z0: number,
        x1: number,
        y1: number,
        z1: number,
        options: BoxOpts = {}
      ) =>
        mirrorBox(
          (
            xx0: number,
            yy0: number,
            zz0: number,
            xx1: number,
            yy1: number,
            zz1: number,
            boxOpts?: BoxOpts
          ) => builder.box(xx0, yy0, zz0, xx1, yy1, zz1, opts(boxOpts || {}))
        )(x0, y0, z0, x1, y1, z1, options),
      prism: (
        x: number,
        z: number,
        y0: number,
        y1: number,
        r0: number,
        r1: number,
        n: number,
        options: PrismOpts = {}
      ) =>
        builder.prism(mirrorX(x), mirrorZ(z), y0, y1, r0, r1, n, {
          ...options,
          a0: (options.a0 ?? 0) + Math.PI,
        }),
      patch: (
        p0: readonly number[],
        p1: readonly number[],
        p2: readonly number[],
        p3: readonly number[],
        options: PatchOpts = {}
      ) =>
        builder.patch(
          mirrorPoint(p0),
          mirrorPoint(p1),
          mirrorPoint(p2),
          mirrorPoint(p3),
          opts(options)
        ),
    }),
    W: (world: Pick<World, "box">) => ({
      box: mirrorBox(
        (
          xx0: number,
          yy0: number,
          zz0: number,
          xx1: number,
          yy1: number,
          zz1: number,
          boxOpts?: WorldBoxOpts
        ) => world.box(xx0, yy0, zz0, xx1, yy1, zz1, boxOpts)
      ),
    }),
  };
}

// crates, barrels, pots and balls are physics props (physics.js): the level only says where they start
let PROPS: PropDef[] = [];
export const resetProps = () => {
  PROPS = [];
};
export const addProp = (prop: PropDef) => {
  PROPS.push(prop);
};
export const allProps = () => PROPS;
export function crate(
  _builder: Builder,
  _world: World,
  x: number,
  y: number,
  z: number,
  scale = 1,
  extra: Partial<PropDef> = {}
) {
  addProp({ kind: "crate", x, y, z, s: scale, ...extra });
}
export function barrel(
  _builder: Builder,
  _world: World,
  x: number,
  y: number,
  z: number
) {
  addProp({ kind: "barrel", x, y, z });
}
// an iron lantern post; its light is baked into the ground round it
export function lamp(
  builder: Builder,
  world: World,
  x: number,
  z: number,
  groundY = world.H(x, z)
) {
  builder.prism(x, z, groundY, groundY + 0.3, 0.22, 0.18, 6, { tile: "iron" });
  builder.prism(x, z, groundY + 0.3, groundY + 3.0, 0.07, 0.06, 5, {
    tile: "iron",
    top: false,
  });
  builder.prism(x, z, groundY + 3.0, groundY + 3.45, 0.2, 0.24, 4, {
    tile: "lamp",
    a0: Math.PI / 4,
    uRep: 4,
    vRep: 1,
    top: false,
    hint: { mode: 2, k: 1.25 },
  });
  builder.prism(x, z, groundY + 3.45, groundY + 3.75, 0.32, 0.02, 4, {
    tile: "iron",
    a0: Math.PI / 4,
  });
  world.cyl(x, z, 0.2, groundY, groundY + 3.8);
  world.lights.push({
    p: [x, groundY + 3.2, z],
    col: new THREE.Color("#ffb060"),
    k: 1.4,
    r: 8.5,
  });
}
// an iron brazier with a fire in it
export function brazier(
  builder: Builder,
  world: World,
  fires: FireSpot[],
  x: number,
  y: number,
  z: number,
  scale = 1
) {
  builder.prism(x, z, y, y + 0.95 * scale, 0.09, 0.07, 4, {
    tile: "iron",
    top: false,
  });
  builder.prism(x, z, y, y + 0.12, 0.35 * scale, 0.3 * scale, 6, {
    tile: "iron",
  });
  builder.prism(
    x,
    z,
    y + 0.9 * scale,
    y + 1.25 * scale,
    0.22 * scale,
    0.46 * scale,
    6,
    {
      tile: "iron",
      capTile: "iron",
    }
  );
  fires.push({
    p: [x, y + 1.1 * scale, z],
    w: 0.85 * scale,
    h: 0.95 * scale,
    dir: [0, 0, 1],
  });
  world.cyl(x, z, 0.42 * scale, y, y + 1.25 * scale);
  world.lights.push({
    p: [x, y + 1.8 * scale, z],
    col: new THREE.Color("#ff8a3a"),
    k: 1.7,
    r: 8.5,
  });
}
// a dead tree: a grey trunk and a crown of bare, twisted branches
export function _tree(
  builder: Pick<Builder, "prism">,
  twoSided: Pick<Builder, "cards">,
  world: Pick<World, "H" | "cyl">,
  x: number,
  z: number,
  scale = 1,
  rand: Rng = Math.random
) {
  const groundY = world.H(x, z) - 0.1;
  builder.prism(
    x,
    z,
    groundY,
    groundY + 2.6 * scale,
    0.24 * scale,
    0.12 * scale,
    6,
    {
      tile: "bark",
      top: false,
      uRep: 1,
      vRep: 1.2,
    }
  );
  twoSided.cards(
    x,
    groundY + 1.6 * scale,
    z,
    3.8 * scale,
    3.6 * scale,
    "leaves",
    {
      n: 3,
      a0: rand() * Math.PI,
    }
  );
  world.cyl(x, z, 0.28 * scale, groundY, groundY + 3.0 * scale, {
    cast: false,
  });
}
export function _deadTree(
  twoSided: Pick<Builder, "cards">,
  world: Pick<World, "H" | "cyl">,
  x: number,
  z: number,
  scale = 1,
  rand: Rng = Math.random
) {
  twoSided.cards(
    x,
    world.H(x, z) - 0.15,
    z,
    4.2 * scale,
    5.4 * scale,
    "deadTree",
    {
      n: 2,
      a0: rand() * Math.PI,
    }
  );
  world.cyl(x, z, 0.25 * scale, world.H(x, z), world.H(x, z) + 3 * scale, {
    cast: false,
  });
}
export function _pine(
  twoSided: Pick<Builder, "cards">,
  world: Pick<World, "H" | "cyl" | "sphere">,
  x: number,
  z: number,
  scale = 1,
  rand: Rng = Math.random
) {
  const groundY = world.H(x, z) - 0.15;
  twoSided.cards(x, groundY, z, 3.0 * scale, 5.6 * scale, "pine", {
    n: 3,
    a0: rand() * Math.PI,
  });
  world.cyl(x, z, 0.3 * scale, groundY, groundY + 4 * scale, { cast: false });
  world.sphere(x, groundY + 2.6 * scale, z, 1.2 * scale);
}
export function bush(
  twoSided: Builder,
  world: World,
  x: number,
  z: number,
  scale = 1,
  rand: Rng = Math.random
) {
  twoSided.cards(x, world.H(x, z) - 0.05, z, 1.7 * scale, 1.5 * scale, "bush", {
    n: 2,
    a0: rand() * Math.PI,
  });
}
export function reeds(
  twoSided: Builder,
  world: World,
  x: number,
  z: number,
  scale = 1,
  rand: Rng = Math.random
) {
  twoSided.cards(x, world.H(x, z) - 0.1, z, 1.8 * scale, 1.5 * scale, "reeds", {
    n: 2,
    a0: rand() * Math.PI,
  });
}
// a low-poly boulder: a squashed, jittered octagonal lump
export function rock(
  builder: Builder,
  world: World,
  x: number,
  z: number,
  size: number,
  height: number,
  tile = "seaRock",
  rand: Rng = Math.random
) {
  const groundY = world.H(x, z) - 0.4,
    n = 7,
    rings = [
      [0, 1],
      [0.55, 1.08],
      [0.9, 0.72],
      [1, 0.25],
    ];
  const pts = rings.map(([rise, spread]) =>
    Array.from({ length: n }, (_, i) => {
      const angle = (i / n) * Math.PI * 2 + rise;
      const radius = size * spread * (0.8 + rand() * 0.4);
      return [
        x + Math.cos(angle) * radius,
        groundY + rise * height + (rand() - 0.5) * 0.2,
        z + Math.sin(angle) * radius,
      ];
    })
  );
  for (let j = 0; j < rings.length - 1; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const a = pts[j][i],
        b = pts[j][(i + 1) % n],
        c = pts[j + 1][(i + 1) % n],
        d = pts[j + 1][i];
      const out = norm([(a[0] + b[0]) / 2 - x, 0.3, (a[2] + b[2]) / 2 - z]);
      builder.patch(a, b, c, d, {
        tile,
        nu: 1,
        nv: 1,
        uRep: 1,
        vRep: height / 2,
        want: out,
      });
    }
  }
  const topC = [x, groundY + height + 0.1, z],
    ring = pts[rings.length - 1];
  for (let i = 0; i < n; i += 1) {
    builder.tri(
      topC,
      ring[i],
      ring[(i + 1) % n],
      [0.5, 1],
      [0, 0],
      [1, 0],
      tile,
      {
        want: [0, 1, 0],
      }
    );
  }
  world.cyl(x, z, size * 0.85, groundY, groundY + height * 0.9);
}
// a flat picture on a wall (a window, a banner, a door), facing `out`, centred at c
export function decal(
  builder: Pick<Builder, "patch">,
  center: readonly number[],
  out: Vec3,
  width: number,
  height: number,
  tile: string,
  hint?: Hint
) {
  const side = norm(cross([0, 1, 0], out)),
    anchor = add(center, mul(out, 0.02));
  const bottomLeft = add(add(anchor, mul(side, -width / 2)), [
      0,
      -height / 2,
      0,
    ]),
    bottomRight = add(add(anchor, mul(side, width / 2)), [0, -height / 2, 0]);
  builder.patch(
    bottomLeft,
    bottomRight,
    add(bottomRight, [0, height, 0]),
    add(bottomLeft, [0, height, 0]),
    {
      tile,
      nu: 1,
      nv: 1,
      uRep: 1,
      vRep: 1,
      want: out,
      hint,
    }
  );
}

// a spoked wheel, turning about the x or z axis
export function wheel(
  builder: Pick<Builder, "count" | "prism" | "positions" | "normals">,
  center: readonly number[],
  radius: number,
  axis = "x"
) {
  const firstVert = builder.count;
  builder.prism(0, 0, -0.07, 0.07, radius, radius, 10, {
    tile: "wood",
    uRep: 2,
    vRep: 0.2,
  });
  for (let vert = firstVert; vert < builder.count; vert += 1) {
    const offset = vert * 3,
      x = builder.positions[offset],
      y = builder.positions[offset + 1],
      z = builder.positions[offset + 2];
    const nx = builder.normals[offset],
      ny = builder.normals[offset + 1],
      nz = builder.normals[offset + 2];
    if (axis === "x") {
      builder.positions[offset] = center[0] + y;
      builder.positions[offset + 1] = center[1] + z;
      builder.positions[offset + 2] = center[2] + x;
      builder.normals[offset] = ny;
      builder.normals[offset + 1] = nz;
      builder.normals[offset + 2] = nx;
    } else {
      builder.positions[offset] = center[0] + x;
      builder.positions[offset + 1] = center[1] + z;
      builder.positions[offset + 2] = center[2] + y;
      builder.normals[offset] = nx;
      builder.normals[offset + 1] = nz;
      builder.normals[offset + 2] = ny;
    }
  }
}

// a cart with two wheels and a pair of shafts
export function cart(
  builder: Builder,
  world: World,
  x: number,
  z: number,
  y = 0
) {
  const groundY = y || world.H(x, z);
  builder.box(
    x - 0.8,
    groundY + 0.55,
    z - 1.3,
    x + 0.8,
    groundY + 0.65,
    z + 1.3,
    {
      tile: "planks",
    }
  );
  for (const side of [-1, 1]) {
    builder.box(
      x + side * 0.8 - 0.05,
      groundY + 0.65,
      z - 1.3,
      x + side * 0.8 + 0.05,
      groundY + 1.05,
      z + 1.3,
      { tile: "wood" }
    );
  }
  builder.box(
    x - 0.8,
    groundY + 0.65,
    z - 1.35,
    x + 0.8,
    groundY + 1.05,
    z - 1.25,
    {
      tile: "wood",
    }
  );
  for (const side of [-1, 1]) {
    wheel(builder, [x + side * 0.92, groundY + 0.5, z + 0.2], 0.5, "x");
  }
  rbox(builder, [x, groundY + 0.45, z + 2.0], [0.05, 0.05, 0.8], [0.25, 0, 0], {
    tile: "wood",
  });
  for (const [hayX, hayZ] of [
    [x - 0.4, z - 0.4],
    [x + 0.3, z + 0.5],
  ]) {
    builder.box(
      hayX - 0.35,
      groundY + 0.65,
      hayZ - 0.3,
      hayX + 0.35,
      groundY + 1.15,
      hayZ + 0.3,
      {
        tile: "hay",
      }
    );
  }
  world.box(x - 0.95, groundY, z - 1.35, x + 0.95, groundY + 1.1, z + 1.35);
}

// a stone knight on a pedestal, sword point resting on the ground
export function statue(
  builder: Builder,
  world: World,
  x: number,
  y: number,
  z: number
) {
  builder.box(x - 0.75, y, z - 0.75, x + 0.75, y + 1.1, z + 0.75, {
    tile: "stone",
    skip: ["bottom"],
  });
  builder.box(x - 0.85, y + 1.1, z - 0.85, x + 0.85, y + 1.25, z + 0.85, {
    tile: "stone",
  });
  const plinthTop = y + 1.25;
  builder.prism(x, z, plinthTop, plinthTop + 1.5, 0.55, 0.42, 6, {
    tile: "stone",
    top: false,
  });
  builder.prism(x, z, plinthTop + 1.5, plinthTop + 2.3, 0.42, 0.5, 6, {
    tile: "stone",
  });
  builder.prism(x, z, plinthTop + 2.3, plinthTop + 2.75, 0.2, 0.22, 6, {
    tile: "stone",
  });
  builder.prism(x, z, plinthTop + 2.75, plinthTop + 3.0, 0.22, 0.08, 6, {
    tile: "stone",
  });
  for (const side of [-1, 1]) {
    builder.prism(
      x + side * 0.55,
      z,
      plinthTop + 2.05,
      plinthTop + 2.35,
      0.2,
      0.24,
      5,
      {
        tile: "stone",
      }
    );
  }
  builder.box(
    x - 0.05,
    plinthTop + 0.1,
    z + 0.5,
    x + 0.05,
    plinthTop + 1.6,
    z + 0.56,
    {
      tile: "stone",
    }
  );
  builder.box(
    x - 0.3,
    plinthTop + 1.55,
    z + 0.48,
    x + 0.3,
    plinthTop + 1.65,
    z + 0.58,
    {
      tile: "stone",
    }
  );
  builder.box(
    x - 0.12,
    plinthTop + 1.6,
    z + 0.4,
    x + 0.12,
    plinthTop + 1.85,
    z + 0.6,
    {
      tile: "stone",
    }
  );
  world.box(x - 0.85, y, z - 0.85, x + 0.85, plinthTop + 3.0, z + 0.85);
}

// stone deco blocks (castle masonry) set into a wall or tower, one per face
export function deco2(
  builder: Builder,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number
) {
  builder.box(x0, y0, z0, x1, y1, z1, {
    tiles: { side: "castle", top: "castleTop", bottom: "castle" },
    scale: 2,
  });
}

// glowing mushrooms: a cluster of white stems under bright caps (cyan, magenta or gold)
// glowing mushrooms: a cluster of white stems under bright caps (cyan, magenta or gold)
export function mushrooms(
  builder: Builder,
  world: World,
  x: number,
  z: number,
  n = 5,
  col = "ember",
  rand: Rng = Math.random
) {
  for (let i = 0; i < n; i += 1) {
    const mushX = x + (rand() - 0.5) * 1.6,
      mushZ = z + (rand() - 0.5) * 1.6,
      groundY = world.H(mushX, mushZ) - 0.05,
      size = 0.5 + rand() * 0.9;
    builder.prism(
      mushX,
      mushZ,
      groundY,
      groundY + 0.35 * size,
      0.05 * size,
      0.04 * size,
      5,
      {
        tile: "sail",
        top: false,
        hint: { k: 1.2 },
      }
    );
    builder.prism(
      mushX,
      mushZ,
      groundY + 0.32 * size,
      groundY + 0.5 * size,
      0.22 * size,
      0.02,
      6,
      {
        tile: col,
        bottom: true,
        hint: { mode: 2, k: col === "ember" ? 1.0 : 1.5 },
      }
    );
  }
}

// a rack of nets drying by the water
export function netRack(
  builder: Builder,
  twoSided: Builder,
  world: World,
  x: number,
  z: number,
  yaw = 0
) {
  const groundY = world.H(x, z),
    cosYaw = Math.cos(yaw),
    sinYaw = Math.sin(yaw),
    toWorld = (u: number, y: number) => [
      x + cosYaw * u,
      groundY + y,
      z + sinYaw * u,
    ];
  for (const u of [-1.4, 1.4]) {
    const [px, , pz] = toWorld(u, 0);
    builder.prism(px, pz, groundY - 0.3, groundY + 2.0, 0.07, 0.06, 5, {
      tile: "wood",
    });
    world.cyl(px, pz, 0.1, groundY - 0.3, groundY + 2.0);
  }
  const railStart = toWorld(-1.5, 1.95),
    railEnd = toWorld(1.5, 1.95);
  builder.box(
    Math.min(railStart[0], railEnd[0]) - 0.04,
    groundY + 1.9,
    Math.min(railStart[2], railEnd[2]) - 0.04,
    Math.max(railStart[0], railEnd[0]) + 0.04,
    groundY + 2.07,
    Math.max(railStart[2], railEnd[2]) + 0.04,
    { tile: "wood" }
  );
  twoSided.patch(
    toWorld(-1.35, 0.3),
    toWorld(1.35, 0.3),
    toWorld(1.35, 1.9),
    toWorld(-1.35, 1.9),
    {
      tile: "net",
      nu: 2,
      nv: 1,
      uRep: 1.4,
      vRep: 0.8,
    }
  );
}
