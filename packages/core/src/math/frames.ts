// A rectangle's four wall faces, as the walled buildings walk them: each
// from the corner on its left seen from outside, along the wall to its
// right, with its length and its outward normal.

/** a wall of a rectangle by the way it faces: south (+z), north, east (+x), west */
export type WallFace = "s" | "n" | "e" | "w";

export interface RectFace {
  /** the corner it starts from */
  o: [number, number, number];
  /** along the wall */
  u: [number, number, number];
  /** its length */
  L: number;
  /** its outward normal */
  out: [number, number, number];
}

/** the four faces of the rectangle x0..x1 by z0..z1, at height y0 */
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
