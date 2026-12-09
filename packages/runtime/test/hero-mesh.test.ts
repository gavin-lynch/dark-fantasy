// The hero mesh: blank's flat quads and the knight's triangle pairs must lay down the same buffers, and a
// triangle given a point inside the body turns to face away from it.
import { describe, expect, test } from "bun:test";
import { emptyHeroMesh, heroQuad, heroTri } from "../src/hero/mesh.ts";

const corners = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0.5],
  [0, 1, 0.25],
] as const;
const uvs = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

describe("hero mesh", () => {
  test("a quad is the triangle pair a b c, a c d on one bone, flat", () => {
    const quad = emptyHeroMesh(),
      pair = emptyHeroMesh();
    heroQuad(quad, 7, corners, uvs);
    const [a, b, c, d] = corners,
      [ua, ub, uc, ud] = uvs;
    heroTri(pair, a, b, c, ua, ub, uc, 7, 7, 7, null);
    heroTri(pair, a, c, d, ua, uc, ud, 7, 7, 7, null);
    expect(quad).toEqual(pair);
    expect(quad.b).toEqual([7, 7, 7, 7, 7, 7]);
    expect(quad.s).toEqual([0, 0, 0, 0, 0, 0]);
  });
  test("a triangle facing the inside point swaps b and c with their uv and bones", () => {
    const [a, b, c] = corners;
    const outward = emptyHeroMesh(),
      inward = emptyHeroMesh();
    // a b c winds to +z-ish; a point behind it keeps the order, one in front flips it
    heroTri(
      outward,
      a,
      b,
      c,
      [0, 0],
      [1, 0],
      [1, 1],
      1,
      2,
      3,
      [0.5, 0.3, -5],
      4
    );
    heroTri(inward, a, b, c, [0, 0], [1, 0], [1, 1], 1, 2, 3, [0.5, 0.3, 5], 4);
    expect(outward.p).toEqual([...a, ...b, ...c]);
    expect(inward.p).toEqual([...a, ...c, ...b]);
    expect(inward.uv).toEqual([0, 0, 1, 1, 1, 0]);
    expect(inward.b).toEqual([1, 3, 2]);
    expect(inward.s).toEqual([4, 4, 4]);
  });
});
