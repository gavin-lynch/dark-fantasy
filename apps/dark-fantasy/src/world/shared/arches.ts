// Arches: the solid spandrels that fill the wall around an arched opening, the fan of
// triangles that fills a half-round arch's corners, and the soffit under its curve.
import type { Builder } from "@df/render/mesh/builder.ts";
import { lerp3, norm, sub } from "@df/core/math/vec3.ts";
import type { Point3 } from "./types.ts";

export interface SpandrelSpec {
  /** the axis the wall faces along (default "z"); the opening runs across the other one */
  axis?: "x" | "z";
  face: number;
  normal: number;
  /** the opening's centre across the wall; -0 (the default) adds nothing, keeping a -0 crown's sign */
  centre?: number;
  halfW: number;
  springY: number;
  rise: number;
  cornerY: number;
  sweep: number;
  uvScale: number;
}

// the spandrels of a round-headed opening in a wall facing `normal` along `axis`: on each side, the fan between
// the arch (springing at springY halfW out from the centre, rising rise to the crown over sweep x 90 degrees)
// and the opening's square corner at cornerY, a hair proud of the face. UVs run across the wall and up.
export function archSpandrels(
  builder: Pick<Builder, "tri">,
  {
    axis = "z",
    face,
    normal,
    centre = -0,
    halfW,
    springY,
    rise,
    cornerY,
    sweep,
    uvScale,
  }: SpandrelSpec
) {
  const across = axis === "z" ? 0 : 2,
    at = (along: number, y: number, depth: number): Point3 =>
      axis === "z" ? [along, y, depth] : [depth, y, along],
    uv = (q: number[]) => [q[across] / uvScale, q[1] / uvScale],
    want = axis === "z" ? [0, 0, normal] : [normal, 0, 0];
  for (const side of [-1, 1]) {
    const pts: Point3[] = [];
    for (let i = 0; i <= 7; i += 1) {
      const frac = i / 7,
        arc = (Math.PI / 2) * sweep;
      pts.push(
        at(
          centre +
            side *
              (halfW -
                (halfW * (1 - Math.cos(frac * arc))) / (1 - Math.cos(arc))),
          springY + (rise * Math.sin(frac * arc)) / Math.sin(arc),
          face + normal * 0.01
        )
      );
    }
    const corner = at(centre + side * halfW, cornerY, face + normal * 0.01);
    for (let i = 0; i < 7; i += 1) {
      builder.tri(
        corner,
        pts[i],
        pts[i + 1],
        uv(corner),
        uv(pts[i]),
        uv(pts[i + 1]),
        "castle",
        { want }
      );
    }
  }
}

// a half-round arch's corners filled in eight steps: each step's triangle runs from the opening's top corner on
// its side (topA under the first half of the arc, topB under the second) to the arc between the step's angles
export function archFan(
  builder: Pick<Builder, "tri">,
  arc: (angle: number) => number[],
  topA: number[],
  topB: number[],
  uv: (q: number[]) => number[],
  tile: string,
  want: readonly number[]
) {
  for (let k = 0; k < 8; k += 1) {
    const arcA = arc((k / 8) * Math.PI),
      arcB = arc(((k + 1) / 8) * Math.PI),
      corner = k < 4 ? topA : topB;
    builder.tri(corner, arcA, arcB, uv(corner), uv(arcA), uv(arcB), tile, {
      want,
    });
  }
}

/** the soffit's tile and texture repeats */
export interface SoffitSpec {
  tile: string;
  uRep: number;
  vRep: number;
}

// the underside of a half-round arch: eight patches from the outer face's curve to the inner's,
// each facing the arch's centre
export function archSoffit(
  builder: Pick<Builder, "patch">,
  outer: (angle: number) => number[],
  inner: (angle: number) => number[],
  centre: readonly number[],
  spec: SoffitSpec
) {
  for (let k = 0; k < 8; k += 1) {
    const angA = (k / 8) * Math.PI,
      angB = ((k + 1) / 8) * Math.PI,
      arcA = outer(angA),
      arcB = outer(angB),
      mid = lerp3(arcA, arcB, 0.5);
    builder.patch(arcA, arcB, inner(angB), inner(angA), {
      tile: spec.tile,
      nu: 1,
      nv: 1,
      uRep: spec.uRep,
      vRep: spec.vRep,
      want: norm(sub(centre, mid)),
    });
  }
}
