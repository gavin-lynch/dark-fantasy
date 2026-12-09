// The atlas's tile painters for roofs and timber: slate in four colours, planks, crates, barrels,
// wood, hulls and fences.
import { shadeRgb } from "@df/render/texture/paint.ts";
import { pick } from "@df/core/math/random.ts";
import type { Rng } from "@df/core/math/random.ts";
import type { Ctx } from "./kit.ts";
import { slate } from "./kit.ts";
import { wrapPainter } from "@df/render/texture/pen.ts";

export const TIMBER = {
  roof(ctx: Ctx, width: number, height: number, rand: Rng) {
    slate(ctx, width, height, rand, [
      "#3e7aa0",
      "#346c92",
      "#4686ae",
      "#2e6488",
      "#4a8cb0",
    ]);
  }, // blue slate

  roofRed(ctx: Ctx, width: number, height: number, rand: Rng) {
    slate(ctx, width, height, rand, [
      "#b0343c",
      "#9e2c36",
      "#c04048",
      "#a8303a",
      "#ba3c40",
    ]);
  }, // crimson clay tiles
  roofPlum(ctx: Ctx, width: number, height: number, rand: Rng) {
    slate(ctx, width, height, rand, [
      "#7a4aa0",
      "#6c4090",
      "#8656ae",
      "#64388a",
      "#8a5cb0",
    ]);
  }, // plum slate
  roofTeal(ctx: Ctx, width: number, height: number, rand: Rng) {
    slate(ctx, width, height, rand, [
      "#3aa896",
      "#309686",
      "#46b8a4",
      "#2c8c7e",
      "#4ab8a0",
    ]);
  }, // verdigris copper
  planks(ctx: Ctx, width: number, height: number, rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#3a2818");
    for (let row = 0; row < 8; row += 1) {
      const y = row * 8,
        col = pick(rand, ["#5a4632", "#504030", "#624c38", "#56442f"]),
        cut = Math.trunc(rand() * width);
      pen.rect(0, y, width, 7, col);
      pen.rect(0, y, width, 1, shadeRgb(col, 1.2));
      pen.rect(0, y + 6, width, 1, shadeRgb(col, 0.76));
      for (let k = 0; k < 3; k += 1) {
        const grainY = y + 2 + Math.trunc(rand() * 3);
        const x = rand() * width;
        for (let i = 0; i < 14; i += 1) {
          pen.px(x + i, grainY + (i > 7 ? 1 : 0), shadeRgb(col, 0.82));
        }
      }
      pen.rect(cut, y, 1, 7, "#221a12");
      pen.px(cut + 2, y + 2, "#18181c");
      pen.px(cut + 2, y + 5, "#18181c");
      pen.px(cut - 3, y + 2, "#18181c");
      pen.px(cut - 3, y + 5, "#18181c");
    }
  },
  crate(ctx: Ctx, width: number, height: number, _rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#b08a5a");
    for (let y = 8; y < 56; y += 12) {
      pen.rect(6, y, 52, 1, "#6a5034");
      pen.rect(6, y + 1, 52, 1, "#caa474");
    }
    for (let i = 0; i < 46; i += 1) {
      const x = 8 + i,
        y = 54 - i;
      pen.rect(x, y - 3, 1, 7, "#9a7648");
      pen.px(x, y - 4, "#5a4028");
      pen.px(x, y + 4, "#5a4028");
      pen.px(x, y - 2, "#c49c6c");
    }
    pen.rect(0, 0, 64, 7, "#8e6a40");
    pen.rect(0, 57, 64, 7, "#8e6a40");
    pen.rect(0, 0, 7, 64, "#8e6a40");
    pen.rect(57, 0, 7, 64, "#8e6a40");
    pen.rect(0, 0, 64, 1, "#2e2216");
    pen.rect(0, 63, 64, 1, "#2e2216");
    pen.rect(0, 0, 1, 64, "#2e2216");
    pen.rect(63, 0, 1, 64, "#2e2216");
    pen.rect(7, 7, 50, 1, "#3a2c1c");
    pen.rect(7, 56, 50, 1, "#3a2c1c");
    pen.rect(7, 7, 1, 50, "#3a2c1c");
    pen.rect(56, 7, 1, 50, "#3a2c1c");
    for (const [x, y] of [
      [3, 3],
      [60, 3],
      [3, 60],
      [60, 60],
      [32, 3],
      [32, 60],
      [3, 32],
      [60, 32],
    ]) {
      pen.px(x, y, "#18181c");
      pen.px(x - 1, y - 1, "#a8a8b0");
    }
  },
  barrel(ctx: Ctx, width: number, height: number, rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    for (let x = 0; x < width; x += 8) {
      const col = pick(rand, ["#9a6a3e", "#8c6038", "#a67446", "#94663c"]);
      pen.rect(x, 0, 8, height, col);
      pen.rect(x, 0, 1, height, "#2a1c10");
      pen.rect(x + 1, 0, 1, height, shadeRgb(col, 1.18));
    }
    for (const y of [6, 29, 53]) {
      pen.rect(0, y, width, 5, "#34343c");
      pen.rect(0, y, width, 1, "#6a6a76");
      pen.rect(0, y + 4, width, 1, "#1a1a20");
      for (let x = 3; x < width; x += 8) {
        pen.px(x, y + 2, "#8a8a96");
      }
    }
  },
  hull(ctx: Ctx, width: number, height: number, rand: Rng) {
    // tarred black boat, a dark red strake
    const pen = wrapPainter(ctx, width, height);
    pen.rect(0, 48, width, 16, "#a82a30");
    pen.rect(0, 44, width, 4, "#e8dcc0");
    pen.rect(0, 10, width, 34, "#3a3a52");
    for (let y = 16; y < 44; y += 7) {
      pen.rect(0, y, width, 1, "#26263a");
    }
    for (let i = 0; i < 6; i += 1) {
      pen.rect(rand() * width, 12 + rand() * 30, 3, 1, "#3a3e4a");
    }
    pen.rect(0, 0, width, 10, "#3e2c1e");
    pen.rect(0, 0, width, 1, "#5a4430");
    pen.rect(0, 9, width, 1, "#1e140c");
  },
  fence(ctx: Ctx, width: number, _height: number, _rand: Rng) {
    // cut out: iron railings with spear tips
    for (let x = 3; x < width; x += 8) {
      ctx.fillStyle = "#3a3448";
      ctx.fillRect(x, 10, 2, 54);
      ctx.fillStyle = "#8a84a0";
      ctx.fillRect(x, 10, 1, 54);
      for (let y = 2; y < 10; y += 1) {
        const half = Math.round((y - 2) / 3);
        ctx.fillStyle = "#2e2e36";
        ctx.fillRect(x + 1 - half, y, 1 + half * 2, 1);
      }
    }
    for (const y of [16, 52]) {
      ctx.fillStyle = "#22222a";
      ctx.fillRect(0, y, width, 3);
      ctx.fillStyle = "#4e4e5a";
      ctx.fillRect(0, y, width, 1);
    }
  },
  wood(ctx: Ctx, width: number, height: number, rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#7a5236");
    for (let k = 0; k < 16; k += 1) {
      const y = rand() * height;
      const x = rand() * width;
      for (let i = 0; i < 24; i += 1) {
        pen.px(x + i, y + Math.sin(i * 0.3) * 1.2, "#5a3a26");
      }
    }
    for (let k = 0; k < 10; k += 1) {
      pen.rect(rand() * width, rand() * height, 6, 1, "#9a6e4a");
    }
  },
};
