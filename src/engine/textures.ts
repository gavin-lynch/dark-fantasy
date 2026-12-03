// The atlas machinery: tiny painted tiles laid out on one 512x576 canvas and
// cut to 16 colours each (a 4-bit CLUT) with ps1Texture, so the whole level is
// one material and one draw call. WHAT the tiles paint is content — it comes
// in as a spec (from game/texture-painters.ts); this file only knows how to
// lay out, paint and quantize a grid of tiles.
import * as THREE from "three";
import { rng, ps1Texture, texFromCanvas } from "./ps1.ts";

const AW = 512,
  AH = 576;
// tile name -> [x, y, w, h] in atlas pixels, filled by makeAtlas()
export const TILES: Record<string, [number, number, number, number]> = {};

// the rect of a tile in uv space (canvas textures are flipped, so v runs up from the tile's bottom row)
export function tileUV(name) {
  const t = TILES[name];
  if (!t) {
    throw new Error(`no tile ${name}`);
  }
  return [t[0] / AW, 1 - (t[1] + t[3]) / AH, t[2] / AW, t[3] / AH];
}

// what a game's painted tiles look like to the engine: name -> rect; name ->
// painter (g, w, h, r); cut = see-through tiles (tighter mottle); noQuant =
// skip the CLUT cut
export interface AtlasSpec {
  tiles: Record<string, [number, number, number, number] | undefined>;
  paint: Record<
    string,
    (g: CanvasRenderingContext2D, w: number, h: number, r: () => number) => void
  >;
  cut?: Set<string>;
  noQuant?: Set<string>;
}

// fill the tile-rect registry without painting anything: a game that loads a
// BAKED atlas (tools/bake-textures.ts) still needs the layout, because the
// whole level's UVs come from tileUV()
export function layoutAtlas({ tiles }: AtlasSpec) {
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
  const t = await new THREE.TextureLoader().loadAsync(file);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export function makeAtlas({
  tiles,
  paint,
  cut = new Set(),
  noQuant = new Set(),
}: AtlasSpec) {
  layoutAtlas({ tiles, paint, cut, noQuant });
  const c = document.createElement("canvas");
  c.width = AW;
  c.height = AH;
  const g = c.getContext("2d", { willReadFrequently: true });
  let seed = 11;
  for (const [name, rect] of Object.entries(tiles)) {
    if (!rect) {
      continue;
    } // placeholder rects, split further in the spec
    const [x, y, w, h] = rect;
    const t = document.createElement("canvas");
    t.width = w;
    t.height = h;
    const tg = t.getContext("2d", { willReadFrequently: true });
    seed += 101;
    paint[name](tg, w, h, rng(seed));
    if (!noQuant.has(name)) {
      ps1Texture(tg, w, h, {
        colors: 16,
        mottle: cut.has(name) ? 0.03 : 0.07,
        seed,
        dither: 8,
      });
    }
    g.drawImage(t, x, y);
  }
  return texFromCanvas(c, false);
}
