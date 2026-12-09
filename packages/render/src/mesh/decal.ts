// Flat and turning pieces any builder pass sets down: a picture laid on a
// wall (a window, a banner, a door, a sign), and a spoked wheel turned onto
// the x or z axis.
import { add, cross, mul, norm } from "@df/core/math/vec3.ts";
import type { Builder, Hint } from "./builder.ts";

// a flat picture on a wall (a window, a banner, a door), facing `out`, centred at c
export function decal(
  builder: Pick<Builder, "patch">,
  center: readonly number[],
  out: number[],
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
