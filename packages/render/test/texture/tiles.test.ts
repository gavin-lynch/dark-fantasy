// The builders' tile UVs follow the atlas layout: a second layout that moves a tile moves its UVs too.
import { expect, test } from "bun:test";
import {
  cachedTileUV,
  layoutAtlas,
  tileUV,
} from "../../src/texture/textures.ts";

test("cachedTileUV answers what tileUV does, and a new layout refreshes it", () => {
  layoutAtlas({ tiles: { probe: [0, 0, 32, 32] }, paint: {} });
  const first = cachedTileUV("probe");
  expect(first).toEqual(tileUV("probe"));
  expect(cachedTileUV("probe")).toBe(first);
  layoutAtlas({ tiles: { probe: [64, 32, 32, 32] }, paint: {} });
  expect(cachedTileUV("probe")).toEqual(tileUV("probe"));
  expect(cachedTileUV("probe")).not.toEqual(first);
});
