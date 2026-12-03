// The atlas machinery: tiny painted tiles laid out on one 512x576 canvas and
// cut to 16 colours each (a 4-bit CLUT) with ps1Texture, so the whole level is
// one material and one draw call. WHAT the tiles paint is content — it comes
// in as a spec (from game/texture-painters.ts); this file only knows how to
// lay out, paint and quantize a grid of tiles.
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

// spec.tiles: name -> [x, y, w, h]; spec.paint: name -> (g, w, h, r) painter;
// spec.cut: see-through tiles (tighter mottle); spec.noQuant: skip the CLUT cut
export function makeAtlas({
  tiles,
  paint,
  cut = new Set(),
  noQuant = new Set(),
}: {
  tiles: Record<string, [number, number, number, number]>;
  paint: Record<
    string,
    (g: CanvasRenderingContext2D, w: number, h: number, r: () => number) => void
  >;
  cut?: Set<string>;
  noQuant?: Set<string>;
}) {
  const c = document.createElement("canvas");
  c.width = AW;
  c.height = AH;
  const g = c.getContext("2d", { willReadFrequently: true });
  let seed = 11;
  for (const [name, rect] of Object.entries(tiles) as [
    string,
    [number, number, number, number] | undefined,
  ][]) {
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
    TILES[name] = rect;
  }
  return texFromCanvas(c, false);
}
