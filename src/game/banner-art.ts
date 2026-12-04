// Hollowmere's gonfalon: crimson and gold, a silver bell under a crescent moon,
// a swallowtail hem with gold tassels — the picture the engine's cloth (see
// engine/cloth.ts) flutters. 64 x 128, colour 0 (see-through) cuts the
// swallowtail.
import { ps1Texture, rng } from "@df/engine/ps1.ts";
import { defineSprite, spriteTex } from "@df/engine/textures.ts";

type Painter = (x: number, y: number, w: number, h: number, c: string) => void;

function paintBannerCloth(P: Painter, r: () => number) {
  P(0, 0, 64, 128, "#a8202e");
  for (let x = 0; x < 64; x += 6) {
    P(x, 0, 2, 128, "#94182a"); // the weave's folds
  }
  for (let i = 0; i < 60; i += 1) {
    P(r() * 64, r() * 128, 1, 3 + r() * 6, "#b82a38");
  }
  P(0, 0, 64, 9, "#6a1220");
  P(0, 9, 64, 1, "#e0b040"); // the sleeve the crossbar runs through
  for (const x of [0, 60]) {
    P(x, 10, 4, 118, "#e0b040");
    P(x + (x ? 0 : 3), 10, 1, 118, "#8a6018");
  } // gold border down the sides
  P(4, 13, 56, 1, "#8a6018");
}

function paintBannerMoon(P: Painter) {
  for (let y = -9; y <= 9; y += 1) {
    for (let x = -9; x <= 9; x += 1) {
      const a = x * x + y * y <= 81,
        b = (x - 4) ** 2 + (y + 2) ** 2 <= 64;
      if (a && !b) {
        P(26 + x, 30 + y, 1, 1, y < -3 ? "#ffffff" : "#e8ecf8");
      }
    }
  }
}

function bellHalfWidth(y: number) {
  return Math.round(
    y < 6 ? 5 + y * 0.9 : 10 + (y - 6) * 0.55 + (y > 24 ? (y - 24) * 1.2 : 0)
  );
}

function bellColour(x: number, y: number, w: number) {
  if (y > 26) {
    return "#e0b040";
  }
  if (y < 3) {
    return "#ffffff";
  }
  if (x < -w * 0.4) {
    return "#f4f6ff";
  }
  if (x > w * 0.45) {
    return "#9aa0b8";
  }
  return "#d4d8e8";
}

function paintBannerBell(P: Painter) {
  // the bell: silver, a gold rim, a dark mouth, the clapper, a crack
  for (let y = 0; y < 30; y += 1) {
    const w = bellHalfWidth(y);
    for (let x = -w; x < w; x += 1) {
      P(32 + x, 46 + y, 1, 1, bellColour(x, y, w));
    }
  }
  P(27, 44, 10, 3, "#c8a040");
  P(30, 41, 4, 3, "#c8a040");
  P(24, 76, 16, 2, "#3a1018");
  P(30, 76, 4, 6, "#9aa0b8");
  P(29, 80, 6, 3, "#d4d8e8");
  for (let i = 0; i < 9; i += 1) {
    P(35 - i * 0.5, 52 + i * 2, 1, 2, "#5a5a70");
  }
}

function paintBannerTrim(g: CanvasRenderingContext2D, P: Painter) {
  // a gold band and stars under the bell
  P(6, 90, 52, 2, "#e0b040");
  for (const x of [14, 32, 50]) {
    P(x - 1, 96, 3, 3, "#e0b040");
    P(x, 95, 1, 5, "#ffe090");
    P(x - 2, 97, 5, 1, "#ffe090");
  }
  // the swallowtail: a V cut up from the hem, gold edging along it, tassels at the two tails
  for (let y = 104; y < 128; y += 1) {
    const half = ((y - 104) / 24) * 18;
    g.clearRect(32 - half, y, half * 2, 1);
    P(32 - half - 2, y, 2, 1, "#e0b040");
    P(32 + half, y, 2, 1, "#e0b040");
  }
  for (const x of [3, 58]) {
    P(x, 120, 3, 8, "#e0b040");
    P(x + 1, 120, 1, 8, "#ffe090");
  }
}

// the banner's picture: 64 x 128, colour 0 (see-through) cuts the swallowtail
function drawBanner(g: CanvasRenderingContext2D) {
  const r = rng(1212),
    P: Painter = (x, y, w, h, c) => {
      g.fillStyle = c;
      g.fillRect(
        Math.round(x),
        Math.round(y),
        Math.max(1, Math.round(w)),
        Math.max(1, Math.round(h))
      );
    };
  paintBannerCloth(P, r);
  paintBannerMoon(P);
  paintBannerBell(P);
  paintBannerTrim(g, P);
  ps1Texture(g, 64, 128, { colors: 16, mottle: 0.04, seed: 9, dither: 8 });
}
// registered for the bake (tools/bake-textures.ts); every banner shares the
// file's pixels once boot has loaded it, or one paint before then
defineSprite("banner", 64, 128, drawBanner, false);
export function bannerTexture() {
  return spriteTex("banner");
}
