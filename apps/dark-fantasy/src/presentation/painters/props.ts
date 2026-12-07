// The atlas's tile painters for props, signs and effects: iron, lamps, balls, books, skulls, the
// shop signs, bronze, pumpkins, urns, candles, fire, smoke, embers and the blob shadow.
import { shadeRgb } from "@df/render/texture/paint.ts";
import { pick } from "@df/core/math/random.ts";
import type { Rng } from "@df/core/math/random.ts";
import type { Ctx } from "./kit.ts";
import { smokeShade, wrapPainter } from "./kit.ts";

export const PROPS = {
  iron(ctx: Ctx, width: number, height: number, _rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#4a4a58");
    for (let x = 0; x < width; x += 8) {
      pen.rect(x + 2, 0, 1, height, "#8a8a9a");
      pen.rect(x + 5, 0, 1, height, "#2a2a34");
    }
  },
  lamp(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // lantern glass with a flame behind it
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#ffa040");
    pen.disc(32, 34, 16, "#ffc060");
    pen.disc(32, 36, 8, "#ffe8b0");
    pen.disc(32, 38, 4, "#fff8e0");
    pen.rect(0, 0, width, 4, "#1e1c1e");
    pen.rect(0, 60, width, 4, "#1e1c1e");
    pen.rect(30, 0, 4, height, "#1e1c1e");
    pen.rect(0, 0, 4, height, "#1e1c1e");
  },
  ball(ctx: Ctx, width: number, height: number) {
    for (let x = 0; x < width; x += 1) {
      ctx.fillStyle = Math.floor(x / 4) % 2 ? "#5a3e28" : "#6a4a30";
      ctx.fillRect(x, 0, 1, height);
    }
  },
  ball2(ctx: Ctx, width: number, height: number) {
    // a stitched leather ball
    for (let x = 0; x < width; x += 1) {
      let col = "#7a5636";
      if (x >= 28) {
        col = "#4a3220";
      } else if (Math.floor((x / 28) * 6) % 2) {
        col = "#6a4a2e";
      }
      ctx.fillStyle = col;
      ctx.fillRect(x, 0, 1, height);
    }
  },
  books(ctx: Ctx, width: number, height: number, rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#2a1c12");
    for (const shelfY of [0, 32]) {
      let x = 1;
      while (x < width - 2) {
        const bookWidth = 3 + Math.trunc(rand() * 4),
          bookHeight = 20 + Math.trunc(rand() * 9),
          col = pick(rand, [
            "#6a1e22",
            "#1e2e5a",
            "#1e4a2a",
            "#8a6a2a",
            "#4a2a5a",
            "#a8987a",
            "#2a2a2e",
          ]);
        pen.rect(x, shelfY + 30 - bookHeight, bookWidth, bookHeight, col);
        pen.rect(x, shelfY + 30 - bookHeight + 3, bookWidth, 1, "#b89848");
        pen.rect(
          x,
          shelfY + 30 - bookHeight,
          1,
          bookHeight,
          shadeRgb(col, 1.3)
        );
        x += bookWidth + (rand() < 0.15 ? 2 : 0);
      }
      pen.rect(0, shelfY + 30, width, 2, "#4a3424");
    }
  },
  fire(ctx: Ctx, _width: number, height: number, rand: Rng) {
    // flames (cut out, drawn added on top)
    for (let k = 0; k < 7; k += 1) {
      const cx = 6 + k * 9 + rand() * 4,
        flameHeight = 34 + rand() * 24,
        flameWidth = 5 + rand() * 3;
      for (let y = 0; y < flameHeight; y += 1) {
        const t = y / flameHeight,
          half =
            flameWidth *
            Math.sin(Math.PI * (1 - t) * 0.5 + 0.2) *
            (1 - t * 0.6),
          x0 = cx + Math.sin(t * 6 + k) * 2;
        for (let x = -half; x <= half; x += 1) {
          const edge = Math.abs(x) / Math.max(half, 0.5);
          let flame = "#a02a10";
          if (t < 0.35 && edge < 0.5) {
            flame = "#fff4b0";
          } else if (t < 0.6 && edge < 0.7) {
            flame = "#ffc040";
          } else if (t < 0.85) {
            flame = "#f06a20";
          }
          ctx.fillStyle = flame;
          ctx.fillRect(Math.round(x0 + x), height - 1 - y, 1, 1);
        }
      }
    }
  },
  skulls(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // an ossuary niche: stacked skulls
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#1a181e");
    for (let row = 0; row < 4; row += 1) {
      for (let k = 0; k < 4; k += 1) {
        const x = 8 + k * 16 + (row % 2) * 4 - 2,
          y = 10 + row * 15;
        pen.disc(x, y, 6, "#b8b098");
        pen.rect(x - 3, y + 4, 7, 4, "#a8a088");
        pen.disc(x - 2, y, 1.6, "#2a2620");
        pen.disc(x + 2, y, 1.6, "#2a2620");
        pen.px(x, y + 3, "#3a3428");
        pen.px(x - 3, y - 4, "#dcd4bc");
      }
    }
  },
  signFish(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x32
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#5a4028");
    pen.rect(0, 0, 32, 2, "#2e2014");
    pen.rect(0, 30, 32, 2, "#2e2014");
    pen.rect(0, 0, 2, 32, "#2e2014");
    pen.rect(30, 0, 2, 32, "#2e2014");
    for (let y = 4; y < 30; y += 6) {
      pen.rect(2, y, 28, 1, "#4e3620");
    }
    for (let y = -6; y <= 6; y += 1) {
      for (let x = -9; x <= 9; x += 1) {
        if ((x * x) / 81 + (y * y) / 30 <= 1) {
          pen.px(14 + x, 16 + y, y < -1 ? "#8a96a8" : "#5a6678");
        }
      }
    }
    for (let y = -6; y <= 6; y += 1) {
      for (let x = 0; x <= Math.abs(y); x += 1) {
        pen.px(24 + x, 16 + y, "#5a6678");
      }
    }
    pen.px(9, 14, "#e8e0c8");
    pen.px(9, 15, "#101018");
  },
  signBread(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x32
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#5a4028");
    pen.rect(0, 0, 32, 2, "#2e2014");
    pen.rect(0, 30, 32, 2, "#2e2014");
    pen.rect(0, 0, 2, 32, "#2e2014");
    pen.rect(30, 0, 2, 32, "#2e2014");
    for (let y = 4; y < 30; y += 6) {
      pen.rect(2, y, 28, 1, "#4e3620");
    }
    for (let y = -7; y <= 7; y += 1) {
      for (let x = -11; x <= 11; x += 1) {
        if ((x * x) / 121 + (y * y) / 49 <= 1 && y < 5) {
          pen.px(16 + x, 17 + y, y < -3 ? "#c8904a" : "#a06a30");
        }
      }
    }
    for (const x of [-5, 0, 5]) {
      for (let i = 0; i < 4; i += 1) {
        pen.px(16 + x + i, 12 + i, "#e8c890");
      }
    }
  },
  smoke(ctx: Ctx, _width: number, _height: number, _rand: Rng) {
    // four 32x32 frames of a chunky smoke puff: dense, billowing, thinning, breaking up
    const shades = ["#e8e0ec", "#b8b0c8", "#8a84a0", "#625e7a"];
    for (let frame = 0; frame < 4; frame += 1) {
      const frameX = (frame % 2) * 32,
        frameY = Math.floor(frame / 2) * 32,
        puffRadius = 6 + frame * 2.2;
      for (let y = 0; y < 32; y += 1) {
        for (let x = 0; x < 32; x += 1) {
          const tone = smokeShade(frame, x, y, puffRadius);
          if (tone !== null) {
            ctx.fillStyle = shades[Math.min(3, tone + (frame >= 2 ? 1 : 0))];
            ctx.fillRect(frameX + x, frameY + y, 1, 1);
          }
        }
      }
    }
  },
  bronze(ctx: Ctx, width: number, height: number, rand: Rng) {
    // polished bronze and gold: the bell, the throne, finials
    const pen = wrapPainter(ctx, width, height);
    for (let x = 0; x < width; x += 1) {
      const shine =
        0.7 + 0.5 * Math.max(0, Math.cos((x / width - 0.35) * 6.283));
      pen.rect(x, 0, 1, height, shadeRgb("#c89040", shine));
    }
    for (let i = 0; i < 30; i += 1) {
      pen.px(rand() * width, rand() * height, "#ffe8a0");
    }
    for (const y of [10, 11, 40, 41]) {
      pen.rect(0, y, width, 1, "#6a4818");
    }
    for (let i = 0; i < 12; i += 1) {
      pen.rect(rand() * width, rand() * height, 3, 1, "#4a9a7a");
    }
  },
  pumpkin(ctx: Ctx, width: number, height: number, rand: Rng) {
    // a pumpkin's skin: orange ribs, a green crown (wrapped round the gourd)
    const pen = wrapPainter(ctx, width, height);
    for (let x = 0; x < width; x += 1) {
      const rib = Math.cos((x / width) * Math.PI * 2 * 8),
        shade = 0.78 + 0.3 * Math.max(0, rib);
      pen.rect(x, 0, 1, height, shadeRgb("#ee7a26", shade));
      if (rib < -0.85) {
        pen.rect(x, 0, 1, height, "#a04a12");
      }
    }
    for (let y = 0; y < 10; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (rand() < 1 - y / 10) {
          pen.px(x, y, pick(rand, ["#5a7a2a", "#46622a", "#c06a20"]));
        }
      }
    }
    for (let i = 0; i < 40; i += 1) {
      pen.px(rand() * width, 12 + rand() * 50, "#ffb46a");
    }
  },
  urn(ctx: Ctx, width: number, height: number, rand: Rng) {
    // a glazed urn: deep blue, gold bands, a gold meander
    const pen = wrapPainter(ctx, width, height);
    for (let x = 0; x < width; x += 1) {
      pen.rect(
        x,
        0,
        1,
        height,
        shadeRgb(
          "#2e3e96",
          0.75 + 0.35 * Math.max(0, Math.cos((x / width - 0.3) * Math.PI * 2))
        )
      );
    }
    for (const y of [4, 5, 58, 59]) {
      pen.rect(0, y, width, 1, "#e8b048");
    }
    for (let x = 0; x < width; x += 1) {
      const meanderY = 28 + (x % 8 < 4 ? x % 4 : 3 - (x % 4)) * 2;
      pen.rect(x, meanderY, 1, 2, "#e8b048");
    }
    for (const y of [20, 21, 40, 41]) {
      pen.rect(0, y, width, 1, "#c89030");
    }
    for (let i = 0; i < 20; i += 1) {
      pen.px(rand() * width, rand() * height, "#a8c0ff");
    }
  },
  signTankard(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x32
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#5a4028");
    pen.rect(0, 0, 32, 2, "#2e2014");
    pen.rect(0, 30, 32, 2, "#2e2014");
    pen.rect(0, 0, 2, 32, "#2e2014");
    pen.rect(30, 0, 2, 32, "#2e2014");
    for (let y = 4; y < 30; y += 6) {
      pen.rect(2, y, 28, 1, "#4e3620");
    }
    pen.rect(9, 10, 11, 15, "#a8a8b4");
    pen.rect(9, 10, 2, 15, "#d8d8e0");
    pen.rect(9, 13, 11, 1, "#6a6a76");
    pen.rect(9, 21, 11, 1, "#6a6a76");
    pen.rect(20, 13, 4, 2, "#8a8a96");
    pen.rect(22, 13, 2, 8, "#8a8a96");
    pen.rect(20, 19, 4, 2, "#8a8a96");
    pen.rect(8, 7, 13, 4, "#e8e0c8");
    pen.px(10, 6, "#e8e0c8");
    pen.px(16, 6, "#e8e0c8");
  },
  signSkull(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x32: a warning board
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#4a3826");
    pen.rect(0, 0, 32, 2, "#261a10");
    pen.rect(0, 30, 32, 2, "#261a10");
    pen.disc(16, 13, 7, "#c8c0a8");
    pen.rect(12, 18, 9, 5, "#b8b098");
    pen.disc(13, 13, 2, "#1a1612");
    pen.disc(19, 13, 2, "#1a1612");
    for (let i = 0; i < 18; i += 1) {
      pen.px(7 + i, 24 + (i % 2), "#c8c0a8");
      pen.px(24 - i, 24 + (i % 2), "#c8c0a8");
    }
  },
  candle(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x32: wax and a flame (full-bright)
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#d8d0b0");
    pen.rect(0, 0, width, 10, "#ffd070");
    pen.rect(12, 0, 8, 6, "#fff4c0");
  },
  ember(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x32: the soul shards' cold glow
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#8ad8ff");
    pen.disc(16, 16, 10, "#c8f0ff");
    pen.disc(16, 16, 5, "#ffffff");
  },
  shadow(ctx: Ctx, width: number, height: number) {
    // blob shadow (used with B - F)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const dist =
          Math.hypot(x - (width - 1) / 2, y - (height - 1) / 2) / (width / 2);
        if (dist < 1) {
          const density = dist < 0.7 ? 1 : 1 - (dist - 0.7) / 0.3;
          const v = (Math.round(density * 4) / 4) * 255;
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  },
};
