// The builder's contract with the bake and the GPU: triangles turn to face `want`, boxes emit their faces less
// the skipped ones, an idle builder emits nothing, and the bake lights a vertex once per position, normal and mode.
import { expect, test } from "bun:test";
import { Builder } from "../../src/mesh/builder.ts";
import { bake, openSky } from "../../src/bake/bake.ts";
import type { BakeLight } from "../../src/bake/bake.ts";
import { layoutAtlas } from "../../src/texture/textures.ts";
import * as THREE from "three";

layoutAtlas({ tiles: { probe: [0, 0, 32, 32] }, paint: {} });

test("tri swaps its winding to face want, and its normal with it", () => {
  const up = new Builder(),
    down = new Builder();
  const a = [0, 0, 0],
    b = [1, 0, 0],
    c = [0, 0, 1];
  up.tri(a, b, c, [0, 0], [1, 0], [0, 1], "probe", { want: [0, 1, 0] });
  down.tri(a, b, c, [0, 0], [1, 0], [0, 1], "probe", { want: [0, -1, 0] });
  const plus0 = (v: number) => v + 0;
  expect(up.normals.slice(0, 3).map(plus0)).toEqual([0, 1, 0]);
  expect(down.normals.slice(0, 3).map(plus0)).toEqual([0, -1, 0]);
  expect(up.positions).toEqual([0, 0, 0, 0, 0, 1, 1, 0, 0]);
  expect(down.positions).toEqual([0, 0, 0, 1, 0, 0, 0, 0, 1]);
  expect(up.uv).toEqual([0, 0, 0, 1, 1, 0]);
});

test("box emits its faces (two triangles a cell), less the skipped faces", () => {
  const all = new Builder(),
    open = new Builder();
  // a metre box: one cell a face (the cells are 1.6 m)
  all.box(0, 0, 0, 1, 1, 1, { tile: "probe" });
  open.box(0, 0, 0, 1, 1, 1, { tile: "probe", skip: ["top", "bottom"] });
  expect(all.count).toBe(6 * 6);
  expect(open.count).toBe(4 * 6);
});

test("an idle builder emits no geometry", () => {
  const idle = new Builder(true);
  idle.box(0, 0, 0, 1, 1, 1, { tile: "probe" });
  expect(idle.count).toBe(0);
});

test("geometry carries position, normal, uv, tile and fade, and colour when given", () => {
  const builder = new Builder();
  builder.fadeId = 3;
  builder.box(0, 0, 0, 1, 1, 1, { tile: "probe" });
  const plain = builder.geometry(),
    lit = builder.geometry({
      colors: new Float32Array(builder.count * 3).fill(0.5),
    });
  expect(plain.getAttribute("tile").itemSize).toBe(4);
  expect(plain.getAttribute("fade").getX(0)).toBe(3);
  expect(plain.getAttribute("color")).toBeUndefined();
  expect(lit.getAttribute("color").count).toBe(builder.count);
});

const LIGHT: BakeLight = {
  sun: { r: 1, g: 1, b: 1 },
  sunK: 1,
  sky: { r: 0.2, g: 0.3, b: 0.4 },
  skyK: 0.5,
  fillDir: { x: 0, y: 1, z: 0 },
  fill: { r: 0, g: 0, b: 0 },
  fillK: 0,
  bounce: { r: 0, g: 0, b: 0 },
  bounceK: 0,
  window: { col: { r: 1, g: 1, b: 1 }, k: 0, r: 1 },
};

test("bake: a lit-window vertex (mode 2) is its own shade, the rest are lit and scaled by it", () => {
  const builder = new Builder();
  builder.tri(
    [0, 0, 0],
    [1, 0, 0],
    [0, 0, 1],
    [0, 0],
    [1, 0],
    [0, 1],
    "probe",
    { want: [0, 1, 0], hint: { mode: 2, k: 0.95 } }
  );
  builder.tri(
    [0, 0, 0],
    [1, 0, 0],
    [0, 0, 1],
    [0, 0],
    [1, 0],
    [0, 1],
    "probe",
    { want: [0, 1, 0], hint: { k: 0.5 } }
  );
  builder.tri(
    [0, 0, 0],
    [1, 0, 0],
    [0, 0, 1],
    [0, 0],
    [1, 0],
    [0, 1],
    "probe",
    { want: [0, 1, 0] }
  );
  const out = bake(builder, openSky([]), LIGHT, new THREE.Vector3(0, 1, 0));
  expect(Array.from(out.slice(0, 9))).toEqual(
    new Array(9).fill(Math.fround(0.95))
  );
  for (let i = 0; i < 9; i += 1) {
    expect(out[9 + i]).toBeCloseTo(out[18 + i] * 0.5, 6);
  }
  expect(out[18]).toBeGreaterThan(0);
});
