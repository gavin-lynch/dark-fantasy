// The atlas machinery: tiny painted tiles laid out on one 512x576 canvas and
// cut to 16 colours each (a 4-bit CLUT) with ps1Texture, so the whole level is
// one material and one draw call. WHAT the tiles paint is content — it comes
// in as a spec (from the game's presentation/painters/atlas.ts); this file only knows how to
// lay out, paint and quantize a grid of tiles.
import * as THREE from "three";
import { rng } from "@df/core/math/random.ts";
import { ps1Texture } from "../material/psx.ts";
import { canvas2d, texFromCanvas } from "./canvas.ts";

const ATLAS_W = 512,
  ATLAS_H = 576;
// tile name -> [x, y, w, h] in atlas pixels, filled by makeAtlas()
export const TILES: Record<string, [number, number, number, number]> = {};

// the rect of a tile in uv space (canvas textures are flipped, so v runs up from the tile's bottom row)
export function tileUV(name: string) {
  const rect = TILES[name];
  if (!rect) {
    throw new Error(`no tile ${name}`);
  }
  return [
    rect[0] / ATLAS_W,
    1 - (rect[1] + rect[3]) / ATLAS_H,
    rect[2] / ATLAS_W,
    rect[3] / ATLAS_H,
  ];
}

// tileUV's answers for the builders, kept until the next layout moves the tiles
const TILE_UVS = new Map<string, readonly number[]>();
export function cachedTileUV(name: string): readonly number[] {
  let uv = TILE_UVS.get(name);
  if (!uv) {
    uv = tileUV(name);
    TILE_UVS.set(name, uv);
  }
  return uv;
}

// what a game's painted tiles look like to the engine: name -> rect; name ->
// painter (g, w, h, r); cut = see-through tiles (tighter mottle); noQuant =
// skip the CLUT cut
export interface AtlasSpec {
  tiles: Record<string, [number, number, number, number] | undefined>;
  paint: Record<
    string,
    (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      rand: () => number
    ) => void
  >;
  cut?: Set<string>;
  noQuant?: Set<string>;
}

// fill the tile-rect registry without painting anything: a game that loads a
// BAKED atlas (tools/bake-textures.ts) still needs the layout, because the
// whole level's UVs come from tileUV()
export function layoutAtlas({ tiles }: AtlasSpec) {
  TILE_UVS.clear();
  for (const [name, rect] of Object.entries(tiles)) {
    if (!rect) {
      continue;
    } // placeholder rects, split further in the spec
    TILES[name] = rect;
  }
}

// a baked atlas file -> the very texture settings texFromCanvas gives a
// painted one: nearest, no mips, display values. The bake's identity check
// and golden pair four prove these pixels equal the painted ones.
export async function loadBakedAtlas(file: string): Promise<THREE.Texture> {
  const tex = await new THREE.TextureLoader().loadAsync(file);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function makeAtlas({
  tiles,
  paint,
  cut = new Set(),
  noQuant = new Set(),
}: AtlasSpec) {
  layoutAtlas({ tiles, paint, cut, noQuant });
  const { canvas, g: ctx } = canvas2d(ATLAS_W, ATLAS_H, "makeAtlas");
  let seed = 11;
  for (const [name, rect] of Object.entries(tiles)) {
    if (!rect) {
      continue;
    } // placeholder rects, split further in the spec
    const [x, y, w, h] = rect;
    const { canvas: tileCanvas, g: tileCtx } = canvas2d(
      w,
      h,
      `makeAtlas tile "${name}"`
    );
    seed += 101;
    paint[name](tileCtx, w, h, rng(seed));
    if (!noQuant.has(name)) {
      ps1Texture(tileCtx, w, h, {
        colors: 16,
        mottle: cut.has(name) ? 0.03 : 0.07,
        seed,
        dither: 8,
      });
    }
    ctx.drawImage(tileCanvas, x, y);
  }
  return texFromCanvas(canvas, false);
}
