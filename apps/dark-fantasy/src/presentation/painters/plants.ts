// The atlas's tile painters for plants: bark, leaves, dead and live trees, bushes, reeds, fronds,
// pines, canopies, blades and hay.
import { grain } from "@df/render/texture/motifs.ts";
import { shadeRgb } from "@df/render/texture/paint.ts";
import { pick } from "@df/core/math/random.ts";
import type { Rng } from "@df/core/math/random.ts";
import type { Ctx } from "./kit.ts";
import { branch } from "./kit.ts";
import { wrapPainter } from "@df/render/texture/pen.ts";

export const PLANTS = {
  bark(ctx: Ctx, width: number, height: number, rand: Rng) {
    // grey dead bark
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#6a5e58");
    for (let x = 0; x < width; x += 1) {
      const col = pick(rand, ["#6a5e58", "#5e5450", "#766a62", "#645a54"]);
      pen.rect(x, 0, 1, height, col);
    }
    for (let k = 0; k < 10; k += 1) {
      let x = rand() * width;
      for (let y = 0; y < height; y += 1) {
        pen.px(x, y, "#3a3230");
        pen.px(x + 1, y, "#9a8c84");
        if (rand() < 0.2) {
          x += rand() < 0.5 ? -1 : 1;
        }
      }
    }
  },

  leaves(ctx: Ctx, _width: number, _height: number, rand: Rng) {
    // cut out: a dead crown, bare twisted branches
    for (let k = 0; k < 6; k += 1) {
      branch(
        ctx,
        rand,
        32 + (rand() - 0.5) * 4,
        58,
        -Math.PI / 2 + (k - 2.5) * 0.42,
        9 + rand() * 6,
        3.2,
        3,
        "#4a3e3a",
        "#8a7a70"
      );
    }
    ctx.fillStyle = "#4a3e3a";
    ctx.fillRect(29, 50, 6, 14);
  },
  deadTree(ctx: Ctx, _width: number, _height: number, rand: Rng) {
    // cut out: a whole gnarled dead tree, for the far cards
    branch(ctx, rand, 32, 64, -Math.PI / 2, 16, 6, 0, "#4a3e3a", "#8a7a70");
    for (let k = 0; k < 5; k += 1) {
      branch(
        ctx,
        rand,
        32 + (rand() - 0.5) * 3,
        38 - k * 3,
        -Math.PI / 2 + (k - 2) * 0.55,
        8 + rand() * 6,
        3,
        3,
        "#4a3e3a",
        "#8a7a70"
      );
    }
  },
  bush(ctx: Ctx, _width: number, _height: number, rand: Rng) {
    // cut out: a dark thorn bush with red berries
    for (let i = 0; i < 70; i += 1) {
      const angle = Math.PI + rand() * Math.PI,
        dist = Math.sqrt(rand()) * 26;
      const x = 32 + Math.cos(angle) * dist * 1.15,
        y = 54 + Math.sin(angle) * dist * 1.3;
      ctx.fillStyle = pick(
        rand,
        i < 35 ? ["#2a5a40", "#2e6244"] : ["#3e7a50", "#468a58", "#52965e"]
      );
      for (let j = -4; j <= 4; j += 1) {
        for (let k = -4; k <= 4; k += 1) {
          if (k * k + j * j <= 12 + rand() * 6) {
            ctx.fillRect(Math.round(x + k), Math.round(y + j), 1, 1);
          }
        }
      }
    }
    ctx.clearRect(0, 61, 64, 3);
    for (let i = 0; i < 24; i += 1) {
      const x = 10 + rand() * 44,
        y = 24 + rand() * 30;
      ctx.fillStyle = pick(rand, ["#ff3a4a", "#e02a3a", "#ff7a5a"]);
      ctx.fillRect(Math.trunc(x), Math.trunc(y), 2, 2);
    }
    for (let i = 0; i < 20; i += 1) {
      const x = 8 + rand() * 48,
        y = 20 + rand() * 34;
      ctx.fillStyle = "#18140f";
      ctx.fillRect(Math.trunc(x), Math.trunc(y), 3, 1);
    }
  },
  reeds(ctx: Ctx, _width: number, _height: number, rand: Rng) {
    // cut out: reeds and bulrushes at the water's edge
    for (let k = 0; k < 22; k += 1) {
      const x0 = 4 + rand() * 56,
        reedHeight = 30 + rand() * 30,
        lean = (rand() - 0.5) * 10,
        col = pick(rand, ["#6a8a3e", "#7a9a44", "#5a7a36", "#8aa850"]);
      for (let y = 0; y < reedHeight; y += 1) {
        const t = y / reedHeight,
          x = x0 + lean * t * t;
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(x), 63 - y, 1, 1);
      }
      if (rand() < 0.4) {
        const x = x0 + lean * 0.8;
        ctx.fillStyle = "#7a4a2a";
        ctx.fillRect(
          Math.round(x) - 1,
          63 - Math.round(reedHeight * 0.85),
          3,
          7
        );
        ctx.fillStyle = "#a8703e";
        ctx.fillRect(
          Math.round(x) - 1,
          63 - Math.round(reedHeight * 0.85),
          1,
          7
        );
      }
    }
  },
  frond(ctx: Ctx, _width: number, _height: number, _rand: Rng) {
    for (let x = 0; x < 62; x += 1) {
      const t = x / 62,
        cy = 32 + Math.sin(t * 2.2) * 3;
      ctx.fillStyle = "#3a4a2e";
      ctx.fillRect(x, Math.round(cy), 1, 2);
    }
  },
  palmTrunk(ctx: Ctx, width: number, height: number, rand: Rng) {
    PLANTS.bark(ctx, width, height, rand);
  },
  pine(ctx: Ctx, _width: number, _height: number, rand: Rng) {
    // cut out: a black-green fir
    for (let y = 2; y < 60; y += 1) {
      const t = (y - 2) / 58,
        tier = (y % 14) / 14,
        half = (2 + t * 24) * (0.65 + tier * 0.45);
      for (let x = -half; x <= half; x += 1) {
        let shade = 1;
        if (x < -half * 0.3) {
          shade = 1.18;
        } else if (x > half * 0.5) {
          shade = 0.76;
        }
        ctx.fillStyle = shadeRgb(tier > 0.8 ? "#1e5a48" : "#2a7a5e", shade);
        ctx.fillRect(Math.round(32 + x), y, 1, 1);
      }
    }
    for (let i = 0; i < 50; i += 1) {
      ctx.fillStyle = "#6ac08e";
      const y = 4 + rand() * 54,
        half = (2 + ((y - 2) / 58) * 24) * 0.7;
      ctx.fillRect(Math.round(32 - rand() * half), Math.trunc(y), 1, 1);
    }
    ctx.fillStyle = "#2a201a";
    ctx.fillRect(30, 58, 4, 6);
  },
  canopy(ctx: Ctx, width: number, height: number, rand: Rng) {
    // a forest seen from afar: fir crowns packed tight, lit tips, dark gaps
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#163e34");
    for (let i = 0; i < 40; i += 1) {
      const cx = rand() * width,
        cy = rand() * height,
        rad = 3 + rand() * 4,
        col = pick(rand, ["#1e5a48", "#226850", "#1a5040", "#2a7458"]);
      for (let j = -rad; j <= rad; j += 1) {
        for (let i2 = -rad; i2 <= rad; i2 += 1) {
          if (i2 * i2 + j * j > rad * rad) {
            continue;
          }
          let leaf = col;
          if (i2 + j < -rad * 0.6) {
            leaf = shadeRgb(col, 1.35);
          } else if (i2 + j > rad * 0.5) {
            leaf = shadeRgb(col, 0.72);
          }
          pen.px(cx + i2, cy + j, leaf);
        }
      }
      pen.px(cx - 1, cy - rad + 1, "#6ac08e");
    }
    grain(pen, width, height, rand, ["#5aa87a", "#0e2c26"], 50);
  },
  blade(ctx: Ctx, width: number, height: number, rand: Rng) {
    // steel: a bright edge, a fuller down the middle
    const pen = wrapPainter(ctx, width, height);
    for (let y = 0; y < height; y += 1) {
      const dist = Math.abs(y - 31.5) / 32;
      let steel = shadeRgb("#b8c4d8", 1.05 - dist * 0.3);
      if (dist > 0.8) {
        steel = "#f0f4ff";
      } else if (dist < 0.12) {
        steel = "#6a7488";
      }
      pen.rect(0, y, width, 1, steel);
    }
    for (let i = 0; i < 12; i += 1) {
      pen.rect(rand() * width, 10 + rand() * 44, 4, 1, "#ffffff");
    }
  },
  hay(ctx: Ctx, width: number, height: number, rand: Rng) {
    // straw bales
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#d8b04a");
    for (let i = 0; i < 260; i += 1) {
      const x = rand() * width,
        y = rand() * height,
        col = pick(rand, ["#f0cc60", "#c09038", "#e8c050", "#a87830"]);
      pen.rect(x, y, 3 + rand() * 4, 1, col);
    }
    for (const y of [14, 46]) {
      pen.rect(0, y, width, 2, "#7a5a2a");
    }
  },
};
