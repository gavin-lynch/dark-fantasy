// Hollowmere's gonfalon: crimson and gold, a silver bell under a crescent moon,
// a swallowtail hem with gold tassels — the picture the runtime's banner (see
// @df/runtime/props/banner.ts) flutters. 64 x 128, colour 0 (see-through) cuts the
// swallowtail.
import { rng } from "@df/render/material/psx.ts";
import { ps1Texture } from "@df/render/material/psx.ts";
import { defineSprite, spriteTex } from "@df/render/texture/textures.ts";

type Painter = (
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) => void;

function paintBannerCloth(paint: Painter, rand: () => number) {
  paint(0, 0, 64, 128, "#a8202e");
  for (let x = 0; x < 64; x += 6) {
    paint(x, 0, 2, 128, "#94182a"); // the weave's folds
  }
  for (let i = 0; i < 60; i += 1) {
    paint(rand() * 64, rand() * 128, 1, 3 + rand() * 6, "#b82a38");
  }
  paint(0, 0, 64, 9, "#6a1220");
  paint(0, 9, 64, 1, "#e0b040"); // the sleeve the crossbar runs through
  for (const x of [0, 60]) {
    paint(x, 10, 4, 118, "#e0b040");
    paint(x + (x ? 0 : 3), 10, 1, 118, "#8a6018");
  } // gold border down the sides
  paint(4, 13, 56, 1, "#8a6018");
}

function paintBannerMoon(paint: Painter) {
  for (let y = -9; y <= 9; y += 1) {
    for (let x = -9; x <= 9; x += 1) {
      const inDisc = x * x + y * y <= 81,
        inCutout = (x - 4) ** 2 + (y + 2) ** 2 <= 64;
      if (inDisc && !inCutout) {
        paint(26 + x, 30 + y, 1, 1, y < -3 ? "#ffffff" : "#e8ecf8");
      }
    }
  }
}

function bellHalfWidth(y: number) {
  return Math.round(
    y < 6 ? 5 + y * 0.9 : 10 + (y - 6) * 0.55 + (y > 24 ? (y - 24) * 1.2 : 0)
  );
}

function bellColour(x: number, y: number, halfWidth: number) {
  if (y > 26) {
    return "#e0b040";
  }
  if (y < 3) {
    return "#ffffff";
  }
  if (x < -halfWidth * 0.4) {
    return "#f4f6ff";
  }
  if (x > halfWidth * 0.45) {
    return "#9aa0b8";
  }
  return "#d4d8e8";
}

function paintBannerBell(paint: Painter) {
  // the bell: silver, a gold rim, a dark mouth, the clapper, a crack
  for (let y = 0; y < 30; y += 1) {
    const halfWidth = bellHalfWidth(y);
    for (let x = -halfWidth; x < halfWidth; x += 1) {
      paint(32 + x, 46 + y, 1, 1, bellColour(x, y, halfWidth));
    }
  }
  paint(27, 44, 10, 3, "#c8a040");
  paint(30, 41, 4, 3, "#c8a040");
  paint(24, 76, 16, 2, "#3a1018");
  paint(30, 76, 4, 6, "#9aa0b8");
  paint(29, 80, 6, 3, "#d4d8e8");
  for (let i = 0; i < 9; i += 1) {
    paint(35 - i * 0.5, 52 + i * 2, 1, 2, "#5a5a70");
  }
}

function paintBannerTrim(ctx: CanvasRenderingContext2D, paint: Painter) {
  // a gold band and stars under the bell
  paint(6, 90, 52, 2, "#e0b040");
  for (const x of [14, 32, 50]) {
    paint(x - 1, 96, 3, 3, "#e0b040");
    paint(x, 95, 1, 5, "#ffe090");
    paint(x - 2, 97, 5, 1, "#ffe090");
  }
  // the swallowtail: a V cut up from the hem, gold edging along it, tassels at the two tails
  for (let y = 104; y < 128; y += 1) {
    const half = ((y - 104) / 24) * 18;
    ctx.clearRect(32 - half, y, half * 2, 1);
    paint(32 - half - 2, y, 2, 1, "#e0b040");
    paint(32 + half, y, 2, 1, "#e0b040");
  }
  for (const x of [3, 58]) {
    paint(x, 120, 3, 8, "#e0b040");
    paint(x + 1, 120, 1, 8, "#ffe090");
  }
}

// the banner's picture: 64 x 128, colour 0 (see-through) cuts the swallowtail
function drawBanner(ctx: CanvasRenderingContext2D) {
  const rand = rng(1212),
    paint: Painter = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(x),
        Math.round(y),
        Math.max(1, Math.round(w)),
        Math.max(1, Math.round(h))
      );
    };
  paintBannerCloth(paint, rand);
  paintBannerMoon(paint);
  paintBannerBell(paint);
  paintBannerTrim(ctx, paint);
  ps1Texture(ctx, 64, 128, { colors: 16, mottle: 0.04, seed: 9, dither: 8 });
}
// registered for the bake (tools/bake-textures.ts); every banner shares the
// file's pixels once boot has loaded it, or one paint before then
defineSprite("banner", 64, 128, drawBanner, false);
export function bannerTexture() {
  return spriteTex("banner");
}
