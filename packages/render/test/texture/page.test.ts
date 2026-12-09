// pageUV: a region of a painted page, u across and v down it, to texture uv
// (v up). Every painted actor maps its meshes through it.
import { expect, test } from "bun:test";
import { pageUV } from "../../src/texture/page.ts";

test("pageUV maps a region's corners to the page's uv, v flipped", () => {
  const at = pageUV(256);
  const region = [64, 32, 128, 64];
  expect(at(region, 0, 0)).toEqual([0.25, 0.875]);
  expect(at(region, 1, 1)).toEqual([0.75, 0.625]);
  expect(at(region, 0.5, 0.5)).toEqual([0.5, 0.75]);
  expect(at([0, 0, 256, 256], 0, 1)).toEqual([0, 0]);
});
