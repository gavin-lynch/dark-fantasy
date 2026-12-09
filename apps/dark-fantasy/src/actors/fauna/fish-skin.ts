// The fishes' skins, painted in code: back, flank, belly, a stripe or spots,
// an eye near the nose. One sprite per kind, registered for the bake.
import type { Painter } from "@df/render/texture/pen.ts";
import { snapPainter } from "@df/render/texture/pen.ts";
import { ps1Texture } from "@df/render/material/psx.ts";
import { defineSprite, spriteTex } from "@df/render/texture/textures.ts";

function paintMinnowSkin(paint: Painter) {
  paint(0, 0, 32, 5, "#2a6a7a");
  paint(0, 5, 32, 5, "#c8dce8");
  paint(0, 10, 32, 6, "#f4f6f8");
  paint(0, 6, 28, 2, "#ff8a3a");
  for (let x = 2; x < 28; x += 3) {
    paint(x, 1, 1, 3, "#3e8a98");
  }
}

function paintCarpSkin(paint: Painter) {
  paint(0, 0, 32, 16, "#ffa82a");
  paint(0, 0, 32, 4, "#e0701a");
  paint(0, 12, 32, 4, "#ffe0a0");
  for (const [x, y] of [
    [6, 3],
    [12, 6],
    [18, 2],
    [22, 8],
    [9, 9],
  ]) {
    paint(x, y, 3, 2, "#b83a1a");
  }
  for (let x = 1; x < 30; x += 2) {
    paint(x, 7, 1, 1, "#ffd070");
  }
}

function paintSharkSkin(paint: Painter) {
  paint(0, 0, 32, 8, "#4a5a72");
  paint(0, 8, 32, 2, "#6a7a92");
  paint(0, 10, 32, 6, "#e8eef4");
  for (const x of [20, 22, 24]) {
    paint(x, 7, 1, 4, "#2a3444");
  }
  for (let i = 0; i < 10; i += 1) {
    paint((i * 7) % 30, (i * 3) % 7, 2, 1, "#3a4860");
  }
}

const SKIN_PAINTERS = {
  minnow: paintMinnowSkin,
  carp: paintCarpSkin,
  shark: paintSharkSkin,
};

export type SkinKind = keyof typeof SKIN_PAINTERS;

// a fish's skin: back, flank, belly, a stripe or spots, an eye near the nose (u: tail 0 .. nose 1, v: belly 0 .. back 1)
function skinDraw(kind: SkinKind): (g: CanvasRenderingContext2D) => void {
  return (ctx) => {
    const paint = snapPainter(ctx);
    SKIN_PAINTERS[kind](paint);
    paint(27, kind === "shark" ? 7 : 8, 2, 2, "#0a0a10");
    paint(27, kind === "shark" ? 7 : 8, 1, 1, "#ffffff");
    ps1Texture(ctx, 32, 16, { colors: 12, mottle: 0.04, seed: 3, dither: 6 });
  };
}

// one per kind, registered for the bake (tools/bake-textures.ts): boot
// hands out the baked PNGs and every fish of a kind shares its skin
for (const kind of Object.keys(SKIN_PAINTERS) as SkinKind[]) {
  defineSprite(`fish-${kind}`, 32, 16, skinDraw(kind), false);
}

export function skin(kind: string) {
  return spriteTex(`fish-${kind}`);
}
