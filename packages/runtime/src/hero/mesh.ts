// The hero mesh as the builders fill it: positions, uv, a bone per vertex
// and a smoothing group per vertex (0 = flat). A triangle can be turned to
// face away from a point inside the body, so a loft's winding never has to be
// worked out by hand; a quad is two triangles on one bone.
import { cross as crs, dot, sub } from "@df/core/math/vec3.ts";
import type { HeroMesh } from "./rig.ts";

type Point = readonly number[];

export const emptyHeroMesh = (): HeroMesh => ({
  p: [] as number[],
  uv: [] as number[],
  b: [] as number[],
  s: [] as number[],
});

/** one triangle, wound to face away from `inside` when there is one */
export function heroTri(
  mesh: HeroMesh,
  A: Point,
  B: Point,
  C: Point,
  uvA: number[],
  uvB: number[],
  uvC: number[],
  boneA: number,
  boneB: number,
  boneC: number,
  inside: Point | null,
  smoothGroup = 0
) {
  let B2 = B,
    C2 = C,
    ub2 = uvB,
    uc2 = uvC,
    bb2 = boneB,
    bc2 = boneC;
  const normal = crs(sub(B2, A), sub(C2, A)),
    mid = [
      (A[0] + B2[0] + C2[0]) / 3,
      (A[1] + B2[1] + C2[1]) / 3,
      (A[2] + B2[2] + C2[2]) / 3,
    ];
  if (inside && dot(normal, sub(mid, inside)) < 0) {
    B2 = C;
    C2 = B;
    ub2 = uvC;
    uc2 = uvB;
    bb2 = boneC;
    bc2 = boneB;
  }
  mesh.p.push(...A, ...B2, ...C2);
  mesh.uv.push(...uvA, ...ub2, ...uc2);
  mesh.b.push(boneA, bb2, bc2);
  mesh.s.push(smoothGroup, smoothGroup, smoothGroup);
}

/** a quad a b c d (anticlockwise seen from outside) on one bone, flat */
export function heroQuad(
  mesh: HeroMesh,
  bone: number,
  [a, b, c, d]: readonly Point[],
  [uvA, uvB, uvC, uvD]: readonly number[][]
) {
  heroTri(mesh, a, b, c, uvA, uvB, uvC, bone, bone, bone, null);
  heroTri(mesh, a, c, d, uvA, uvC, uvD, bone, bone, bone, null);
}
