import * as THREE from "three";
import { loadBakedAtlas } from "./atlas.ts";
import { canvas2d, canvasTex } from "./canvas.ts";

// The atlas story, continued (atlas.ts): the game's other one-shot painted textures —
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
  const { canvas, g: ctx } = canvas2d(
    entry.w,
    entry.h,
    `paintSprite "${name}"`
  );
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
