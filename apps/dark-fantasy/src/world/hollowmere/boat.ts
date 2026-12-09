// The rowing boat moored off the jetty: its hull, thwarts and mast, and where it rides and is tied.
import { Builder } from "@df/render/mesh/builder.ts";
import type { Point3 } from "../shared/types.ts";
import type { MooringLine } from "@df/runtime/props/props.ts";
import { mul, norm } from "@df/core/math/vec3.ts";

// the rowing boat's hull, thwarts and mast (a moving mesh, lit by the GTE lights, not baked)
export function boatGeometry() {
  const boat = new Builder();
  const stations = [
    [-2.5, 0.05, 0.95, 0.75],
    [-1.8, 0.6, 0.85, 0.15],
    [-0.6, 0.9, 0.8, -0.2],
    [0.6, 0.92, 0.8, -0.22],
    [1.8, 0.7, 0.82, 0.05],
    [2.6, 0.08, 1.0, 0.8],
  ];
  const sec = ([z, w, top, bot]: [number, number, number, number]) => [
    [-w, top, z] as Point3,
    [-w * 0.92, (top + bot) / 2 + 0.1, z] as Point3,
    [0, bot - 0.15, z] as Point3,
    [w * 0.92, (top + bot) / 2 + 0.1, z] as Point3,
    [w, top, z] as Point3,
  ];
  const sections = stations.map((station) =>
    sec(station as [number, number, number, number])
  );
  for (let i = 0; i < sections.length - 1; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      const a = sections[i][j],
        b = sections[i][j + 1],
        c = sections[i + 1][j + 1],
        d = sections[i + 1][j];
      const out = norm([
        (a[0] + b[0]) / 2 || 0.001,
        j === 1 || j === 2 ? -0.6 : 0.1,
        0,
      ]);
      const v0 = j < 2 ? j / 2 : (4 - j) / 2,
        v1 = j < 2 ? (j + 1) / 2 : (3 - j) / 2;
      boat.tri(
        a,
        b,
        c,
        [i / 2, 1 - v0],
        [i / 2, 1 - v1],
        [(i + 1) / 2, 1 - v1],
        "hull",
        { want: out }
      );
      boat.tri(
        a,
        c,
        d,
        [i / 2, 1 - v0],
        [(i + 1) / 2, 1 - v1],
        [(i + 1) / 2, 1 - v0],
        "hull",
        { want: out }
      );
      boat.tri(a, c, b, [0, 0], [1, 1], [0, 1], "wood", {
        want: mul(out, -1),
        hint: { k: 0.8 },
      });
      boat.tri(a, d, c, [0, 0], [1, 0], [1, 1], "wood", {
        want: mul(out, -1),
        hint: { k: 0.8 },
      });
    }
  }
  boat.box(-0.75, 0.32, -1.6, 0.75, 0.4, 1.7, { tile: "planks" });
  for (const z of [-0.9, 0.9]) {
    boat.box(-0.8, 0.55, z - 0.18, 0.8, 0.62, z + 0.18, { tile: "planks" });
  }
  boat.prism(0, 1.4, 0.4, 2.6, 0.05, 0.04, 5, { tile: "wood" });
  return boat.geometry();
}

// where the boat rides, and its two mooring lines to the jetty posts
export function boatBerth() {
  return {
    pos: [-5.6, 0.1, 25.8],
    moor: [
      [[-3.4, 1.4, 27.5], [0.6, 0.7, 2.2], 2.4],
      [[-3.4, 1.4, 24.1], [0.6, 0.7, -2.1], 2.4],
    ] satisfies MooringLine[],
  };
}
