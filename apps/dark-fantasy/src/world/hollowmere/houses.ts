// Houses you can go into: cottages and shops built as "rooms" the camera can fade out, with real
// interiors — a hearth, furniture, stairs to a loft. The wall builder lays each face as a grid of
// cells (wallTile/wallRows), windows and doors are their own cells (wallFace -> houseWallColumn ->
// doorArch/doorOpening), and the roof is gabled over the room (houseRoof). enterable() in
// house-enterable.ts is the shared front door; house-furnish.ts dresses the insides.
import type { Site } from "@df/runtime/world/site.ts";
import type { RectFace } from "@df/core/math/frames.ts";
import { solidBox } from "@df/runtime/world/solid.ts";
import type * as THREE from "three";
import type { Builder } from "@df/render/mesh/builder.ts";
import { add, dot, len, lerp3, mul, norm, sub } from "@df/core/math/vec3.ts";
import type { World } from "@df/sim/world.ts";
import type { Room, RoomWindow } from "@df/core/world/data.ts";
import { chimney, gable } from "../shared/roofs.ts";
import { GLOW, timbers } from "../shared/walls.ts";
import type { FadeDoor, Hint, OpenMap, OpenSlot } from "../shared/types.ts";

// fade group per wall face ("s", "n", "e", "w") and the roof
type FadeIds = Record<string, number>;
export interface HouseRoom extends Room {
  doors: FadeDoor[];
  amb: THREE.Color;
  outer: { x0: number; z0: number; x1: number; z1: number; top: number };
  w: number;
}
// the house being built: its builders, its frame and what the walls collect for the room
export interface House {
  B: Builder;
  W: World;
  chimneys: Site["chimneys"];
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
  doors: FadeDoor[];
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
export type FurnishBuilder = Pick<Builder, "box" | "prism" | "patch">;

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
  face: RectFace,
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
  face: RectFace,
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
  face: RectFace,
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
  face: RectFace,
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
  // flush with the floor: no lip at the threshold
  solidBox(
    builder,
    world,
    stepCenter[0] - halfSize[0],
    base - 0.6,
    stepCenter[2] - halfSize[2],
    stepCenter[0] + halfSize[0],
    y0,
    stepCenter[2] + halfSize[2],
    { tile: "stone", skip: ["bottom"] }
  );
  builder.fadeId = ids[faceKey];
}
// the doorway in one column of a wall: jambs, lintel, arch, the door record, the step; returns its span
export function doorOpening(
  house: House,
  faceKey: string,
  face: RectFace,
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
  face: RectFace,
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
    chimney(builder, world, house.chimneys, chimneySpec, y1, rise);
  }
}
