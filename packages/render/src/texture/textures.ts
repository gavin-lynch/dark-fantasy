// The atlas machinery: tiny painted tiles laid out on one 512x576 canvas and
// cut to 16 colours each (a 4-bit CLUT) with ps1Texture, so the whole level is
// one material and one draw call. WHAT the tiles paint is content — it comes
// in as a spec (from the game's presentation/painters/atlas.ts); this file only knows how to
// lay out, paint and quantize a grid of tiles.
import * as THREE from "three";
import { texFromCanvas } from "./canvas.ts";
import { canvasTex } from "./canvas.ts";
import { rng } from "../material/psx.ts";
import { ps1Texture } from "../material/psx.ts";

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
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx === null) {
    throw new Error("makeAtlas: no 2d context");
  }
  let seed = 11;
  for (const [name, rect] of Object.entries(tiles)) {
    if (!rect) {
      continue;
    } // placeholder rects, split further in the spec
    const [x, y, w, h] = rect;
    const tileCanvas = document.createElement("canvas");
    tileCanvas.width = w;
    tileCanvas.height = h;
    const tileCtx = tileCanvas.getContext("2d", { willReadFrequently: true });
    if (tileCtx === null) {
      throw new Error(`makeAtlas: no 2d context for tile "${name}"`);
    }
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

// ---------- named static sprites ----------
// The atlas story, continued: the game's other one-shot painted textures —
// the enemy page, the fish skins, the rune circle, the banner — each
// register here by name, next to the painter that draws them. The bake
// (tools/bake-textures.ts) paints every registered sprite into a PNG; boot
// loads back whatever the manifest lists (loadBakedSprites); and a site
// asks by name: spriteTex hands out the baked texture when one was served
// and paints the canvas otherwise, exactly as the atlas fallback works.
// The bake's decode check and golden pair seven prove both paths are the
// same pixels, so a site that switches from paint to file cannot move a
// single colour.
interface SpriteEntry {
  w: number;
  h: number;
  repeat: boolean;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}
const spriteEntries = new Map<string, SpriteEntry>();
const bakedSprites = new Map<string, THREE.Texture>();

/** Register a deterministic sprite. Modules call this at their own top
 * level, beside the painter, so importing the module registers the sprite. */
export function defineSprite(
  name: string,
  w: number,
  h: number,
  draw: SpriteEntry["draw"],
  repeat = true
): void {
  spriteEntries.set(name, { w, h, draw, repeat });
}

/** every registered name, in registration order (the bake's work list) */
export function spriteNames(): string[] {
  return [...spriteEntries.keys()];
}

/** the registration (the bake needs w/h/repeat to file and manifest it) */
export function spriteEntry(name: string): SpriteEntry | undefined {
  return spriteEntries.get(name);
}

/** the registered sprite's paint, as a fresh canvas (the bake's input) */
export function paintSprite(name: string): HTMLCanvasElement {
  const entry = spriteEntries.get(name);
  if (!entry) {
    throw new Error(`paintSprite: no sprite registered as "${name}"`);
  }
  const canvas = document.createElement("canvas");
  canvas.width = entry.w;
  canvas.height = entry.h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx === null) {
    throw new Error(`paintSprite: no 2d context for "${name}"`);
  }
  entry.draw(ctx, entry.w, entry.h);
  return canvas;
}

/** the sprite: baked bytes when the files were served, the paint otherwise.
 * An unregistered name is a typo, and a loud one. */
export function spriteTex(name: string): THREE.Texture {
  const entry = spriteEntries.get(name);
  if (!entry) {
    throw new Error(`spriteTex: no sprite registered as "${name}"`);
  }
  const baked = bakedSprites.get(name);
  if (baked) {
    return baked;
  }
  return canvasTex(entry.w, entry.h, entry.draw, { repeat: entry.repeat });
}

/** whether the named sprite is currently served from a baked file (the
 * golden harness's binding check: a site whose name typo'd falls back to
 * paint silently, and this says so loudly) */
export function spriteIsBaked(name: string): boolean {
  return bakedSprites.has(name);
}

/** Boot: fetch the manifest and load the sprites it lists, under their
 * names, with the PSX sampler contract (loadBakedAtlas gives that) and the
 * wrap each sprite was registered with. No manifest, no dir, a torn entry:
 * those sprites simply stay unbaked and their sites paint, as they always
 * did — the fallback is the whole point of the pattern. */
export async function loadBakedSprites(manifestFile: string): Promise<void> {
  let manifest: {
    sprites?: Record<string, { file: string; repeat?: boolean }>;
  };
  try {
    const resp = await fetch(manifestFile);
    if (!resp.ok) {
      return;
    }
    manifest = await resp.json();
  } catch {
    return;
  }
  const dir = manifestFile.slice(0, manifestFile.lastIndexOf("/") + 1);
  await Promise.all(
    Object.entries(manifest.sprites ?? {}).map(async ([name, entry]) => {
      try {
        const tex = await loadBakedAtlas(dir + entry.file);
        if (entry.repeat) {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
        }
        bakedSprites.set(name, tex);
      } catch {
        // this one paints
      }
    })
  );
}
