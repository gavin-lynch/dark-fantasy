// The atlas's tile painters for masonry: field stone, castle block and its cap, plaster in and out,
// brick, clay, panelling and graves.
import { shadeRgb } from "@df/render/texture/paint.ts";
import { pick } from "@df/core/math/random.ts";
import type { Rng } from "@df/core/math/random.ts";
import type { Ctx } from "./kit.ts";
import { castleStreak, paintCastleBlock } from "./kit.ts";
import { wrapPainter } from "@df/render/texture/pen.ts";

export const MASONRY = {
  stone(ctx: Ctx, width: number, height: number, rand: Rng) {
    // dressed stone (plinths, steps, the well, the fountain)
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#4a4850");
    for (let row = 0; row < 8; row += 1) {
      const y = row * 8,
        off = row % 2 ? 8 : 0;
      for (let x = off; x < width + off; x += 16) {
        const col = pick(rand, [
          "#aeaab4",
          "#a2a0aa",
          "#b8b4bc",
          "#9c9aa4",
          "#aaa6ae",
        ]);
        pen.rect(x + 1, y + 1, 14, 6, col);
        pen.rect(x + 1, y + 1, 14, 1, shadeRgb(col, 1.16));
        pen.rect(x + 1, y + 6, 14, 1, shadeRgb(col, 0.76));
        pen.rect(x + 14, y + 1, 1, 6, shadeRgb(col, 0.84));
        if (rand() < 0.4) {
          pen.px(x + 3 + rand() * 10, y + 3 + rand() * 2, shadeRgb(col, 0.78));
        }
        if (rand() < 0.15) {
          pen.rect(x + 2, y + 5, 4, 1, "#5a9a5a");
        }
      }
    }
  },

  castle(ctx: Ctx, width: number, height: number, rand: Rng) {
    // the keep's great blocks: violet-grey, rain-streaked, mossy joints
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#363a50");
    for (let row = 0; row < 4; row += 1) {
      const y = row * 16;
      let x = row % 2 ? -12 : 0;
      while (x < width) {
        const blockWidth = 20 + Math.trunc(rand() * 3) * 6,
          col = pick(rand, [
            "#7e86a8",
            "#727a9c",
            "#8a92b2",
            "#6c7494",
            "#8088a4",
          ]);
        paintCastleBlock(pen, x, y, blockWidth, col);
        castleStreak(pen, rand, x, y, blockWidth, col);
        if (rand() < 0.3) {
          pen.rect(x + 2, y + 13, 5 + rand() * 6, 2, "#5a9a5e");
        }
        x += blockWidth;
      }
    }
    for (let i = 0; i < 40; i += 1) {
      pen.px(rand() * width, rand() * height, "#c8c0e0");
    }
  },

  castleTop(ctx: Ctx, width: number, height: number, rand: Rng) {
    // wall-walk flagstones
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#363a50");
    for (let y = 0; y < height; y += 16) {
      for (let x = (y / 16) % 2 ? 8 : 0; x < width + 8; x += 16) {
        const col = pick(rand, ["#9a9cb0", "#a4a6ba", "#9094a8", "#a0a2b4"]);
        pen.rect(x + 1, y + 1, 14, 14, col);
        pen.rect(x + 1, y + 1, 14, 1, shadeRgb(col, 1.15));
        pen.rect(x + 1, y + 14, 14, 1, shadeRgb(col, 0.78));
        if (rand() < 0.3) {
          pen.rect(
            x + 3 + rand() * 8,
            y + 4 + rand() * 8,
            3,
            1,
            shadeRgb(col, 0.7)
          );
        }
      }
    }
  },

  plaster(ctx: Ctx, width: number, height: number, rand: Rng) {
    // half-timbering: damp, dirty plaster panels between black oak beams (2 m square)
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#e8dcb8");
    for (let i = 0; i < 18; i += 1) {
      pen.disc(
        rand() * width,
        rand() * height,
        3 + rand() * 7,
        pick(rand, ["#e0d2aa", "#f0e4c4", "#dccca0"])
      );
    }
    for (let x = 0; x < width; x += 1) {
      for (let y = 40; y < 60; y += 1) {
        if (rand() < (y - 40) / 40) {
          pen.px(x, y, "#cbb88e"); // damp creeping up
        }
      }
    }
    for (let k = 0; k < 3; k += 1) {
      let x = rand() * width,
        y = rand() * height;
      for (let i = 0; i < 6; i += 1) {
        pen.px(x, y, "#b8a47e");
        x += 1;
        y += rand() < 0.5 ? 1 : 0;
      }
    }
    const beam = (
      x: number,
      y: number,
      beamWidth: number,
      beamHeight: number
    ) => {
      pen.rect(x, y, beamWidth, beamHeight, "#5a3226");
      for (let i = 0; i < Math.max(beamWidth, beamHeight); i += 5) {
        pen.px(
          beamWidth > beamHeight ? x + i : x + 1 + (i % 3 === 0 ? 1 : 0),
          beamWidth > beamHeight ? y + 1 + (i % 2) : y + i,
          "#7a4a36"
        );
      }
    };
    beam(-2, -2, width + 4, 5);
    beam(-2, 30, width + 4, 4);
    beam(-3, 0, 6, height);
    beam(29, 0, 5, 32);
    beam(29, 32, 5, 32);
    for (let i = 0; i < 26; i += 1) {
      const x = 4 + i,
        y = 30 - i * 1.05;
      pen.rect(x, y - 2, 2, 4, "#5a3226");
    } // a brace
    for (let i = 0; i < 26; i += 1) {
      const x = 36 + i,
        y = 34 + i;
      pen.rect(x, y - 2, 2, 4, "#5a3226");
    }
    for (const [x, y] of [
      [0, 2],
      [31, 2],
      [0, 32],
      [31, 32],
    ]) {
      pen.px(x, y, "#7a6a5a");
    }
  },
  clay(ctx: Ctx, width: number, height: number, rand: Rng) {
    // an earthenware pot with a black band
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#c06a3e");
    for (let i = 0; i < 14; i += 1) {
      pen.disc(
        rand() * width,
        rand() * height,
        3 + rand() * 6,
        pick(rand, ["#b46036", "#cc7646", "#ba663a"])
      );
    }
    for (const y of [6, 7, 42, 43]) {
      pen.rect(0, y, width, 1, "#3a1e12");
    }
    pen.rect(0, 14, width, 20, "#26202a");
    pen.rect(0, 14, width, 1, "#3a1e12");
    pen.rect(0, 33, width, 1, "#3a1e12");
    for (let x = 0; x < width; x += 1) {
      const y = 18 + Math.abs((x % 12) - 6) * 1.6;
      pen.rect(x, y, 1, 2, "#a08a6a");
    }
  },
  brick(ctx: Ctx, width: number, height: number, rand: Rng) {
    // oven and hearth bricks, sooty toward the top
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#4a3e38");
    for (let row = 0; row < 8; row += 1) {
      const y = row * 8,
        off = row % 2 ? 8 : 0;
      for (let x = off - 16; x < width; x += 16) {
        const col = pick(rand, [
            "#8a3a26",
            "#7a3220",
            "#96442c",
            "#72301e",
            "#8a4030",
          ]),
          shade = 0.5 + 0.5 * (row / 7);
        pen.rect(x + 1, y + 1, 14, 6, shadeRgb(col, shade));
        pen.rect(x + 1, y + 1, 14, 1, shadeRgb(col, shade * 1.18));
        pen.rect(x + 1, y + 6, 14, 1, shadeRgb(col, shade * 0.78));
      }
    }
  },
  plasterIn(ctx: Ctx, width: number, height: number, rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#c8b898");
    for (let i = 0; i < 18; i += 1) {
      pen.disc(
        rand() * width,
        rand() * height,
        3 + rand() * 7,
        pick(rand, ["#c0b090", "#d0c0a0", "#b8a888"])
      );
    }
    for (let i = 0; i < 30; i += 1) {
      pen.px(
        rand() * width,
        rand() * height,
        pick(rand, ["#a89878", "#dccca8"])
      );
    }
  },
  wainscot(ctx: Ctx, width: number, height: number, _rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#5a3e28");
    for (let x = 0; x < width; x += 16) {
      pen.rect(x + 2, 10, 12, 50, "#4e3420");
      pen.rect(x + 2, 10, 12, 1, "#7a5636");
      pen.rect(x + 2, 10, 1, 50, "#7a5636");
      pen.rect(x + 13, 10, 1, 50, "#342214");
      pen.rect(x + 2, 59, 12, 1, "#342214");
    }
    pen.rect(0, 0, width, 7, "#44301c");
    pen.rect(0, 0, width, 2, "#7a5838");
    pen.rect(0, 6, width, 1, "#2a1c10");
  },
  grave(ctx: Ctx, width: number, height: number, rand: Rng) {
    // a headstone face: worn, engraved, lichen at the foot
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#aaa6b8");
    for (let i = 0; i < 14; i += 1) {
      pen.disc(
        rand() * width,
        rand() * height,
        3 + rand() * 6,
        pick(rand, ["#a09cb0", "#b4b0c2", "#a6a2b4"])
      );
    }
    pen.rect(28, 8, 8, 30, "#5a5468");
    pen.rect(20, 16, 24, 7, "#5a5468");
    pen.rect(29, 8, 1, 30, "#d8d4e4");
    for (let y = 44; y < 58; y += 4) {
      pen.rect(14 + rand() * 4, y, 30 + rand() * 6, 2, "#6a6478");
    }
    for (let y = 50; y < 64; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (rand() < (y - 50) / 18) {
          pen.px(x, y, pick(rand, ["#5a9a5a", "#7ab86a"]));
        }
      }
    }
    for (let k = 0; k < 2; k += 1) {
      let x = rand() * width,
        y = rand() * 20;
      for (let i = 0; i < 12; i += 1) {
        pen.px(x, y, "#2e2c34");
        x += (rand() - 0.5) * 2;
        y += 1;
      }
    }
  },
};
