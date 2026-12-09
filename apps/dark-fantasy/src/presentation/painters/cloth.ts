// The atlas's tile painters for cloth: awnings, sails, tatters, banners, rugs, sacks, quilts and
// nets.
import { shadeRgb } from "@df/render/texture/paint.ts";
import { pick } from "@df/core/math/random.ts";
import type { Rng } from "@df/core/math/random.ts";
import type { Ctx } from "./kit.ts";
import { medallionPixel } from "./kit.ts";
import { wrapPainter } from "@df/render/texture/pen.ts";

export const CLOTH = {
  awning(ctx: Ctx, width: number, _height: number, rand: Rng) {
    // cut out: faded red and black stripes, a ragged edge
    for (let x = 0; x < width; x += 1) {
      const red = Math.floor(x / 8) % 2 === 0,
        col = red ? "#c82a3a" : "#e8c060";
      for (let y = 0; y < 56; y += 1) {
        let shade = 1;
        if (y < 3) {
          shade = 1.15;
        } else if (y > 48) {
          shade = 0.82;
        }
        ctx.fillStyle = shadeRgb(col, shade);
        ctx.fillRect(x, y, 1, 1);
      }
      const depth = 2 + ((x * 7) % 5) + Math.round(Math.sin(x * 1.3) * 2);
      for (let y = 56; y < 56 + depth; y += 1) {
        ctx.fillStyle = shadeRgb(col, 0.76);
        ctx.fillRect(x, y, 1, 1);
      }
      if (x % 8 === 0) {
        ctx.fillStyle = shadeRgb(col, 0.66);
        ctx.fillRect(x, 0, 1, 56);
      }
    }
    for (let i = 0; i < 4; i += 1) {
      ctx.clearRect(
        8 + rand() * 48,
        10 + rand() * 40,
        2 + rand() * 3,
        1 + rand() * 2
      );
    }
  },
  sail(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // linen (pillows, candles)
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#cfc6b0");
    for (let x = 6; x < width; x += 10) {
      pen.rect(x, 0, 1, height, "#bcb29a");
    }
    for (let y = 0; y < height; y += 16) {
      pen.rect(0, y, width, 2, "#a89e88");
    }
  },
  tatter(ctx: Ctx, width: number, height: number, rand: Rng) {
    // cut out: torn grey sailcloth for the windmill
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#d8ccb0");
    for (let x = 6; x < width; x += 10) {
      pen.rect(x, 0, 1, height, "#c4b89c");
    }
    for (let y = 0; y < height; y += 16) {
      pen.rect(0, y, width, 3, "#3a2e24");
      pen.rect(0, y, width, 1, "#5a4a3a");
    }
    pen.rect(0, 0, 3, height, "#3a2e24");
    pen.rect(61, 0, 3, height, "#3a2e24");
    for (let k = 0; k < 7; k += 1) {
      const cx = 8 + rand() * 48,
        cy = 6 + rand() * 52,
        rx = 2 + rand() * 5,
        ry = 2 + rand() * 4;
      for (let j = -ry; j <= ry; j += 1) {
        for (let i = -rx; i <= rx; i += 1) {
          if ((i / rx) ** 2 + (j / ry) ** 2 <= 1) {
            ctx.clearRect(Math.round(cx + i), Math.round(cy + j), 1, 1);
          }
        }
      }
    }
    for (let x = 3; x < 61; x += 1) {
      const notch = (x * 13) % 7;
      ctx.clearRect(x, 64 - notch, 1, notch);
    }
  },
  rug(ctx: Ctx, width: number, height: number, rand: Rng) {
    // a worn rug: black border, blood-red field, a pale medallion
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#6a1a22");
    pen.rect(0, 0, width, 6, "#1e1a24");
    pen.rect(0, height - 6, width, 6, "#1e1a24");
    pen.rect(0, 0, 6, height, "#1e1a24");
    pen.rect(width - 6, 0, 6, height, "#1e1a24");
    for (let x = 2; x < width; x += 6) {
      pen.rect(x, 2, 2, 2, "#a88a4a");
      pen.rect(x, height - 4, 2, 2, "#a88a4a");
    }
    for (let y = 2; y < height; y += 6) {
      pen.rect(2, y, 2, 2, "#a88a4a");
      pen.rect(width - 4, y, 2, 2, "#a88a4a");
    }
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        medallionPixel(pen, x, y);
      }
    }
    for (let i = 0; i < 160; i += 1) {
      pen.px(rand() * width, rand() * height, "#521820");
    }
  },
  sack(ctx: Ctx, width: number, height: number, _rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#9a8a6c");
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if ((x + y) % 3 === 0 || (x - y + 64) % 4 === 0) {
          pen.px(x, y, (x * 7 + y) % 5 ? "#887a5e" : "#a8987a");
        }
      }
    }
    pen.rect(0, 4, width, 2, "#5e5038");
    for (let x = 1; x < width; x += 3) {
      pen.px(x, 5, "#b8a888");
    }
    for (let i = -6; i <= 6; i += 1) {
      pen.rect(31 + i * 0.5, 22 + Math.abs(i), 1, 14, "#3a2a2a");
    }
    for (let k = 0; k < 5; k += 1) {
      pen.rect(27 + k * 2, 18 + (k % 2) * 2, 2, 5, "#3a2a2a");
    }
    pen.rect(24, 40, 16, 2, "#3a2a2a");
  },
  quilt(ctx: Ctx, width: number, height: number, rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        const col = pick(rand, [
          "#7a2a2e",
          "#8a7a4a",
          "#3a4a6a",
          "#a89a80",
          "#3e5a3e",
          "#5a3a5a",
          "#8a5a32",
        ]);
        pen.rect(x * 16, y * 16, 16, 16, col);
        pen.rect(x * 16, y * 16, 16, 1, shadeRgb(col, 0.75));
        pen.rect(x * 16, y * 16, 1, 16, shadeRgb(col, 0.75));
        if ((x + y) % 2) {
          for (let i = 2; i < 14; i += 3) {
            pen.px(x * 16 + i, y * 16 + i, shadeRgb(col, 1.25));
          }
        } else {
          pen.disc(x * 16 + 8, y * 16 + 8, 3, shadeRgb(col, 0.78));
        }
      }
    }
  },
  banner(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // cut out: a crimson banner, gold border, the black tower and the pale moon; swallowtail foot
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const tail = y > 48 && Math.abs(x - 31.5) < (y - 48) * 1.9;
        if (tail) {
          continue;
        }
        const fold = Math.sin((x / width) * Math.PI * 5) * 0.12;
        let col = shadeRgb("#d02232", 0.92 + fold);
        if (x < 4 || x > 59 || y < 4) {
          col = shadeRgb("#f0c050", 0.9 + fold);
        }
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    const block = (
      x0: number,
      y0: number,
      blockWidth: number,
      blockHeight: number,
      col: string
    ) => {
      ctx.fillStyle = col;
      ctx.fillRect(x0, y0, blockWidth, blockHeight);
    };
    block(26, 22, 12, 22, "#1e1428");
    block(24, 18, 16, 5, "#1e1428");
    for (const x of [24, 29, 34, 38]) {
      block(x, 15, 2, 3, "#1e1428");
    }
    block(30, 36, 4, 8, "#d02232");
    for (let step = 0; step < 40; step += 1) {
      const angle = 0.6 + (step / 40) * 4.2,
        radius = 5;
      block(
        Math.round(32 + Math.cos(angle) * radius),
        Math.round(9 + Math.sin(angle) * radius),
        1,
        1,
        "#e8e0c8"
      );
    }
    block(31, 5, 3, 3, "#e8e0c8");
  },
  net(ctx: Ctx, _width: number, _height: number, rand: Rng) {
    // cut out: a fishing net hung to dry
    ctx.fillStyle = "#8a6a48";
    for (let k = -64; k < 64; k += 8) {
      for (let i = 0; i < 64; i += 1) {
        const sag = Math.sin((i / 64) * Math.PI) * 2;
        ctx.fillRect(i, Math.round(k + i + sag) % 64, 1, 1);
        ctx.fillRect(i, Math.round(k - i + 64 + sag) % 64, 1, 1);
      }
    }
    ctx.fillStyle = "#c8a070";
    for (let i = 0; i < 18; i += 1) {
      ctx.fillRect(Math.trunc(rand() * 64), Math.trunc(rand() * 64), 2, 2);
    }
    ctx.fillStyle = "#5a4430";
    ctx.fillRect(0, 0, 64, 2);
  },
};
