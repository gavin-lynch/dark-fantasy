// Arches: the solid spandrels that fill the wall around an arched opening.
import type { Builder } from "@df/render/mesh/builder.ts";
import type { Point3 } from "./types.ts";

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
