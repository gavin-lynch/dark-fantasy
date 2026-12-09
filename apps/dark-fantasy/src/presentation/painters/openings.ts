// The atlas's tile painters for openings: windows, doors and their arches, gates, the portcullis,
// lancets, slits and stained glass.
import { shadeRgb } from "@df/render/texture/paint.ts";
import type { Rng } from "@df/core/math/random.ts";
import type { Ctx } from "./kit.ts";
import { castleWinPixel, glassPixel, inLancet } from "./kit.ts";
import { wrapPainter } from "@df/render/texture/pen.ts";
import { MASONRY } from "./masonry.ts";
import { ringAngle } from "@df/core/math/ring.ts";

export const OPENINGS = {
  window(ctx: Ctx, width: number, height: number, rand: Rng) {
    // a leaded window, lit from inside (drawn full-bright)
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#2e241c");
    pen.rect(0, 0, width, 6, "#3a2e24");
    pen.rect(0, 58, width, 6, "#5a5862");
    pen.rect(0, 58, width, 1, "#8a8892"); // header, stone sill
    for (let y = 7; y < 57; y += 1) {
      for (let x = 7; x < 57; x += 1) {
        const dist = Math.hypot(x - 32, y - 34) / 30,
          glow = 1.15 - dist * 0.55;
        const lead = (x + y) % 9 === 0 || (x - y + 64) % 9 === 0;
        pen.px(
          x,
          y,
          lead ? "#4a2a14" : shadeRgb(dist < 0.35 ? "#ffd890" : "#ffb04a", glow)
        );
      }
    }
    pen.rect(30, 7, 4, 50, "#2e241c");
    pen.rect(7, 30, 50, 4, "#2e241c");
    pen.rect(31, 7, 1, 50, "#4a3a2c");
    for (let i = 0; i < 6; i += 1) {
      pen.px(10 + rand() * 44, 10 + rand() * 44, "#fff0c8");
    }
  },
  windowIn(ctx: Ctx, width: number, height: number, rand: Rng) {
    // the same window from inside: night outside
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#4a3424");
    pen.rect(0, 58, width, 6, "#7a5a3a");
    pen.rect(0, 58, width, 1, "#a07848");
    for (let y = 7; y < 57; y += 1) {
      for (let x = 7; x < 57; x += 1) {
        const lead = (x + y) % 9 === 0 || (x - y + 64) % 9 === 0;
        let glass = "#1a2240";
        if (lead) {
          glass = "#0e0e16";
        } else if (y < 30) {
          glass = "#24305a";
        }
        pen.px(x, y, glass);
      }
    }
    pen.disc(44, 18, 3, "#c8d0e8");
    for (let i = 0; i < 8; i += 1) {
      pen.px(10 + rand() * 44, 8 + rand() * 20, "#8a9ac8");
    }
    pen.rect(30, 7, 4, 50, "#4a3424");
    pen.rect(7, 30, 50, 4, "#4a3424");
  },
  door(ctx: Ctx, width: number, height: number, rand: Rng) {
    // 32x64 (a 1.25 x 2.5 m cell): black oak, iron straps, a ring
    MASONRY.plaster(ctx, width, height, rand);
    const pen = wrapPainter(ctx, width, height);
    const inDoor = (x: number, y: number, pad: number) => {
      const cx = 16,
        cy = 18,
        radius = 12 + pad;
      if (x < 4 - pad || x > 27 + pad) {
        return false;
      }
      if (y >= cy) {
        return y < 64;
      }
      return (x - cx + 0.5) ** 2 + (y - cy) ** 2 <= radius * radius;
    };
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (inDoor(x, y, 0)) {
          const plank = Math.floor((x - 4) / 4);
          pen.px(
            x,
            y,
            ["#4a3222", "#402c1e", "#523826", "#46301f", "#4e3424", "#3e2a1c"][
              plank % 6
            ]
          );
          if ((x - 4) % 4 === 3) {
            pen.px(x, y, "#22160e");
          }
        } else if (inDoor(x, y, 2)) {
          pen.px(x, y, "#2e241c");
        }
      }
    }
    for (const y of [22, 48]) {
      pen.rect(4, y, 24, 3, "#26262c");
      pen.rect(4, y, 24, 1, "#55555e");
      for (let x = 6; x < 28; x += 5) {
        pen.px(x, y + 1, "#8a8a96");
      }
    }
    pen.disc(22, 36, 2.5, "#2a2a30");
    pen.disc(22, 36, 1.2, "#4a3222");
    pen.px(21, 34, "#9a9aa6");
    pen.rect(2, 62, 28, 2, "#5a5862");
  },
  doorArch(ctx: Ctx, width: number, height: number, rand: Rng) {
    // the same door with nothing round its arch, so a stone wall shows through
    OPENINGS.door(ctx, width, height, rand);
    const cx = 16,
      cy = 18,
      radius = 14;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const inside =
          x >= 2 &&
          x <= 29 &&
          (y >= cy || (x - cx + 0.5) ** 2 + (y - cy) ** 2 <= radius * radius);
        if (!inside) {
          ctx.clearRect(x, y, 1, 1);
        }
      }
    }
  },
  gate(ctx: Ctx, width: number, height: number, rand: Rng) {
    // the castle's great doors: studded oak under a pointed arch
    const pen = wrapPainter(ctx, width, height);
    MASONRY.castle(ctx, width, height, rand);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (inLancet(x, y, 32, 2, 26, 64)) {
          const plank = Math.floor((x - 6) / 5);
          pen.px(x, y, ["#3a281c", "#34241a", "#40301f", "#2e2016"][plank % 4]);
          if ((x - 6) % 5 === 4 || x === 32) {
            pen.px(x, y, "#1a120c");
          }
        } else if (inLancet(x, y, 32, 0, 29, 64)) {
          pen.px(x, y, "#3a3842");
        }
      }
    }
    for (const y of [20, 36, 52]) {
      pen.rect(7, y, 50, 3, "#24242a");
      for (let x = 9; x < 56; x += 4) {
        pen.px(x, y + 1, "#8a8a96");
      }
    }
    for (const x of [27, 37]) {
      pen.disc(x, 40, 2.5, "#26262c");
      pen.px(x - 1, 39, "#9a9aa6");
    }
  },
  portcullis(ctx: Ctx, width: number, _height: number, _rand: Rng) {
    // cut out: an iron grid with spikes at the foot
    for (let x = 2; x < width; x += 10) {
      ctx.fillStyle = "#2e2e34";
      ctx.fillRect(x, 0, 4, 58);
      ctx.fillStyle = "#5a5a66";
      ctx.fillRect(x, 0, 1, 58);
      for (let y = 58; y < 64; y += 1) {
        const taper = Math.round((y - 58) / 2);
        ctx.fillStyle = "#2e2e34";
        ctx.fillRect(x + taper, y, Math.max(1, 4 - 2 * taper), 1);
      }
    }
    for (let y = 4; y < 58; y += 12) {
      ctx.fillStyle = "#26262c";
      ctx.fillRect(0, y, width, 3);
      ctx.fillStyle = "#55555f";
      ctx.fillRect(0, y, width, 1);
    }
  },
  window_(_ctx: Ctx) {
    /* no-op */
  },
  castleWin(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x64, cut out: a lancet window, fire-lit from within (drawn full-bright), in a thin stone frame
    const pen = wrapPainter(ctx, width, height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        castleWinPixel(pen, x, y);
      }
    }
  },
  slit(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x64, cut out: an arrow slit in a stone surround
    const pen = wrapPainter(ctx, width, height);
    pen.rect(11, 9, 10, 48, "#6a6a82");
    pen.rect(7, 23, 18, 9, "#6a6a82");
    pen.rect(11, 9, 10, 1, "#9a9ab4");
    pen.rect(14, 12, 4, 42, "#0e0e14");
    pen.rect(10, 26, 12, 3, "#0e0e14");
    pen.rect(13, 11, 6, 1, "#6a6872");
    pen.rect(13, 54, 6, 1, "#6a6872");
  },
  glass(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // cut out: a rose window of stained glass, glowing (drawn full-bright)
    const pen = wrapPainter(ctx, width, height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        glassPixel(pen, x, y);
      }
    }
  },
  doorLeaf(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x64, cut out: a house door leaf, arched at the top, oak planks and iron straps
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (y < 16 && (x - 15.5) ** 2 / 256 + (y - 16) ** 2 / 256 > 1) {
          continue;
        }
        const plank = Math.floor(x / 5);
        ctx.fillStyle = shadeRgb(
          ["#7a4a2e", "#6e4228", "#86543a", "#744630", "#80503a", "#6a4026"][
            plank % 6
          ],
          1 - 0.12 * (y / height)
        );
        if (x % 5 === 4) {
          ctx.fillStyle = "#3a2214";
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = "#2a2a34";
    for (const y of [20, 48]) {
      ctx.fillRect(1, y, 30, 3);
      ctx.fillStyle = "#8a8a9a";
      for (let x = 3; x < 30; x += 5) {
        ctx.fillRect(x, y + 1, 1, 1);
      }
      ctx.fillStyle = "#2a2a34";
    }
    ctx.fillStyle = "#2a2a34";
    for (let step = 0; step < 20; step += 1) {
      const angle = (step / 20) * Math.PI;
      ctx.fillRect(
        Math.round(23 + Math.cos(angle) * 2.5),
        Math.round(36 + Math.sin(angle) * 2.5),
        1,
        1
      );
    }
    ctx.fillStyle = "#c8b040";
    ctx.fillRect(22, 33, 2, 2);
  },
  gateLeaf(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x64, cut out: one leaf of the keep's great door (the left one; the right is mirrored)
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const top = 22 * Math.cos(((x / 32) * Math.PI) / 2) ** 1.3;
        if (y < top) {
          continue;
        }
        const plank = Math.floor(x / 4);
        ctx.fillStyle = shadeRgb(
          ["#5a3a24", "#4e321e", "#664228", "#523620"][plank % 4],
          1 - 0.1 * (y / height)
        );
        if (x % 4 === 3) {
          ctx.fillStyle = "#26160c";
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
    for (const y of [26, 40, 54]) {
      ctx.fillStyle = "#2a2a34";
      ctx.fillRect(0, y, 32, 3);
      ctx.fillStyle = "#9a9aaa";
      for (let x = 2; x < 32; x += 4) {
        ctx.fillRect(x, y + 1, 1, 1);
      }
    }
    ctx.fillStyle = "#d8b040";
    for (let k = 0; k < 6; k += 1) {
      ctx.fillRect(28, 30 + k * 4, 2, 2);
    }
    ctx.fillStyle = "#2a2a34";
    for (let step = 0; step < 24; step += 1) {
      const angle = ringAngle(step, 24);
      ctx.fillRect(
        Math.round(25 + Math.cos(angle) * 3),
        Math.round(44 + Math.sin(angle) * 3),
        1,
        1
      );
    }
  },
};
