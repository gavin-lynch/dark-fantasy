// Houses you can go into: cottages and shops built as "rooms" the camera can fade out, with real
// interiors — a hearth, furniture, stairs to a loft. The wall builder lays each face as a grid of
// cells (wallTile/wallRows), windows and doors are their own cells (wallFace -> houseWallColumn ->
// doorArch/doorOpening), the roof is gabled over the room (houseRoof), and furnishBakery /
// furnishCottage dress the inside. enterable() is the shared front door.

import type { Builder } from "@df/render/mesh/builder.ts";
import { add, dot, len, lerp3, mul, norm, sub } from "@df/core/math/vec3.ts";
import type { World } from "@df/sim/world.ts";
import * as THREE from "three";
import type { Hint, OpenMap, OpenSlot, PropDef } from "../shared/structures.ts";
import { chimney, GLOW, gable, timbers } from "../shared/structures.ts";

interface FireSpot {
  p: number[];
  dir?: number[] | false | null;
  w?: number;
  h?: number;
}
// fade group per wall face ("s", "n", "e", "w") and the roof
type FadeIds = Record<string, number>;
interface RoomWindow {
  p: number[];
  n: number[];
}
type WorldRoom = World["rooms"][number];
type WorldDoor = NonNullable<WorldRoom["doors"]>[number];
interface HouseDoor extends WorldDoor {
  center: number[];
  w: number;
  h: number;
  u: number[];
  out: number[];
  y0: number;
  fade: number;
}
interface RoomLight {
  p: number[];
  col: THREE.Color;
  k: number;
  r: number;
}
export interface HouseRoom extends WorldRoom {
  hi: number;
  name: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y0: number;
  y1: number;
  yaw: number;
  ids: FadeIds;
  windows: RoomWindow[];
  doors: HouseDoor[];
  lights: RoomLight[];
  amb: THREE.Color;
  outer: { x0: number; z0: number; x1: number; z1: number; top: number };
  w: number;
}
// the house being built: its builders, its frame and what the walls collect for the room
interface House {
  B: Builder;
  W: World;
  T: number;
  base: number;
  y0: number;
  y1: number;
  rows: number[];
  doorH: number;
  ids: FadeIds;
  hi: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  windows: RoomWindow[];
  doors: HouseDoor[];
}
// one wall face: origin corner, the direction along it, its length and its outward normal
interface WallFace {
  o: number[];
  u: number[];
  L: number;
  out: number[];
}
type Opening = OpenSlot & { col: number };
export interface EnterableOpts {
  hi: number;
  name: string;
  roof?: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  rise?: number;
  chimney?: [number, number];
  amb?: THREE.ColorRepresentation;
  yaw?: number;
  open?: OpenMap;
  wallH?: number;
}
type FurnishBuilder = Pick<Builder, "box" | "prism" | "patch">;

// ---------- houses you can go into ----------
// Thick walls (timber framing outside; panelling and warm plaster inside), a real doorway with jambs, a floor,
// a beamed ceiling and the roof. Each wall and the roof is its own fade group, so the camera can see in when
// they're in the way. The room is registered with its lights and windows for the bake and the camera.
// a wall slab between two distances along the face (for the colliders)
function houseSlab(
  house: House,
  faceKey: string,
  start: number,
  end: number,
  yBottom: number,
  yTop: number
) {
  const { W: world, T: thick, hi: houseId, x0, z0, x1, z1 } = house;
  let rect: number[] | undefined;
  if (faceKey === "s") {
    rect = [x0 + start, z1 - thick, x0 + end, z1];
  }
  if (faceKey === "n") {
    rect = [x1 - end, z0, x1 - start, z0 + thick];
  }
  if (faceKey === "e") {
    rect = [x1 - thick, z1 - end, x1, z1 - start];
  }
  if (faceKey === "w") {
    rect = [x0, z0 + start, x0 + thick, z0 + end];
  }
  if (!rect) {
    throw new Error(`houseSlab: unknown face ${faceKey}`);
  }
  world.box(rect[0], yBottom, rect[1], rect[2], yTop, rect[3], {
    house: houseId,
  });
}
// which tile (and uv mode) a row of a wall cell gets
export function wallTile(
  side: string,
  row: number,
  opening: OpenSlot | undefined
) {
  let tile: string;
  if (side === "out") {
    tile = "plaster";
  } else if (row === 0) {
    tile = "wainscot";
  } else {
    tile = "plasterIn";
  }
  let uv = "world",
    hint: Hint | undefined;
  if (opening?.k === "window" && row === 1) {
    tile = side === "out" ? "window" : "windowIn";
    uv = "cell";
    if (side === "out") {
      hint = GLOW;
    }
  }
  return { tile, uv, hint };
}
// the rows of one side of one wall cell
export function wallRows(
  house: House,
  face: WallFace,
  opening: OpenSlot | undefined,
  side: string,
  faceOrigin: number[],
  want: number[],
  start: number,
  end: number
) {
  const { B: builder, y0, rows } = house;
  let y = y0;
  for (let row = 0; row < rows.length; row += 1) {
    const rowH = rows[row];
    if (opening?.k === "door" && row < 2) {
      y += rowH;
      continue;
    }
    const { tile, uv, hint } = wallTile(side, row, opening);
    const cornerA = add(faceOrigin, mul(face.u, start)),
      cornerB = add(faceOrigin, mul(face.u, end));
    cornerA[1] = y;
    cornerB[1] = y;
    const uvParams =
      tile === "wainscot"
        ? { uv: "param", uRep: (end - start) / 1.0, vRep: 1, nv: 1 }
        : {
            uv,
            uDir: face.u,
            vDir: [0, 1, 0],
            scale: 2,
            nv: uv === "cell" ? 1 : Math.ceil(rowH / 1.3),
          };
    builder.patch(
      cornerA,
      cornerB,
      add(cornerB, [0, rowH, 0]),
      add(cornerA, [0, rowH, 0]),
      {
        tile,
        nu: 1,
        want,
        hint,
        ...uvParams,
      }
    );
    y += rowH;
  }
}
// both faces (outside, inside) of one column of a wall
export function houseWallColumn(
  house: House,
  face: WallFace,
  opening: OpenSlot | undefined,
  col: number,
  colW: number,
  oIn: number[],
  inn: number[]
) {
  const { T: thick } = house;
  for (const side of ["out", "in"]) {
    const faceOrigin = side === "out" ? face.o : oIn,
      want = side === "out" ? face.out : inn;
    let start = col * colW,
      end = (col + 1) * colW;
    if (side === "in") {
      start = Math.max(0, start - thick);
      end = Math.min(face.L - 2 * thick, end - thick);
      if (end <= start) {
        continue;
      }
    }
    wallRows(house, face, opening, side, faceOrigin, want, start, end);
  }
}
// a round arch: the top corners of the opening filled in, both faces, and a timber soffit under it
export function doorArch(
  house: House,
  face: WallFace,
  outerA: number[],
  outerB: number[],
  innerA: number[],
  inn: number[]
) {
  const { B: builder, y0, doorH } = house;
  const raise = (q: number[], h: number) => [q[0], q[1] + h, q[2]];
  const springY = y0 + 1.5,
    crownY = y0 + doorH,
    width = len(sub(outerB, outerA)),
    along = norm(sub(outerB, outerA));
  const arc = (foot: readonly number[], angle: number) => {
    const point = add(
      foot,
      mul(along, width / 2 - (width / 2) * Math.cos(angle))
    );
    point[1] = springY + (crownY - springY) * Math.sin(angle);
    return point;
  };
  for (const [footA, nrm, tile] of [
    [outerA, face.out, "plaster"],
    [innerA, inn, "plasterIn"],
  ] as const) {
    const footB = add(footA, mul(along, width)),
      topA = raise(footA, doorH),
      topB = raise(footB, doorH),
      uvq = (q: number[]) => [dot(q, along) / 2, q[1] / 2];
    for (let i = 0; i < 8; i += 1) {
      const angA = (i / 8) * Math.PI,
        angB = ((i + 1) / 8) * Math.PI,
        corner = i < 4 ? topA : topB,
        arcA = arc(footA, angA),
        arcB = arc(footA, angB);
      builder.tri(corner, arcA, arcB, uvq(corner), uvq(arcA), uvq(arcB), tile, {
        want: nrm,
      });
    }
  }
  for (let i = 0; i < 8; i += 1) {
    const angA = (i / 8) * Math.PI,
      angB = ((i + 1) / 8) * Math.PI,
      arcA = arc(outerA, angA),
      arcB = arc(outerA, angB),
      innerArcA = arc(innerA, angA),
      innerArcB = arc(innerA, angB);
    const mid = lerp3(arcA, arcB, 0.5),
      cen = add(lerp3(outerA, outerB, 0.5), [0, springY - outerA[1], 0]);
    builder.patch(arcA, arcB, innerArcB, innerArcA, {
      tile: "wood",
      nu: 1,
      nv: 1,
      uRep: 0.3,
      vRep: 0.1,
      want: norm(sub(cen, mid)),
    });
  }
}
// a stone step outside a doorway
export function houseDoorStep(
  house: House,
  face: WallFace,
  faceKey: string,
  outerA: number[],
  outerB: number[]
) {
  const { B: builder, W: world, base, y0, ids } = house;
  const stepCenter = add(lerp3(outerA, outerB, 0.5), mul(face.out, 0.43)),
    halfSize = [
      Math.abs(face.u[0]) * 0.8 + Math.abs(face.out[0]) * 0.31,
      0,
      Math.abs(face.u[2]) * 0.8 + Math.abs(face.out[2]) * 0.31,
    ];
  builder.fadeId = 0;
  builder.box(
    stepCenter[0] - halfSize[0],
    base - 0.6,
    stepCenter[2] - halfSize[2],
    stepCenter[0] + halfSize[0],
    y0,
    stepCenter[2] + halfSize[2],
    { tile: "stone", skip: ["bottom"] }
  ); // flush with the floor: no lip at the threshold
  world.box(
    stepCenter[0] - halfSize[0],
    base - 0.6,
    stepCenter[2] - halfSize[2],
    stepCenter[0] + halfSize[0],
    y0,
    stepCenter[2] + halfSize[2]
  );
  builder.fadeId = ids[faceKey];
}
// the doorway in one column of a wall: jambs, lintel, arch, the door record, the step; returns its span
export function doorOpening(
  house: House,
  faceKey: string,
  face: WallFace,
  col: number,
  colW: number,
  inn: number[]
) {
  const { B: builder, T: thick, y0, doorH, ids, doors } = house;
  const start = col * colW,
    end = (col + 1) * colW,
    outerA = add(face.o, mul(face.u, start)),
    outerB = add(face.o, mul(face.u, end));
  const innerA = add(outerA, mul(inn, thick)),
    innerB = add(outerB, mul(inn, thick)),
    raise = (q: number[], h: number) => [q[0], q[1] + h, q[2]];
  builder.patch(outerA, innerA, raise(innerA, doorH), raise(outerA, doorH), {
    tile: "wood",
    want: face.u,
    nu: 1,
    nv: 2,
    uRep: 0.2,
    vRep: 1,
  });
  builder.patch(outerB, innerB, raise(innerB, doorH), raise(outerB, doorH), {
    tile: "wood",
    want: mul(face.u, -1),
    nu: 1,
    nv: 2,
    uRep: 0.2,
    vRep: 1,
  });
  builder.patch(
    raise(outerA, doorH),
    raise(outerB, doorH),
    raise(innerB, doorH),
    raise(innerA, doorH),
    {
      tile: "wood",
      want: [0, -1, 0],
      nu: 1,
      nv: 1,
      uRep: 0.6,
      vRep: 0.1,
    }
  );
  doorArch(house, face, outerA, outerB, innerA, inn);
  doors.push({
    center: lerp3(lerp3(outerA, outerB, 0.5), lerp3(innerA, innerB, 0.5), 0.5),
    w: colW,
    h: doorH,
    u: face.u,
    out: face.out,
    y0,
    fade: ids[faceKey],
  });
  houseDoorStep(house, face, faceKey, outerA, outerB);
  return [start, end];
}
// one wall of a house: cells inside and out, windows, a doorway, and the collider slabs
export function wallFace(
  house: House,
  faceKey: string,
  face: WallFace,
  open: OpenMap
) {
  const { B: builder, T: thick, base, y0, y1, doorH, ids, windows } = house;
  builder.fadeId = ids[faceKey];
  const cols = Math.max(1, Math.round(face.L / 1.25)),
    colW = face.L / cols;
  const ops = (open[faceKey] || []).map(
    (spec): Opening => ({
      ...spec,
      col: Math.min(cols - 1, Math.floor(spec.at * cols)),
    })
  );
  const inn = mul(face.out, -1),
    oIn = add(add(face.o, mul(face.u, thick)), mul(inn, thick));
  let door: number[] | null = null;
  for (let col = 0; col < cols; col += 1) {
    const opening = ops.find((q) => q.col === col);
    houseWallColumn(house, face, opening, col, colW, oIn, inn);
    if (opening?.k === "window") {
      const windowPos = add(oIn, mul(face.u, (col + 0.5) * colW - thick));
      windowPos[1] = y0 + house.rows[0] + house.rows[1] / 2;
      windows.push({ p: windowPos, n: inn });
    }
    if (opening?.k === "door") {
      door = doorOpening(house, faceKey, face, col, colW, inn);
    }
  }
  if (door) {
    houseSlab(house, faceKey, 0, door[0], base, y1);
    houseSlab(house, faceKey, door[1], face.L, base, y1);
    houseSlab(house, faceKey, door[0], door[1], y0 + doorH, y1);
  } else {
    houseSlab(house, faceKey, 0, face.L, base, y1);
  }
}
// the house's corner posts and jetty beam, its beamed ceiling, the roof and a chimney
export function houseRoof(
  house: House,
  opts: { roof?: string },
  rise: number,
  chimneySpec: [number, number] | undefined
) {
  const {
    B: builder,
    W: world,
    T: thick,
    y0,
    y1,
    ids,
    hi: houseId,
    x0,
    z0,
    x1,
    z1,
  } = house;
  builder.fadeId = ids.s;
  timbers(builder, x0, z1 - 0.01, x1, z1, y0, y1);
  builder.fadeId = ids.roof;
  builder.patch(
    [x0 + thick, y1, z1 - thick],
    [x1 - thick, y1, z1 - thick],
    [x1 - thick, y1, z0 + thick],
    [x0 + thick, y1, z0 + thick],
    {
      tile: "planks",
      uv: "world",
      uDir: [1, 0, 0],
      vDir: [0, 0, -1],
      scale: 2,
      want: [0, -1, 0],
      hint: { k: 0.85 },
    }
  );
  const beams = Math.max(2, Math.round((x1 - x0) / 2.2));
  for (let i = 1; i < beams; i += 1) {
    const x = x0 + ((x1 - x0) * i) / beams;
    builder.box(x - 0.09, y1 - 0.2, z0 + thick, x + 0.09, y1, z1 - thick, {
      tile: "wood",
      skip: ["top"],
    });
  }
  world.box(x0, y1, z0, x1, y1 + 0.3, z1, { house: houseId });
  gable(
    builder,
    world,
    x0,
    z0,
    x1,
    z1,
    y1,
    rise,
    "x",
    0.45,
    "plaster",
    opts.roof ?? "roof"
  );
  if (chimneySpec) {
    chimney(builder, world, chimneySpec, y1, rise);
  }
}
export function enterable(builder: Builder, world: World, opts: EnterableOpts) {
  const {
    x0,
    z0,
    x1,
    z1,
    wallH = 3.0,
    rise = 1.7,
    open = {},
    hi: houseId,
    chimney: chimneySpec,
  } = opts;
  const thick = 0.2,
    base = 1.0,
    y0 = base + 0.32,
    y1 = y0 + wallH,
    ids = {
      s: houseId * 5 + 1,
      n: houseId * 5 + 2,
      e: houseId * 5 + 3,
      w: houseId * 5 + 4,
      roof: houseId * 5 + 5,
    };
  builder.fadeId = 0;
  builder.box(x0 - 0.12, base - 1.6, z0 - 0.12, x1 + 0.12, y0, z1 + 0.12, {
    tiles: { top: "planks", side: "stone" },
    skip: ["bottom"],
  });
  world.box(x0 - 0.12, base - 1.6, z0 - 0.12, x1 + 0.12, y0, z1 + 0.12, {
    house: houseId,
  });
  const rows = [0.8, 1.25, wallH - 2.05],
    doorH = rows[0] + rows[1];
  const faces = {
    s: { o: [x0, y0, z1], u: [1, 0, 0], L: x1 - x0, out: [0, 0, 1] },
    n: { o: [x1, y0, z0], u: [-1, 0, 0], L: x1 - x0, out: [0, 0, -1] },
    e: { o: [x1, y0, z1], u: [0, 0, -1], L: z1 - z0, out: [1, 0, 0] },
    w: { o: [x0, y0, z0], u: [0, 0, 1], L: z1 - z0, out: [-1, 0, 0] },
  };
  const house: House = {
    B: builder,
    W: world,
    T: thick,
    base,
    y0,
    y1,
    rows,
    doorH,
    ids,
    hi: houseId,
    x0,
    z0,
    x1,
    z1,
    windows: [],
    doors: [],
  };
  for (const [faceKey, face] of Object.entries(faces)) {
    wallFace(house, faceKey, face, open);
  }
  houseRoof(house, opts, rise, chimneySpec);
  builder.fadeId = 0;
  const room: HouseRoom = {
    hi: houseId,
    name: opts.name,
    x0: x0 + thick,
    z0: z0 + thick,
    x1: x1 - thick,
    z1: z1 - thick,
    y0,
    y1,
    yaw: opts.yaw ?? 0.45,
    ids,
    windows: house.windows,
    doors: house.doors,
    lights: [],
    amb: new THREE.Color(opts.amb ?? "#4a4250"),
    outer: { x0, z0, x1, z1, top: y1 + rise },
    w: 0,
  };
  world.rooms.push(room);
  return room;
}
export const light = (
  room: { lights: RoomLight[] },
  pos: number[],
  col: THREE.ColorRepresentation | undefined,
  intensity: number,
  range: number
) =>
  room.lights.push({
    p: pos,
    col: new THREE.Color(col),
    k: intensity,
    r: range,
  });
// the bakery: brick oven, counter, shelves of bread, a table with stools, flour sacks, lanterns
export function furnishBakery(
  builder: FurnishBuilder,
  decals: FurnishBuilder,
  world: Pick<World, "box">,
  room: HouseRoom,
  fires: FireSpot[],
  props: PropDef[]
) {
  const { y0, y1 } = room;
  // the oven against the back wall: base, dome, flue, a glowing mouth
  builder.box(1.3, y0, -23.8, 3.7, y0 + 0.9, -22.0, {
    tile: "brick",
    skip: ["bottom", "n"],
  });
  builder.prism(2.5, -22.9, y0 + 0.9, y0 + 2.0, 1.15, 0.38, 8, {
    tile: "brick",
    uRep: 3,
    vRep: 1,
    a0: Math.PI / 8,
  });
  builder.box(2.25, y0 + 1.95, -23.15, 2.75, y1, -22.65, {
    tile: "brick",
    skip: ["bottom", "top"],
  });
  decals.patch(
    [2.0, y0 + 0.15, -21.98],
    [3.0, y0 + 0.15, -21.98],
    [3.0, y0 + 0.75, -21.98],
    [2.0, y0 + 0.75, -21.98],
    {
      tile: "iron",
      nu: 1,
      nv: 1,
      uRep: 1,
      vRep: 1,
      want: [0, 0, 1],
      hint: { mode: 2, k: 0.25 },
    }
  );
  fires.push({ p: [2.5, y0 + 0.18, -22.02], w: 0.9, h: 0.55, dir: [0, 0, 1] });
  world.box(1.3, y0, -23.8, 3.7, y0 + 2.0, -22.0, { house: room.hi });
  light(room, [2.5, y0 + 0.55, -21.4], "#ff8a3a", 1.6, 4.2);
  // a counter down the west wall with loaves on it
  builder.box(-2.8, y0, -23.0, -1.95, y0 + 0.98, -18.6, {
    tiles: { top: "planks", side: "wood" },
    skip: ["bottom"],
  });
  world.box(-2.8, y0, -23.0, -1.95, y0 + 0.98, -18.6, { house: room.hi });
  for (let i = 0; i < 6; i += 1) {
    builder.box(
      -2.6,
      y0 + 0.98,
      -22.6 + i * 0.68,
      -2.2,
      y0 + 1.12,
      -22.2 + i * 0.68,
      { tile: "dirt", uv: "cell", cell: 5, hint: { k: 1.4 }, skip: ["bottom"] }
    );
  }
  // shelves of bread on the east wall
  for (const y of [y0 + 0.75, y0 + 1.35, y0 + 1.95]) {
    builder.box(4.3, y - 0.05, -23.2, 4.8, y, -19.5, {
      tile: "wood",
      skip: [],
    });
    for (let i = 0; i < 5; i += 1) {
      builder.box(4.4, y, -23.0 + i * 0.7, 4.75, y + 0.15, -22.6 + i * 0.7, {
        tile: "dirt",
        uv: "cell",
        cell: 5,
        hint: { k: 1.4 },
        skip: ["bottom"],
      });
    }
  }
  for (const z of [-23.2, -19.55]) {
    builder.box(4.3, y0, z, 4.8, y0 + 2.0, z + 0.05, {
      tile: "wood",
      skip: ["bottom"],
    });
  }
  world.box(4.3, y0, -23.2, 4.8, y0 + 2.0, -19.5, { house: room.hi });
  // a table in the middle, stools and cups (the stools and cups are loose)
  builder.box(0.2, y0 + 0.78, -20.6, 2.2, y0 + 0.86, -19.2, {
    tiles: { top: "planks", side: "wood" },
  });
  for (const [x, z] of [
    [0.3, -20.5],
    [2.1, -20.5],
    [0.3, -19.3],
    [2.1, -19.3],
  ]) {
    builder.box(x - 0.05, y0, z - 0.05, x + 0.05, y0 + 0.78, z + 0.05, {
      tile: "wood",
      skip: ["bottom", "top"],
    });
  }
  world.box(0.2, y0, -20.6, 2.2, y0 + 0.86, -19.2, { house: room.hi });
  for (const [x, z] of [
    [-0.35, -19.9],
    [2.75, -19.9],
    [1.2, -21.15],
  ]) {
    props.push({ kind: "stool", x, y: y0, z });
  }
  for (const [x, z] of [
    [0.7, -19.9],
    [1.3, -19.6],
    [1.8, -20.2],
  ]) {
    props.push({ kind: "cup", x, y: y0 + 0.86, z });
  }
  // flour sacks in the corner, a barrel by the door
  for (const [x, y, z] of [
    [-1.45, 0, -23.35],
    [-0.75, 0, -23.35],
    [-1.1, 0.42, -23.3],
    [-1.5, 0, -22.65],
  ]) {
    props.push({ kind: "sack", x, y: y0 + y, z });
  }
  props.push({ kind: "barrel", x: 3.9, y: y0, z: -18.1 });
  props.push({ kind: "pot", x: -2.35, y: y0, z: -17.9 });
  // a mat inside the door and two lanterns hanging from the beams
  decals.patch(
    [0.7, y0 + 0.012, -17.45],
    [2.6, y0 + 0.012, -17.45],
    [2.6, y0 + 0.012, -18.9],
    [0.7, y0 + 0.012, -18.9],
    { tile: "rug", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [0, 1, 0] }
  );
  for (const [x, z] of [
    [-0.2, -20.6],
    [3.0, -20.6],
  ]) {
    builder.box(
      x - 0.015,
      y1 - 0.75,
      z - 0.015,
      x + 0.015,
      y1 - 0.2,
      z + 0.015,
      {
        tile: "iron",
      }
    );
    builder.prism(x, z, y1 - 1.1, y1 - 0.8, 0.14, 0.17, 4, {
      tile: "lamp",
      a0: Math.PI / 4,
      uRep: 4,
      vRep: 1,
      top: false,
      hint: { mode: 2, k: 1.3 },
    });
    builder.prism(x, z, y1 - 0.8, y1 - 0.7, 0.2, 0.02, 4, {
      tile: "iron",
      a0: Math.PI / 4,
    });
    light(room, [x, y1 - 0.95, z], "#ffd08a", 1.15, 5.2);
  }
}

// Tam's cottage: a fireplace, a quilted bed, a bookshelf, a table and two chairs, a chest, a rug
export function furnishCottage(
  builder: Builder,
  decals: Builder,
  world: World,
  room: HouseRoom,
  fires: FireSpot[],
  props: PropDef[]
) {
  const { y0, y1 } = room,
    wallX = room.x0;
  // fireplace on the west wall: hearth, pillars, mantel, chimney breast, a brick back, logs and fire
  builder.box(wallX, y0, -21.25, wallX + 0.95, y0 + 0.1, -18.75, {
    tile: "stone",
    skip: ["bottom"],
  });
  for (const [za, zb] of [
    [-21.0, -20.5],
    [-19.5, -19.0],
  ]) {
    builder.box(wallX, y0 + 0.1, za, wallX + 0.6, y0 + 1.15, zb, {
      tile: "stone",
      skip: ["bottom"],
    });
  }
  builder.box(wallX, y0 + 1.15, -21.15, wallX + 0.75, y0 + 1.3, -18.85, {
    tile: "wood",
  });
  builder.box(wallX, y0 + 1.3, -20.95, wallX + 0.5, y1, -19.05, {
    tile: "stone",
    skip: ["bottom", "top"],
  });
  builder.patch(
    [wallX + 0.02, y0 + 0.1, -20.5],
    [wallX + 0.02, y0 + 0.1, -19.5],
    [wallX + 0.02, y0 + 1.15, -19.5],
    [wallX + 0.02, y0 + 1.15, -20.5],
    {
      tile: "brick",
      nu: 1,
      nv: 1,
      uRep: 0.8,
      vRep: 1,
      want: [1, 0, 0],
      hint: { k: 0.7 },
    }
  );
  builder.patch(
    [wallX, y0 + 1.15, -20.5],
    [wallX + 0.6, y0 + 1.15, -20.5],
    [wallX + 0.6, y0 + 1.15, -19.5],
    [wallX, y0 + 1.15, -19.5],
    {
      tile: "stone",
      nu: 1,
      nv: 1,
      uRep: 0.5,
      vRep: 0.5,
      want: [0, -1, 0],
      hint: { k: 0.6 },
    }
  );
  for (const [z, angle] of [
    [-20.15, 0.3],
    [-19.85, -0.3],
  ]) {
    builder.prism(wallX + 0.32, z, y0 + 0.1, y0 + 0.22, 0.07, 0.07, 5, {
      tile: "bark",
      a0: angle,
    });
  }
  fires.push({
    p: [wallX + 0.3, y0 + 0.12, -20.0],
    w: 0.85,
    h: 0.7,
    dir: [1, 0, 0],
  });
  world.box(wallX, y0, -21.0, wallX + 0.6, y1, -19.0, { house: room.hi });
  light(room, [wallX + 0.9, y0 + 0.6, -20.0], "#ff7a2a", 1.9, 5.5);
  // the bed in the north-east corner
  builder.box(-9.6, y0, -22.8, -7.2, y0 + 0.4, -20.7, {
    tile: "wood",
    skip: ["bottom"],
  });
  builder.box(-9.55, y0 + 0.4, -22.7, -7.25, y0 + 0.58, -20.75, {
    tiles: { top: "quilt", side: "quilt" },
    skip: ["bottom"],
  });
  builder.box(-9.35, y0 + 0.58, -22.65, -7.45, y0 + 0.72, -22.15, {
    tile: "sail",
    skip: ["bottom"],
    hint: { k: 1.1 },
  });
  builder.box(-9.6, y0, -22.8, -7.2, y0 + 1.05, -22.66, {
    tile: "wood",
    skip: ["bottom"],
  });
  world.box(-9.6, y0, -22.8, -7.2, y0 + 0.58, -20.7, { house: room.hi });
  // chest at the foot of the bed
  builder.box(-9.2, y0, -20.55, -7.8, y0 + 0.5, -20.0, {
    tiles: { top: "wood", side: "crate" },
    uv: "cell",
    cell: 9,
    skip: ["bottom"],
  });
  world.box(-9.2, y0, -20.55, -7.8, y0 + 0.5, -20.0, { house: room.hi });
  // a bookshelf on the north wall
  builder.box(-12.9, y0, -22.8, -10.9, y0 + 2.0, -22.42, {
    tiles: { s: "books", side: "wood", top: "wood" },
    uv: "cell",
    cell: 9,
    skip: ["bottom"],
  });
  world.box(-12.9, y0, -22.8, -10.9, y0 + 2.0, -22.42, { house: room.hi });
  // a table with a candle, two chairs, cups; a rug underneath
  decals.patch(
    [-13.0, y0 + 0.012, -18.4],
    [-9.6, y0 + 0.012, -18.4],
    [-9.6, y0 + 0.012, -21.0],
    [-13.0, y0 + 0.012, -21.0],
    { tile: "rug", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [0, 1, 0] }
  );
  builder.box(-11.9, y0 + 0.76, -20.3, -10.3, y0 + 0.84, -19.3, {
    tiles: { top: "planks", side: "wood" },
  });
  for (const [x, z] of [
    [-11.8, -20.2],
    [-10.4, -20.2],
    [-11.8, -19.4],
    [-10.4, -19.4],
  ]) {
    builder.box(x - 0.05, y0, z - 0.05, x + 0.05, y0 + 0.76, z + 0.05, {
      tile: "wood",
      skip: ["bottom", "top"],
    });
  }
  world.box(-11.9, y0, -20.3, -10.3, y0 + 0.84, -19.3, { house: room.hi });
  builder.prism(-11.1, -19.8, y0 + 0.84, y0 + 0.98, 0.035, 0.035, 5, {
    tile: "sail",
    hint: { k: 1.2 },
  });
  builder.prism(-11.1, -19.8, y0 + 0.98, y0 + 1.03, 0.012, 0.0, 4, {
    tile: "lamp",
    hint: { mode: 2, k: 1.8 },
  });
  light(room, [-11.1, y0 + 1.15, -19.8], "#ffcc80", 0.9, 3.8);
  props.push(
    { kind: "chair", x: -12.45, y: y0, z: -19.8, rot: Math.PI / 2 },
    { kind: "chair", x: -9.75, y: y0, z: -19.8, rot: -Math.PI / 2 }
  );
  for (const [x, z] of [
    [-11.5, -19.6],
    [-10.7, -20.0],
  ]) {
    props.push({ kind: "cup", x, y: y0 + 0.84, z });
  }
  for (const [x, z] of [
    [-13.9, -21.9],
    [-13.5, -22.35],
  ]) {
    props.push({ kind: "pot", x, y: y0, z });
  }
  props.push({ kind: "crate", x: -7.65, y: y0, z: -18.0, s: 0.6 });
}
