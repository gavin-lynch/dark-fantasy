// Tilted boxes and mirrored halves: rbox turns a box about its centre (headstones, braces, crosses),
// and halfTurn builds one half of a symmetric thing and mirrors it to the other side.
import * as THREE from "three";
import type { Builder } from "@df/render/mesh/builder.ts";
import { cross, len, norm, sub } from "@df/core/math/vec3.ts";
import type { World, WorldBoxOpts } from "@df/sim/world.ts";
import type { BoxOpts, Hint, PatchOpts, PrismOpts, Point3 } from "./types.ts";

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

// a box's eight corners, scaled by its half-size, turned by quat and set at its centre: the -z face's four,
// then the +z face's, each in the order (-x,-y), (+x,-y), (+x,+y), (-x,+y)
export function turnedCorners(
  center: readonly number[],
  halfSize: readonly number[],
  quat: THREE.Quaternion
) {
  return [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ].map(([x, y, z]) =>
    new THREE.Vector3(x * halfSize[0], y * halfSize[1], z * halfSize[2])
      .applyQuaternion(quat)
      .add(new THREE.Vector3(...center))
      .toArray()
  );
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
  const corners = turnedCorners(center, halfSize, quat);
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
  function mirrorDir(v: readonly number[]): Point3;
  function mirrorDir<F extends false | null | undefined>(
    v: readonly number[] | F
  ): Point3 | F;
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
