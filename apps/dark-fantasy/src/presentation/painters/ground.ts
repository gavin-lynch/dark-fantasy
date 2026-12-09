// The atlas's tile painters for ground and water: moss, dirt, cobbles, sand, mud, rock, snow,
// fields and the mere.
import { shadeRgb } from "@df/render/texture/paint.ts";
import { pick } from "@df/core/math/random.ts";
import type { Rng } from "@df/core/math/random.ts";
import type { Ctx } from "./kit.ts";
import { grain, paintRockLump } from "./kit.ts";
import { wrapPainter } from "@df/render/texture/pen.ts";

export const GROUND = {
  grass(ctx: Ctx, width: number, height: number, rand: Rng) {
    // moorland moss: rich teal-green tufts, a little heather
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#4e8a52");
    for (let i = 0; i < 16; i += 1) {
      pen.disc(
        rand() * width,
        rand() * height,
        3 + rand() * 6,
        pick(rand, ["#468048", "#5a9858", "#4a8650", "#62a060"])
      );
    }
    for (let i = 0; i < 300; i += 1) {
      const x = Math.trunc(rand() * width),
        y = Math.trunc(rand() * height),
        len = 2 + Math.trunc(rand() * 3),
        dark = rand() < 0.5;
      pen.rect(x, y - len, 1, len, dark ? "#346a3e" : "#78b86a");
      if (!dark) {
        pen.px(x, y - len, "#a8e08a");
      }
    }
    for (let i = 0; i < 14; i += 1) {
      pen.px(
        rand() * width,
        rand() * height,
        pick(rand, ["#b07ae0", "#d090f0"])
      );
    }
  },

  grassDark(ctx: Ctx, width: number, height: number, rand: Rng) {
    GROUND.grass(ctx, width, height, rand);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "#b8c8d8";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  },

  flowers(ctx: Ctx, width: number, height: number, rand: Rng) {
    // wild nightshade, foxglove, bone-white campion
    GROUND.grass(ctx, width, height, rand);
    const pen = wrapPainter(ctx, width, height);
    for (let i = 0; i < 26; i += 1) {
      const x = rand() * width,
        y = rand() * height,
        col = pick(rand, [
          "#c070ff",
          "#7aa8ff",
          "#ff5a7a",
          "#f4ecd8",
          "#ff9a4a",
        ]);
      pen.px(x - 1, y, col);
      pen.px(x + 1, y, col);
      pen.px(x, y - 1, col);
      pen.px(x, y, shadeRgb(col, 1.3));
      pen.px(x, y + 1, "#2e5a32");
      pen.px(x, y + 2, "#2e5a32");
    }
  },

  dirt(ctx: Ctx, width: number, height: number, rand: Rng) {
    // the road: warm trodden earth, soft patches, pebbles, grit, the odd tuft
    const pen = wrapPainter(ctx, width, height); // (kept calm: no long streaks, nothing that lines up into rows as it repeats)
    pen.fill("#8e6e4e");
    for (let i = 0; i < 22; i += 1) {
      pen.disc(
        rand() * width,
        rand() * height,
        3 + rand() * 7,
        pick(rand, ["#86684a", "#967656", "#8a6a4c", "#9c7c5a"])
      );
    }
    for (let i = 0; i < 26; i += 1) {
      const x = rand() * width,
        y = rand() * height,
        col = pick(rand, ["#a8a0a0", "#9a9294", "#b4aca4", "#8e8688"]);
      pen.rect(x, y, 2, 2, col);
      pen.px(x, y, shadeRgb(col, 1.18));
      pen.px(x + 1, y + 1, shadeRgb(col, 0.8));
    }
    for (let i = 0; i < 30; i += 1) {
      pen.px(rand() * width, rand() * height, "#6e5236");
    }
    for (let i = 0; i < 5; i += 1) {
      const x = rand() * width,
        y = rand() * height;
      pen.rect(x, y, 1, 2, "#5a8a4a");
      pen.px(x + 1, y + 1, "#78a860");
      pen.px(x - 1, y + 1, "#4e7a42");
    }
    grain(pen, width, height, rand, ["#7a5e40", "#a08466"], 80);
  },

  cobble(ctx: Ctx, width: number, height: number, rand: Rng) {
    // wet setts, lavender-grey with bright tops. Big stones and soft, mid-tone
    const pen = wrapPainter(ctx, width, height); // joints: fine dark joints break into rows of noise across the ground at
    pen.fill("#5e5660"); // a distance (the PS1 had no mipmaps; its games used calm textures instead)
    const rows = [0, 13, 26, 38, 51, 64];
    for (let k = 0; k < rows.length - 1; k += 1) {
      const y = rows[k],
        rowHeight = rows[k + 1] - rows[k];
      let x = Math.trunc(rand() * 12);
      const x0 = x;
      while (x < x0 + width) {
        let settWidth = 13 + Math.trunc(rand() * 6);
        if (x + settWidth > x0 + width - 8) {
          settWidth = x0 + width - x;
        }
        const col = pick(rand, [
          "#9a9294",
          "#a8a0a0",
          "#8e8688",
          "#a29896",
          "#968e90",
          "#aca29a",
          "#9a98a8",
        ]);
        pen.rect(x + 1, y + 1, settWidth - 1, rowHeight - 1, col);
        pen.rect(x + 2, y + 1, settWidth - 3, 1, shadeRgb(col, 1.16));
        pen.rect(x + 1, y + 2, 1, rowHeight - 3, shadeRgb(col, 1.08));
        pen.rect(
          x + 2,
          y + rowHeight - 1,
          settWidth - 2,
          1,
          shadeRgb(col, 0.84)
        );
        pen.rect(
          x + settWidth - 1,
          y + 2,
          1,
          rowHeight - 3,
          shadeRgb(col, 0.86)
        );
        for (let i = 0; i < 3; i += 1) {
          pen.px(
            x + 2 + rand() * (settWidth - 4),
            y + 2 + rand() * (rowHeight - 4),
            shadeRgb(col, rand() < 0.5 ? 0.94 : 1.06)
          );
        }
        if (rand() < 0.3) {
          pen.px(x + 3 + rand() * (settWidth - 6), y + 3, "#d8e0f4");
        }
        x += settWidth;
      }
    }
  },

  sand(ctx: Ctx, width: number, height: number, rand: Rng) {
    // the lake shore: grey-violet shingle
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#7a7470");
    for (let i = 0; i < 14; i += 1) {
      pen.disc(
        rand() * width,
        rand() * height,
        3 + rand() * 6,
        pick(rand, ["#74706a", "#86807a", "#6e6a66"])
      );
    }
    for (let i = 0; i < 70; i += 1) {
      const x = rand() * width,
        y = rand() * height,
        col = pick(rand, ["#a8a29a", "#9a948e", "#b8b0a6"]);
      pen.rect(x, y, 2, 2, col);
      pen.px(x, y, shadeRgb(col, 1.2));
      pen.px(x + 1, y + 2, "#4a4252");
    }
    grain(pen, width, height, rand, ["#5e566a", "#968ca0"], 100);
  },

  mud(ctx: Ctx, width: number, height: number, rand: Rng) {
    // the low road near the water: the same earth, darker and wetter, a few small dark puddles
    GROUND.dirt(ctx, width, height, rand);
    const pen = wrapPainter(ctx, width, height);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "#dccfc4";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    for (let k = 0; k < 3; k += 1) {
      const cx = rand() * width,
        cy = rand() * height,
        rx = 2 + rand() * 2.5,
        ry = 1.5 + rand();
      for (let j = -2; j <= 2; j += 1) {
        for (let i = -5; i <= 5; i += 1) {
          if ((i / rx) ** 2 + (j / ry) ** 2 <= 1) {
            pen.px(cx + i, cy + j, "#4e3e3a");
          }
        }
      }
      pen.px(cx - 1, cy - 1, "#8a7c88");
    }
  },

  rock(ctx: Ctx, width: number, height: number, rand: Rng) {
    // crag rock: cool lavender-grey lumps, bright tops, moss in the seams
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#55545e");
    for (let i = 0; i < 26; i += 1) {
      const cx = rand() * width,
        cy = rand() * height,
        rx = 5 + rand() * 9,
        ry = 4 + rand() * 6,
        col = pick(rand, [
          "#8c8a94",
          "#807e8a",
          "#98949c",
          "#7a7884",
          "#a29c9e",
        ]);
      paintRockLump(pen, cx, cy, rx, ry, col);
    }
    for (let k = 0; k < 6; k += 1) {
      let x = rand() * width,
        y = rand() * height;
      for (let i = 0; i < 10; i += 1) {
        pen.px(x, y, "#3a3448");
        x += (rand() - 0.5) * 2.4;
        y += 1;
      }
    }
    grain(pen, width, height, rand, ["#4e4860", "#b8b0c8"], 60);
    for (let i = 0; i < 18; i += 1) {
      pen.rect(rand() * width, rand() * height, 2, 1, "#5a9a5a");
    }
  },

  rockGrass(ctx: Ctx, width: number, height: number, rand: Rng) {
    GROUND.rock(ctx, width, height, rand);
    const pen = wrapPainter(ctx, width, height);
    for (let x = 0; x < width; x += 1) {
      const fringe = 8 + Math.round(Math.sin(x * 0.7) * 2 + rand() * 5);
      pen.rect(x, 0, 1, fringe, x % 3 ? "#4e8a52" : "#5a9858");
      pen.px(x, fringe, "#2e5a34");
      if (rand() < 0.3) {
        pen.rect(x, fringe, 1, 2 + rand() * 4, "#3e7244");
      }
    }
    for (let i = 0; i < 30; i += 1) {
      pen.px(rand() * width, rand() * 7, "#a8e08a");
    }
  },

  water(ctx: Ctx, width: number, height: number, rand: Rng) {
    // the mere: deep teal, moonlight glinting on the ripples
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#1e5a74");
    for (let i = 0; i < 10; i += 1) {
      pen.disc(
        rand() * width,
        rand() * height,
        4 + rand() * 6,
        pick(rand, ["#1c5470", "#22647e"])
      );
    }
    for (let y = 2; y < height; y += 8) {
      for (let x = 0; x < width; x += 1) {
        const waveY =
          y + Math.round(Math.sin((x / width) * Math.PI * 2 * 2 + y * 0.7) * 2);
        if ((x + y * 3) % 16 < 8) {
          pen.px(x, waveY, "#3a8aa8");
          if ((x + y) % 16 < 3) {
            pen.px(x, waveY - 1, "#8ad8f0");
          }
        }
      }
    }
    for (let i = 0; i < 12; i += 1) {
      const x = rand() * width,
        y = rand() * height;
      pen.rect(x, y, 2, 1, "#e0f8ff");
    }
  },

  seaRock(ctx: Ctx, width: number, height: number, rand: Rng) {
    GROUND.rock(ctx, width, height, rand);
    const pen = wrapPainter(ctx, width, height);
    for (let y = 44; y < 64; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (rand() < (y - 44) / 22) {
          pen.px(x, y, pick(rand, ["#2e7a66", "#3a8a70", "#26685a"]));
        }
      }
    }
  },
  snow(ctx: Ctx, width: number, height: number, rand: Rng) {
    // the far peaks: wind-packed snow, blue in the hollows, rock showing through
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#dcdcf0");
    for (let i = 0; i < 18; i += 1) {
      pen.disc(
        rand() * width,
        rand() * height,
        3 + rand() * 7,
        pick(rand, ["#e8e8f8", "#d0d4ee", "#f4f4ff", "#c4c8e8"])
      );
    }
    for (let i = 0; i < 10; i += 1) {
      const x = rand() * width,
        y = rand() * height;
      pen.rect(x, y, 6 + rand() * 10, 1, "#a8b0dc");
      pen.rect(x + 1, y - 1, 4 + rand() * 6, 1, "#ffffff");
    }
    for (let i = 0; i < 7; i += 1) {
      const x = rand() * width,
        y = rand() * height;
      pen.rect(x, y, 2 + rand() * 4, 2, "#6a6880");
      pen.px(x, y, "#8a88a0");
    }
    grain(pen, width, height, rand, ["#ffffff", "#b8c0e8"], 70);
  },
  fields(ctx: Ctx, width: number, height: number, rand: Rng) {
    // farm country from afar: four strips (wheat, green crop, plough, lavender) with hedges
    const pen = wrapPainter(ctx, width, height);
    const crops = [
      ["#d8b04a", "#b08a30"],
      ["#5a9a4a", "#3e7a3a"],
      ["#8a5e3a", "#6a4428"],
      ["#9a7ad0", "#7a5ab0"],
    ];
    for (let quad = 0; quad < 4; quad += 1) {
      const x0 = (quad % 2) * 32,
        y0 = Math.floor(quad / 2) * 32,
        [base, furrow] = crops[quad];
      pen.rect(x0, y0, 32, 32, base);
      for (let y = y0 + 2; y < y0 + 32; y += 3) {
        pen.rect(x0, y, 32, 1, furrow);
      }
      for (let i = 0; i < 20; i += 1) {
        pen.px(x0 + rand() * 32, y0 + rand() * 32, shadeRgb(base, 1.25));
      }
    }
    for (const hedge of [0, 31, 32, 63]) {
      pen.rect(hedge, 0, 1, 64, "#2e5a34");
      pen.rect(0, hedge, 64, 1, "#2e5a34");
    }
    for (let i = 0; i < 12; i += 1) {
      pen.disc(rand() * 64, pick(rand, [0, 32, 63]), 1.5, "#3e7244");
    }
  },
};
