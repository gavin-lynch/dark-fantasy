// A rectangle's four wall faces, as the walled buildings walk them: each from the corner on its left seen from
// outside, along the wall to its right, with its length and its outward normal.
import type { Point3, WallFace } from "./types.ts";

export interface RectFace {
  o: Point3;
  u: Point3;
  L: number;
  out: Point3;
}

export function rectFaces(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y0: number
): Record<WallFace, RectFace> {
  return {
    s: { o: [x0, y0, z1], u: [1, 0, 0], L: x1 - x0, out: [0, 0, 1] },
    n: { o: [x1, y0, z0], u: [-1, 0, 0], L: x1 - x0, out: [0, 0, -1] },
    e: { o: [x1, y0, z1], u: [0, 0, -1], L: z1 - z0, out: [1, 0, 0] },
    w: { o: [x0, y0, z0], u: [0, 0, 1], L: z1 - z0, out: [-1, 0, 0] },
  };
}
