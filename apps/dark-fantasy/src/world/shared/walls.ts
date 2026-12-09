// Walls with their cells: each face laid as a grid of plastered cells, windows and doors as
// cells of their own (lit windows draw at full brightness), and the half-timbering over them.
import { rectFaces } from "@df/core/math/frames.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import { cross, add, mul } from "@df/core/math/vec3.ts";
import type { Point3, OpenMap, OpenSlot, Hint } from "./types.ts";

// one wall's run of cells: its start corner, the direction along it, the cell width and its outward normal
interface WallFrame {
  o: Point3;
  u: Point3;
  cw: number;
  want: Point3;
}

export const GLOW = { mode: 2, k: 0.95 };

// a lit window: drawn at full brightness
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
