// Every texture, painted in code on tiny canvases, then cut to 16 colours (a 4-bit CLUT) with ps1Texture.
// The level uses one 512x256 atlas of 64x64 tiles (two PS1 texture pages side by side). Each polygon picks a
// tile and repeats inside it, like the PS1's texture window, so the level is one material and one draw call.
import * as THREE from "three";
import { rng, ps1Texture, texFromCanvas } from "./ps1.ts";

const AW = 512,
  AH = 576;
// tile name -> [x, y, w, h] in atlas pixels
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
export const TILES: any = {};
const order = [
  "grass",
  "dirt",
  "cobble",
  "sand",
  "rock",
  "rockGrass",
  "flowers",
  "stone",
  "plaster",
  "window",
  "_doorSigns",
  "roof",
  "planks",
  "crate",
  "bark",
  "barrel",
  "leaves",
  "bush",
  "frond",
  "palmTrunk",
  "water",
  "awning",
  "sail",
  "hull",
  "iron",
  "lamp",
  "wood",
  "pine",
  "grassDark",
  "seaRock",
  "clay",
  "_small",
  "brick",
  "rug",
  "sack",
  "quilt",
  "books",
  "fire",
  "plasterIn",
  "wainscot",
  "windowIn",
  "castle",
  "_lancets",
  "glass",
  "banner",
  "grave",
  "deadTree",
  "reeds",
  "fence",
  "mud",
  "portcullis",
  "gate",
  "_signs2",
  "tatter",
  "castleTop",
  "skulls",
  "roofRed",
  "roofPlum",
  "roofTeal",
  "_leaves2",
  "smoke",
  "bronze",
  "hay",
  "net",
  "pumpkin",
  "urn",
  "blade",
  "snow",
  "canopy",
  "fields",
  "_doorArch",
];
order.forEach((n, i) => {
  TILES[n] = [(i % 8) * 64, Math.floor(i / 8) * 64, 64, 64];
});
const ds = TILES._doorSigns;
TILES._doorSigns = undefined;
const da = TILES._doorArch;
TILES._doorArch = undefined;
TILES.doorArch = [da[0], da[1], 32, 64]; // the door alone, see-through round its arch (for stone walls)
TILES.door = [ds[0], ds[1], 32, 64];
TILES.signFish = [ds[0] + 32, ds[1], 32, 32];
TILES.signBread = [ds[0] + 32, ds[1] + 32, 32, 32];
const sm4 = TILES._small;
TILES._small = undefined;
TILES.shadow = [sm4[0], sm4[1], 32, 32];
TILES.ball = [sm4[0] + 32, sm4[1], 32, 32];
TILES.ball2 = [sm4[0], sm4[1] + 32, 32, 32];
const ln = TILES._lancets;
TILES._lancets = undefined;
TILES.castleWin = [ln[0], ln[1], 32, 64];
TILES.slit = [ln[0] + 32, ln[1], 32, 64];
const s2 = TILES._signs2;
TILES._signs2 = undefined;
const lv = TILES._leaves2;
TILES._leaves2 = undefined;
TILES.doorLeaf = [lv[0], lv[1], 32, 64];
TILES.gateLeaf = [lv[0] + 32, lv[1], 32, 64];
TILES.signTankard = [s2[0], s2[1], 32, 32];
TILES.signSkull = [s2[0] + 32, s2[1], 32, 32];
TILES.candle = [s2[0], s2[1] + 32, 32, 32];
TILES.ember = [s2[0] + 32, s2[1] + 32, 32, 32];

// the rect of a tile in uv space (canvas textures are flipped, so v runs up from the tile's bottom row)
export function tileUV(name) {
  const t = TILES[name];
  if (!t) {
    throw new Error(`no tile ${name}`);
  }
  return [t[0] / AW, 1 - (t[1] + t[3]) / AH, t[2] / AW, t[3] / AH];
}

// ---------- painting helpers ----------
const C = (hex, k = 1) => {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return `rgb(${
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    Math.min(255, c.r * 255) | 0
  },${
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    Math.min(255, c.g * 255) | 0
  },${
    // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
    Math.min(255, c.b * 255) | 0
  })`;
};
function P(g, w, h) {
  // drawing calls that wrap round the tile edges, so every tile repeats without a seam
  const wrap = (fn) => {
    for (const ox of [-w, 0, w]) {
      for (const oy of [-h, 0, h]) {
        fn(ox, oy);
      }
    }
  };
  return {
    rect: (x, y, ww, hh, c) => {
      g.fillStyle = c;
      wrap((ox, oy) =>
        g.fillRect(Math.round(x + ox), Math.round(y + oy), ww, hh)
      );
    },
    px: (x, y, c) => {
      g.fillStyle = c;
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      wrap((ox, oy) => g.fillRect((x + ox) | 0, (y + oy) | 0, 1, 1));
    },
    disc: (x, y, r, c) => {
      g.fillStyle = c;
      wrap((ox, oy) => {
        for (let j = -Math.ceil(r); j <= Math.ceil(r); j += 1) {
          for (let i = -Math.ceil(r); i <= Math.ceil(r); i += 1) {
            if (i * i + j * j <= r * r + 0.3) {
              g.fillRect(Math.round(x + i + ox), Math.round(y + j + oy), 1, 1);
            }
          }
        }
      });
    },
    line: (x0, y0, x1, y1, c) => {
      g.fillStyle = c;
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= n; i += 1) {
        const x = x0 + ((x1 - x0) * i) / n,
          y = y0 + ((y1 - y0) * i) / n;
        wrap((ox, oy) =>
          g.fillRect(Math.round(x + ox), Math.round(y + oy), 1, 1)
        );
      }
    },
    fill: (c) => {
      g.fillStyle = c;
      g.fillRect(0, 0, w, h);
    },
  };
}
// biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
const pick = (r, a) => a[(r() * a.length) | 0];

// ---------- the tile painters (64x64 unless noted) ----------
// Hollowmere at dusk: cool, weathered stone and timber, moorland grass, slate roofs, black water; warm colour
// only where there is fire (windows, lanterns, braziers). Kept in the mid-tones so the night still reads.
const grain = (p, w, h, r, cols, n) => {
  for (let i = 0; i < n; i += 1) {
    p.px(r() * w, r() * h, pick(r, cols));
  }
};
// a dead, twisted branch (recursive) for the bare trees
function branch(g, r, x, y, a, len, wd, depth, col, hi) {
  const steps = Math.max(2, Math.round(len / 2));
  for (let i = 0; i < steps; i += 1) {
    // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
    a += (r() - 0.5) * 0.35;
    const nx = x + Math.cos(a) * 2,
      ny = y + Math.sin(a) * 2,
      w = Math.max(1, Math.round(wd * (1 - (i / steps) * 0.5)));
    g.fillStyle = col;
    g.fillRect(Math.round(nx - w / 2), Math.round(ny - w / 2), w, w);
    if (w > 1) {
      g.fillStyle = hi;
      g.fillRect(Math.round(nx - w / 2), Math.round(ny - w / 2), 1, w);
    }
    // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
    x = nx;
    // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
    y = ny;
  }
  if (depth <= 0) {
    return;
  }
  const kids = depth > 2 ? 2 : 2 + (r() < 0.5 ? 1 : 0);
  for (let k = 0; k < kids; k += 1) {
    branch(
      g,
      r,
      x,
      y,
      a + (k - (kids - 1) / 2) * (0.6 + r() * 0.4),
      len * (0.55 + r() * 0.2),
      wd * 0.62,
      depth - 1,
      col,
      hi
    );
  }
}
// a gothic lancet: inside the pointed arch?
const inLancet = (x, y, cx, top, half, bot) => {
  if (y > bot || Math.abs(x - cx) > half) {
    return false;
  }
  const sy = top + half * 1.6;
  if (y >= sy) {
    return true;
  }
  const R = half * 2;
  const dx = Math.abs(x - cx),
    ox = half - R;
  return (dx - ox) ** 2 + (y - sy) ** 2 <= R * R;
};

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function slate(g, w, h, r, cols) {
  // overlapping rows of slates or tiles, a little moss
  const p = P(g, w, h);
  p.fill(C(cols[0], 0.4));
  for (let row = 0; row < 8; row += 1) {
    const y = row * 8,
      off = row % 2 ? 5 : 0;
    for (let x = off - 10; x < w; x += 10) {
      const c = pick(r, cols);
      for (let j = 0; j < 7; j += 1) {
        for (let i = 0; i < 9; i += 1) {
          if (j > 4 && (i === 0 || i === 8)) {
            continue;
          }
          const k =
            // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            j < 1 ? 0.62 : j > 5 ? 0.8 : i < 2 ? 1.16 : i > 7 ? 0.84 : 1;
          p.px(x + i, y + j, C(c, k));
        }
      }
      if (r() < 0.1) {
        p.rect(x + 1, y + 4, 4, 2, "#6aa86a");
      }
    }
  }
}
const PAINT = {
  grass(g, w, h, r) {
    // moorland moss: rich teal-green tufts, a little heather
    const p = P(g, w, h);
    p.fill("#4e8a52");
    for (let i = 0; i < 16; i += 1) {
      p.disc(
        r() * w,
        r() * h,
        3 + r() * 6,
        pick(r, ["#468048", "#5a9858", "#4a8650", "#62a060"])
      );
    }
    for (let i = 0; i < 300; i += 1) {
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      const x = (r() * w) | 0,
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        y = (r() * h) | 0,
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        len = 2 + ((r() * 3) | 0),
        dark = r() < 0.5;
      p.rect(x, y - len, 1, len, dark ? "#346a3e" : "#78b86a");
      if (!dark) {
        p.px(x, y - len, "#a8e08a");
      }
    }
    for (let i = 0; i < 14; i += 1) {
      p.px(r() * w, r() * h, pick(r, ["#b07ae0", "#d090f0"]));
    }
  },

  grassDark(g, w, h, r) {
    PAINT.grass(g, w, h, r);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = "#b8c8d8";
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";
  },

  flowers(g, w, h, r) {
    // wild nightshade, foxglove, bone-white campion
    PAINT.grass(g, w, h, r);
    const p = P(g, w, h);
    for (let i = 0; i < 26; i += 1) {
      const x = r() * w,
        y = r() * h,
        c = pick(r, ["#c070ff", "#7aa8ff", "#ff5a7a", "#f4ecd8", "#ff9a4a"]);
      p.px(x - 1, y, c);
      p.px(x + 1, y, c);
      p.px(x, y - 1, c);
      p.px(x, y, C(c, 1.3));
      p.px(x, y + 1, "#2e5a32");
      p.px(x, y + 2, "#2e5a32");
    }
  },

  dirt(g, w, h, r) {
    // the road: warm trodden earth, soft patches, pebbles, grit, the odd tuft
    const p = P(g, w, h); // (kept calm: no long streaks, nothing that lines up into rows as it repeats)
    p.fill("#8e6e4e");
    for (let i = 0; i < 22; i += 1) {
      p.disc(
        r() * w,
        r() * h,
        3 + r() * 7,
        pick(r, ["#86684a", "#967656", "#8a6a4c", "#9c7c5a"])
      );
    }
    for (let i = 0; i < 26; i += 1) {
      const x = r() * w,
        y = r() * h,
        c = pick(r, ["#a8a0a0", "#9a9294", "#b4aca4", "#8e8688"]);
      p.rect(x, y, 2, 2, c);
      p.px(x, y, C(c, 1.18));
      p.px(x + 1, y + 1, C(c, 0.8));
    }
    for (let i = 0; i < 30; i += 1) {
      p.px(r() * w, r() * h, "#6e5236");
    }
    for (let i = 0; i < 5; i += 1) {
      const x = r() * w,
        y = r() * h;
      p.rect(x, y, 1, 2, "#5a8a4a");
      p.px(x + 1, y + 1, "#78a860");
      p.px(x - 1, y + 1, "#4e7a42");
    }
    grain(p, w, h, r, ["#7a5e40", "#a08466"], 80);
  },

  cobble(g, w, h, r) {
    // wet setts, lavender-grey with bright tops. Big stones and soft, mid-tone
    const p = P(g, w, h); // joints: fine dark joints break into rows of noise across the ground at
    p.fill("#5e5660"); // a distance (the PS1 had no mipmaps; its games used calm textures instead)
    const rows = [0, 13, 26, 38, 51, 64];
    for (let k = 0; k < rows.length - 1; k += 1) {
      const y = rows[k],
        rh = rows[k + 1] - rows[k];
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      let x = (r() * 12) | 0;
      const x0 = x;
      while (x < x0 + w) {
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        let sw = 13 + ((r() * 6) | 0);
        if (x + sw > x0 + w - 8) {
          sw = x0 + w - x;
        }
        const c = pick(r, [
          "#9a9294",
          "#a8a0a0",
          "#8e8688",
          "#a29896",
          "#968e90",
          "#aca29a",
          "#9a98a8",
        ]);
        p.rect(x + 1, y + 1, sw - 1, rh - 1, c);
        p.rect(x + 2, y + 1, sw - 3, 1, C(c, 1.16));
        p.rect(x + 1, y + 2, 1, rh - 3, C(c, 1.08));
        p.rect(x + 2, y + rh - 1, sw - 2, 1, C(c, 0.84));
        p.rect(x + sw - 1, y + 2, 1, rh - 3, C(c, 0.86));
        for (let i = 0; i < 3; i += 1) {
          p.px(
            x + 2 + r() * (sw - 4),
            y + 2 + r() * (rh - 4),
            C(c, r() < 0.5 ? 0.94 : 1.06)
          );
        }
        if (r() < 0.3) {
          p.px(x + 3 + r() * (sw - 6), y + 3, "#d8e0f4");
        }
        x += sw;
      }
    }
  },

  sand(g, w, h, r) {
    // the lake shore: grey-violet shingle
    const p = P(g, w, h);
    p.fill("#7a7470");
    for (let i = 0; i < 14; i += 1) {
      p.disc(
        r() * w,
        r() * h,
        3 + r() * 6,
        pick(r, ["#74706a", "#86807a", "#6e6a66"])
      );
    }
    for (let i = 0; i < 70; i += 1) {
      const x = r() * w,
        y = r() * h,
        c = pick(r, ["#a8a29a", "#9a948e", "#b8b0a6"]);
      p.rect(x, y, 2, 2, c);
      p.px(x, y, C(c, 1.2));
      p.px(x + 1, y + 2, "#4a4252");
    }
    grain(p, w, h, r, ["#5e566a", "#968ca0"], 100);
  },

  mud(g, w, h, r) {
    // the low road near the water: the same earth, darker and wetter, a few small dark puddles
    PAINT.dirt(g, w, h, r);
    const p = P(g, w, h);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = "#dccfc4";
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";
    for (let k = 0; k < 3; k += 1) {
      const cx = r() * w,
        cy = r() * h,
        rx = 2 + r() * 2.5,
        ry = 1.5 + r();
      for (let j = -2; j <= 2; j += 1) {
        for (let i = -5; i <= 5; i += 1) {
          if ((i / rx) ** 2 + (j / ry) ** 2 <= 1) {
            p.px(cx + i, cy + j, "#4e3e3a");
          }
        }
      }
      p.px(cx - 1, cy - 1, "#8a7c88");
    }
  },

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  rock(g, w, h, r) {
    // crag rock: cool lavender-grey lumps, bright tops, moss in the seams
    const p = P(g, w, h);
    p.fill("#55545e");
    for (let i = 0; i < 26; i += 1) {
      const cx = r() * w,
        cy = r() * h,
        rx = 5 + r() * 9,
        ry = 4 + r() * 6,
        c = pick(r, ["#8c8a94", "#807e8a", "#98949c", "#7a7884", "#a29c9e"]);
      for (let j = -Math.ceil(ry); j <= Math.ceil(ry); j += 1) {
        for (let i2 = -Math.ceil(rx); i2 <= Math.ceil(rx); i2 += 1) {
          const d = (i2 / rx) ** 2 + (j / ry) ** 2;
          if (d > 1) {
            continue;
          }
          const lit = -(i2 / rx) * 0.5 - (j / ry) * 0.8;
          p.px(
            cx + i2,
            cy + j,
            d > 0.8
              ? C(c, 0.74)
              : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                lit > 0.45
                ? C(c, 1.22)
                : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                  lit < -0.45
                  ? C(c, 0.84)
                  : c
          );
        }
      }
    }
    for (let k = 0; k < 6; k += 1) {
      let x = r() * w,
        y = r() * h;
      for (let i = 0; i < 10; i += 1) {
        p.px(x, y, "#3a3448");
        x += (r() - 0.5) * 2.4;
        y += 1;
      }
    }
    grain(p, w, h, r, ["#4e4860", "#b8b0c8"], 60);
    for (let i = 0; i < 18; i += 1) {
      p.rect(r() * w, r() * h, 2, 1, "#5a9a5a");
    }
  },

  rockGrass(g, w, h, r) {
    PAINT.rock(g, w, h, r);
    const p = P(g, w, h);
    for (let x = 0; x < w; x += 1) {
      const d = 8 + Math.round(Math.sin(x * 0.7) * 2 + r() * 5);
      p.rect(x, 0, 1, d, x % 3 ? "#4e8a52" : "#5a9858");
      p.px(x, d, "#2e5a34");
      if (r() < 0.3) {
        p.rect(x, d, 1, 2 + r() * 4, "#3e7244");
      }
    }
    for (let i = 0; i < 30; i += 1) {
      p.px(r() * w, r() * 7, "#a8e08a");
    }
  },

  stone(g, w, h, r) {
    // dressed stone (plinths, steps, the well, the fountain)
    const p = P(g, w, h);
    p.fill("#4a4850");
    for (let row = 0; row < 8; row += 1) {
      const y = row * 8,
        off = row % 2 ? 8 : 0;
      for (let x = off; x < w + off; x += 16) {
        const c = pick(r, [
          "#aeaab4",
          "#a2a0aa",
          "#b8b4bc",
          "#9c9aa4",
          "#aaa6ae",
        ]);
        p.rect(x + 1, y + 1, 14, 6, c);
        p.rect(x + 1, y + 1, 14, 1, C(c, 1.16));
        p.rect(x + 1, y + 6, 14, 1, C(c, 0.76));
        p.rect(x + 14, y + 1, 1, 6, C(c, 0.84));
        if (r() < 0.4) {
          p.px(x + 3 + r() * 10, y + 3 + r() * 2, C(c, 0.78));
        }
        if (r() < 0.15) {
          p.rect(x + 2, y + 5, 4, 1, "#5a9a5a");
        }
      }
    }
  },

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  castle(g, w, h, r) {
    // the keep's great blocks: violet-grey, rain-streaked, mossy joints
    const p = P(g, w, h);
    p.fill("#363a50");
    for (let row = 0; row < 4; row += 1) {
      const y = row * 16;
      let x = row % 2 ? -12 : 0;
      while (x < w) {
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        const bw = 20 + ((r() * 3) | 0) * 6,
          c = pick(r, ["#7e86a8", "#727a9c", "#8a92b2", "#6c7494", "#8088a4"]);
        for (let j = 1; j < 15; j += 1) {
          for (let i = 1; i < bw - 1; i += 1) {
            const k =
              j === 1
                ? 1.22
                : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                  j === 14
                  ? 0.72
                  : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                    i === 1
                    ? 1.1
                    : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                      i === bw - 2
                      ? 0.8
                      : 1;
            p.px(
              x + i,
              y + j,
              C(c, k * (0.94 + 0.06 * Math.sin((x + i) * 0.9 + j)))
            );
          }
        }
        if (r() < 0.5) {
          const sx = x + 3 + r() * (bw - 6);
          for (let j = 2; j < 14; j += 1) {
            if (r() < 0.8) {
              p.px(sx, y + j, C(c, 0.8));
            }
          }
        }
        if (r() < 0.3) {
          p.rect(x + 2, y + 13, 5 + r() * 6, 2, "#5a9a5e");
        }
        x += bw;
      }
    }
    for (let i = 0; i < 40; i += 1) {
      p.px(r() * w, r() * h, "#c8c0e0");
    }
  },

  castleTop(g, w, h, r) {
    // wall-walk flagstones
    const p = P(g, w, h);
    p.fill("#363a50");
    for (let y = 0; y < h; y += 16) {
      for (let x = (y / 16) % 2 ? 8 : 0; x < w + 8; x += 16) {
        const c = pick(r, ["#9a9cb0", "#a4a6ba", "#9094a8", "#a0a2b4"]);
        p.rect(x + 1, y + 1, 14, 14, c);
        p.rect(x + 1, y + 1, 14, 1, C(c, 1.15));
        p.rect(x + 1, y + 14, 14, 1, C(c, 0.78));
        if (r() < 0.3) {
          p.rect(x + 3 + r() * 8, y + 4 + r() * 8, 3, 1, C(c, 0.7));
        }
      }
    }
  },

  plaster(g, w, h, r) {
    // half-timbering: damp, dirty plaster panels between black oak beams (2 m square)
    const p = P(g, w, h);
    p.fill("#e8dcb8");
    for (let i = 0; i < 18; i += 1) {
      p.disc(
        r() * w,
        r() * h,
        3 + r() * 7,
        pick(r, ["#e0d2aa", "#f0e4c4", "#dccca0"])
      );
    }
    for (let x = 0; x < w; x += 1) {
      for (let y = 40; y < 60; y += 1) {
        if (r() < (y - 40) / 40) {
          p.px(x, y, "#cbb88e"); // damp creeping up
        }
      }
    }
    for (let k = 0; k < 3; k += 1) {
      let x = r() * w,
        y = r() * h;
      for (let i = 0; i < 6; i += 1) {
        p.px(x, y, "#b8a47e");
        x += 1;
        y += r() < 0.5 ? 1 : 0;
      }
    }
    const beam = (x, y, ww, hh) => {
      p.rect(x, y, ww, hh, "#5a3226");
      for (let i = 0; i < Math.max(ww, hh); i += 5) {
        p.px(
          ww > hh ? x + i : x + 1 + (i % 3 === 0 ? 1 : 0),
          ww > hh ? y + 1 + (i % 2) : y + i,
          "#7a4a36"
        );
      }
    };
    beam(-2, -2, w + 4, 5);
    beam(-2, 30, w + 4, 4);
    beam(-3, 0, 6, h);
    beam(29, 0, 5, 32);
    beam(29, 32, 5, 32);
    for (let i = 0; i < 26; i += 1) {
      const x = 4 + i,
        y = 30 - i * 1.05;
      p.rect(x, y - 2, 2, 4, "#5a3226");
    } // a brace
    for (let i = 0; i < 26; i += 1) {
      const x = 36 + i,
        y = 34 + i;
      p.rect(x, y - 2, 2, 4, "#5a3226");
    }
    for (const [x, y] of [
      [0, 2],
      [31, 2],
      [0, 32],
      [31, 32],
    ]) {
      p.px(x, y, "#7a6a5a");
    }
  },
  window(g, w, h, r) {
    // a leaded window, lit from inside (drawn full-bright)
    const p = P(g, w, h);
    p.fill("#2e241c");
    p.rect(0, 0, w, 6, "#3a2e24");
    p.rect(0, 58, w, 6, "#5a5862");
    p.rect(0, 58, w, 1, "#8a8892"); // header, stone sill
    for (let y = 7; y < 57; y += 1) {
      for (let x = 7; x < 57; x += 1) {
        const d = Math.hypot(x - 32, y - 34) / 30,
          k = 1.15 - d * 0.55;
        const lead = (x + y) % 9 === 0 || (x - y + 64) % 9 === 0;
        p.px(x, y, lead ? "#4a2a14" : C(d < 0.35 ? "#ffd890" : "#ffb04a", k));
      }
    }
    p.rect(30, 7, 4, 50, "#2e241c");
    p.rect(7, 30, 50, 4, "#2e241c");
    p.rect(31, 7, 1, 50, "#4a3a2c");
    for (let i = 0; i < 6; i += 1) {
      p.px(10 + r() * 44, 10 + r() * 44, "#fff0c8");
    }
  },
  windowIn(g, w, h, r) {
    // the same window from inside: night outside
    const p = P(g, w, h);
    p.fill("#4a3424");
    p.rect(0, 58, w, 6, "#7a5a3a");
    p.rect(0, 58, w, 1, "#a07848");
    for (let y = 7; y < 57; y += 1) {
      for (let x = 7; x < 57; x += 1) {
        const lead = (x + y) % 9 === 0 || (x - y + 64) % 9 === 0;
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        p.px(x, y, lead ? "#0e0e16" : y < 30 ? "#24305a" : "#1a2240");
      }
    }
    p.disc(44, 18, 3, "#c8d0e8");
    for (let i = 0; i < 8; i += 1) {
      p.px(10 + r() * 44, 8 + r() * 20, "#8a9ac8");
    }
    p.rect(30, 7, 4, 50, "#4a3424");
    p.rect(7, 30, 50, 4, "#4a3424");
  },
  door(g, w, h, r) {
    // 32x64 (a 1.25 x 2.5 m cell): black oak, iron straps, a ring
    PAINT.plaster(g, w, h, r);
    const p = P(g, w, h);
    const inDoor = (x, y, pad) => {
      const cx = 16,
        cy = 18,
        R = 12 + pad;
      if (x < 4 - pad || x > 27 + pad) {
        return false;
      }
      if (y >= cy) {
        return y < 64;
      }
      return (x - cx + 0.5) ** 2 + (y - cy) ** 2 <= R * R;
    };
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (inDoor(x, y, 0)) {
          const pl = Math.floor((x - 4) / 4);
          p.px(
            x,
            y,
            ["#4a3222", "#402c1e", "#523826", "#46301f", "#4e3424", "#3e2a1c"][
              pl % 6
            ]
          );
          if ((x - 4) % 4 === 3) {
            p.px(x, y, "#22160e");
          }
        } else if (inDoor(x, y, 2)) {
          p.px(x, y, "#2e241c");
        }
      }
    }
    for (const y of [22, 48]) {
      p.rect(4, y, 24, 3, "#26262c");
      p.rect(4, y, 24, 1, "#55555e");
      for (let x = 6; x < 28; x += 5) {
        p.px(x, y + 1, "#8a8a96");
      }
    }
    p.disc(22, 36, 2.5, "#2a2a30");
    p.disc(22, 36, 1.2, "#4a3222");
    p.px(21, 34, "#9a9aa6");
    p.rect(2, 62, 28, 2, "#5a5862");
  },
  doorArch(g, w, h, r) {
    // the same door with nothing round its arch, so a stone wall shows through
    PAINT.door(g, w, h, r);
    const cx = 16,
      cy = 18,
      R = 14;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const inside =
          x >= 2 &&
          x <= 29 &&
          (y >= cy || (x - cx + 0.5) ** 2 + (y - cy) ** 2 <= R * R);
        if (!inside) {
          g.clearRect(x, y, 1, 1);
        }
      }
    }
  },
  gate(g, w, h, r) {
    // the castle's great doors: studded oak under a pointed arch
    const p = P(g, w, h);
    PAINT.castle(g, w, h, r);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (inLancet(x, y, 32, 2, 26, 64)) {
          const pl = Math.floor((x - 6) / 5);
          p.px(x, y, ["#3a281c", "#34241a", "#40301f", "#2e2016"][pl % 4]);
          if ((x - 6) % 5 === 4 || x === 32) {
            p.px(x, y, "#1a120c");
          }
        } else if (inLancet(x, y, 32, 0, 29, 64)) {
          p.px(x, y, "#3a3842");
        }
      }
    }
    for (const y of [20, 36, 52]) {
      p.rect(7, y, 50, 3, "#24242a");
      for (let x = 9; x < 56; x += 4) {
        p.px(x, y + 1, "#8a8a96");
      }
    }
    for (const x of [27, 37]) {
      p.disc(x, 40, 2.5, "#26262c");
      p.px(x - 1, 39, "#9a9aa6");
    }
  },
  portcullis(g, w, _h, _r) {
    // cut out: an iron grid with spikes at the foot
    for (let x = 2; x < w; x += 10) {
      g.fillStyle = "#2e2e34";
      g.fillRect(x, 0, 4, 58);
      g.fillStyle = "#5a5a66";
      g.fillRect(x, 0, 1, 58);
      for (let y = 58; y < 64; y += 1) {
        const k = Math.round((y - 58) / 2);
        g.fillStyle = "#2e2e34";
        g.fillRect(x + k, y, Math.max(1, 4 - 2 * k), 1);
      }
    }
    for (let y = 4; y < 58; y += 12) {
      g.fillStyle = "#26262c";
      g.fillRect(0, y, w, 3);
      g.fillStyle = "#55555f";
      g.fillRect(0, y, w, 1);
    }
  },
  // biome-ignore lint/suspicious/noEmptyBlockStatements: pre-existing game code; clean up incrementally
  window_(_g) {},
  roof(g, w, h, r) {
    slate(g, w, h, r, ["#3e7aa0", "#346c92", "#4686ae", "#2e6488", "#4a8cb0"]);
  }, // blue slate

  roofRed(g, w, h, r) {
    slate(g, w, h, r, ["#b0343c", "#9e2c36", "#c04048", "#a8303a", "#ba3c40"]);
  }, // crimson clay tiles
  roofPlum(g, w, h, r) {
    slate(g, w, h, r, ["#7a4aa0", "#6c4090", "#8656ae", "#64388a", "#8a5cb0"]);
  }, // plum slate
  roofTeal(g, w, h, r) {
    slate(g, w, h, r, ["#3aa896", "#309686", "#46b8a4", "#2c8c7e", "#4ab8a0"]);
  }, // verdigris copper
  planks(g, w, h, r) {
    const p = P(g, w, h);
    p.fill("#3a2818");
    for (let row = 0; row < 8; row += 1) {
      const y = row * 8,
        c = pick(r, ["#5a4632", "#504030", "#624c38", "#56442f"]),
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        cut = (r() * w) | 0;
      p.rect(0, y, w, 7, c);
      p.rect(0, y, w, 1, C(c, 1.2));
      p.rect(0, y + 6, w, 1, C(c, 0.76));
      for (let k = 0; k < 3; k += 1) {
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        const gy = y + 2 + ((r() * 3) | 0);
        const x = r() * w;
        for (let i = 0; i < 14; i += 1) {
          p.px(x + i, gy + (i > 7 ? 1 : 0), C(c, 0.82));
        }
      }
      p.rect(cut, y, 1, 7, "#221a12");
      p.px(cut + 2, y + 2, "#18181c");
      p.px(cut + 2, y + 5, "#18181c");
      p.px(cut - 3, y + 2, "#18181c");
      p.px(cut - 3, y + 5, "#18181c");
    }
  },
  crate(g, w, h, _r) {
    const p = P(g, w, h);
    p.fill("#b08a5a");
    for (let y = 8; y < 56; y += 12) {
      p.rect(6, y, 52, 1, "#6a5034");
      p.rect(6, y + 1, 52, 1, "#caa474");
    }
    for (let i = 0; i < 46; i += 1) {
      const x = 8 + i,
        y = 54 - i;
      p.rect(x, y - 3, 1, 7, "#9a7648");
      p.px(x, y - 4, "#5a4028");
      p.px(x, y + 4, "#5a4028");
      p.px(x, y - 2, "#c49c6c");
    }
    p.rect(0, 0, 64, 7, "#8e6a40");
    p.rect(0, 57, 64, 7, "#8e6a40");
    p.rect(0, 0, 7, 64, "#8e6a40");
    p.rect(57, 0, 7, 64, "#8e6a40");
    p.rect(0, 0, 64, 1, "#2e2216");
    p.rect(0, 63, 64, 1, "#2e2216");
    p.rect(0, 0, 1, 64, "#2e2216");
    p.rect(63, 0, 1, 64, "#2e2216");
    p.rect(7, 7, 50, 1, "#3a2c1c");
    p.rect(7, 56, 50, 1, "#3a2c1c");
    p.rect(7, 7, 1, 50, "#3a2c1c");
    p.rect(56, 7, 1, 50, "#3a2c1c");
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
      p.px(x, y, "#18181c");
      p.px(x - 1, y - 1, "#a8a8b0");
    }
  },
  bark(g, w, h, r) {
    // grey dead bark
    const p = P(g, w, h);
    p.fill("#6a5e58");
    for (let x = 0; x < w; x += 1) {
      const c = pick(r, ["#6a5e58", "#5e5450", "#766a62", "#645a54"]);
      p.rect(x, 0, 1, h, c);
    }
    for (let k = 0; k < 10; k += 1) {
      let x = r() * w;
      for (let y = 0; y < h; y += 1) {
        p.px(x, y, "#3a3230");
        p.px(x + 1, y, "#9a8c84");
        if (r() < 0.2) {
          x += r() < 0.5 ? -1 : 1;
        }
      }
    }
  },

  barrel(g, w, h, r) {
    const p = P(g, w, h);
    for (let x = 0; x < w; x += 8) {
      const c = pick(r, ["#9a6a3e", "#8c6038", "#a67446", "#94663c"]);
      p.rect(x, 0, 8, h, c);
      p.rect(x, 0, 1, h, "#2a1c10");
      p.rect(x + 1, 0, 1, h, C(c, 1.18));
    }
    for (const y of [6, 29, 53]) {
      p.rect(0, y, w, 5, "#34343c");
      p.rect(0, y, w, 1, "#6a6a76");
      p.rect(0, y + 4, w, 1, "#1a1a20");
      for (let x = 3; x < w; x += 8) {
        p.px(x, y + 2, "#8a8a96");
      }
    }
  },
  leaves(g, _w, _h, r) {
    // cut out: a dead crown, bare twisted branches
    for (let k = 0; k < 6; k += 1) {
      branch(
        g,
        r,
        32 + (r() - 0.5) * 4,
        58,
        -Math.PI / 2 + (k - 2.5) * 0.42,
        9 + r() * 6,
        3.2,
        3,
        "#4a3e3a",
        "#8a7a70"
      );
    }
    g.fillStyle = "#4a3e3a";
    g.fillRect(29, 50, 6, 14);
  },
  deadTree(g, _w, _h, r) {
    // cut out: a whole gnarled dead tree, for the far cards
    branch(g, r, 32, 64, -Math.PI / 2, 16, 6, 0, "#4a3e3a", "#8a7a70");
    for (let k = 0; k < 5; k += 1) {
      branch(
        g,
        r,
        32 + (r() - 0.5) * 3,
        38 - k * 3,
        -Math.PI / 2 + (k - 2) * 0.55,
        8 + r() * 6,
        3,
        3,
        "#4a3e3a",
        "#8a7a70"
      );
    }
  },
  bush(g, _w, _h, r) {
    // cut out: a dark thorn bush with red berries
    for (let i = 0; i < 70; i += 1) {
      const a = Math.PI + r() * Math.PI,
        d = Math.sqrt(r()) * 26;
      const x = 32 + Math.cos(a) * d * 1.15,
        y = 54 + Math.sin(a) * d * 1.3;
      g.fillStyle = pick(
        r,
        i < 35 ? ["#2a5a40", "#2e6244"] : ["#3e7a50", "#468a58", "#52965e"]
      );
      for (let j = -4; j <= 4; j += 1) {
        for (let k = -4; k <= 4; k += 1) {
          if (k * k + j * j <= 12 + r() * 6) {
            g.fillRect(Math.round(x + k), Math.round(y + j), 1, 1);
          }
        }
      }
    }
    g.clearRect(0, 61, 64, 3);
    for (let i = 0; i < 24; i += 1) {
      const x = 10 + r() * 44,
        y = 24 + r() * 30;
      g.fillStyle = pick(r, ["#ff3a4a", "#e02a3a", "#ff7a5a"]);
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      g.fillRect(x | 0, y | 0, 2, 2);
    }
    for (let i = 0; i < 20; i += 1) {
      const x = 8 + r() * 48,
        y = 20 + r() * 34;
      g.fillStyle = "#18140f";
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      g.fillRect(x | 0, y | 0, 3, 1);
    }
  },
  reeds(g, _w, _h, r) {
    // cut out: reeds and bulrushes at the water's edge
    for (let k = 0; k < 22; k += 1) {
      const x0 = 4 + r() * 56,
        ht = 30 + r() * 30,
        lean = (r() - 0.5) * 10,
        c = pick(r, ["#6a8a3e", "#7a9a44", "#5a7a36", "#8aa850"]);
      for (let y = 0; y < ht; y += 1) {
        const t = y / ht,
          x = x0 + lean * t * t;
        g.fillStyle = c;
        g.fillRect(Math.round(x), 63 - y, 1, 1);
      }
      if (r() < 0.4) {
        const x = x0 + lean * 0.8;
        g.fillStyle = "#7a4a2a";
        g.fillRect(Math.round(x) - 1, 63 - Math.round(ht * 0.85), 3, 7);
        g.fillStyle = "#a8703e";
        g.fillRect(Math.round(x) - 1, 63 - Math.round(ht * 0.85), 1, 7);
      }
    }
  },
  frond(g, _w, _h, _r) {
    for (let x = 0; x < 62; x += 1) {
      const t = x / 62,
        cy = 32 + Math.sin(t * 2.2) * 3;
      g.fillStyle = "#3a4a2e";
      g.fillRect(x, Math.round(cy), 1, 2);
    }
  },
  palmTrunk(g, w, h, r) {
    PAINT.bark(g, w, h, r);
  },
  water(g, w, h, r) {
    // the mere: deep teal, moonlight glinting on the ripples
    const p = P(g, w, h);
    p.fill("#1e5a74");
    for (let i = 0; i < 10; i += 1) {
      p.disc(r() * w, r() * h, 4 + r() * 6, pick(r, ["#1c5470", "#22647e"]));
    }
    for (let y = 2; y < h; y += 8) {
      for (let x = 0; x < w; x += 1) {
        const yy =
          y + Math.round(Math.sin((x / w) * Math.PI * 2 * 2 + y * 0.7) * 2);
        if ((x + y * 3) % 16 < 8) {
          p.px(x, yy, "#3a8aa8");
          if ((x + y) % 16 < 3) {
            p.px(x, yy - 1, "#8ad8f0");
          }
        }
      }
    }
    for (let i = 0; i < 12; i += 1) {
      const x = r() * w,
        y = r() * h;
      p.rect(x, y, 2, 1, "#e0f8ff");
    }
  },

  awning(g, w, _h, r) {
    // cut out: faded red and black stripes, a ragged edge
    for (let x = 0; x < w; x += 1) {
      const red = Math.floor(x / 8) % 2 === 0,
        c = red ? "#c82a3a" : "#e8c060";
      for (let y = 0; y < 56; y += 1) {
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        g.fillStyle = C(c, y < 3 ? 1.15 : y > 48 ? 0.82 : 1);
        g.fillRect(x, y, 1, 1);
      }
      const depth = 2 + ((x * 7) % 5) + Math.round(Math.sin(x * 1.3) * 2);
      for (let y = 56; y < 56 + depth; y += 1) {
        g.fillStyle = C(c, 0.76);
        g.fillRect(x, y, 1, 1);
      }
      if (x % 8 === 0) {
        g.fillStyle = C(c, 0.66);
        g.fillRect(x, 0, 1, 56);
      }
    }
    for (let i = 0; i < 4; i += 1) {
      g.clearRect(8 + r() * 48, 10 + r() * 40, 2 + r() * 3, 1 + r() * 2);
    }
  },
  sail(g, w, h, _r) {
    // linen (pillows, candles)
    const p = P(g, w, h);
    p.fill("#cfc6b0");
    for (let x = 6; x < w; x += 10) {
      p.rect(x, 0, 1, h, "#bcb29a");
    }
    for (let y = 0; y < h; y += 16) {
      p.rect(0, y, w, 2, "#a89e88");
    }
  },
  tatter(g, w, h, r) {
    // cut out: torn grey sailcloth for the windmill
    const p = P(g, w, h);
    p.fill("#d8ccb0");
    for (let x = 6; x < w; x += 10) {
      p.rect(x, 0, 1, h, "#c4b89c");
    }
    for (let y = 0; y < h; y += 16) {
      p.rect(0, y, w, 3, "#3a2e24");
      p.rect(0, y, w, 1, "#5a4a3a");
    }
    p.rect(0, 0, 3, h, "#3a2e24");
    p.rect(61, 0, 3, h, "#3a2e24");
    for (let k = 0; k < 7; k += 1) {
      const cx = 8 + r() * 48,
        cy = 6 + r() * 52,
        rx = 2 + r() * 5,
        ry = 2 + r() * 4;
      for (let j = -ry; j <= ry; j += 1) {
        for (let i = -rx; i <= rx; i += 1) {
          if ((i / rx) ** 2 + (j / ry) ** 2 <= 1) {
            g.clearRect(Math.round(cx + i), Math.round(cy + j), 1, 1);
          }
        }
      }
    }
    for (let x = 3; x < 61; x += 1) {
      const d = (x * 13) % 7;
      g.clearRect(x, 64 - d, 1, d);
    }
  },
  hull(g, w, h, r) {
    // tarred black boat, a dark red strake
    const p = P(g, w, h);
    p.rect(0, 48, w, 16, "#a82a30");
    p.rect(0, 44, w, 4, "#e8dcc0");
    p.rect(0, 10, w, 34, "#3a3a52");
    for (let y = 16; y < 44; y += 7) {
      p.rect(0, y, w, 1, "#26263a");
    }
    for (let i = 0; i < 6; i += 1) {
      p.rect(r() * w, 12 + r() * 30, 3, 1, "#3a3e4a");
    }
    p.rect(0, 0, w, 10, "#3e2c1e");
    p.rect(0, 0, w, 1, "#5a4430");
    p.rect(0, 9, w, 1, "#1e140c");
  },
  iron(g, w, h, _r) {
    const p = P(g, w, h);
    p.fill("#4a4a58");
    for (let x = 0; x < w; x += 8) {
      p.rect(x + 2, 0, 1, h, "#8a8a9a");
      p.rect(x + 5, 0, 1, h, "#2a2a34");
    }
  },
  fence(g, w, _h, _r) {
    // cut out: iron railings with spear tips
    for (let x = 3; x < w; x += 8) {
      g.fillStyle = "#3a3448";
      g.fillRect(x, 10, 2, 54);
      g.fillStyle = "#8a84a0";
      g.fillRect(x, 10, 1, 54);
      for (let y = 2; y < 10; y += 1) {
        const half = Math.round((y - 2) / 3);
        g.fillStyle = "#2e2e36";
        g.fillRect(x + 1 - half, y, 1 + half * 2, 1);
      }
    }
    for (const y of [16, 52]) {
      g.fillStyle = "#22222a";
      g.fillRect(0, y, w, 3);
      g.fillStyle = "#4e4e5a";
      g.fillRect(0, y, w, 1);
    }
  },
  lamp(g, w, h, _r) {
    // lantern glass with a flame behind it
    const p = P(g, w, h);
    p.fill("#ffa040");
    p.disc(32, 34, 16, "#ffc060");
    p.disc(32, 36, 8, "#ffe8b0");
    p.disc(32, 38, 4, "#fff8e0");
    p.rect(0, 0, w, 4, "#1e1c1e");
    p.rect(0, 60, w, 4, "#1e1c1e");
    p.rect(30, 0, 4, h, "#1e1c1e");
    p.rect(0, 0, 4, h, "#1e1c1e");
  },
  wood(g, w, h, r) {
    const p = P(g, w, h);
    p.fill("#7a5236");
    for (let k = 0; k < 16; k += 1) {
      const y = r() * h;
      const x = r() * w;
      for (let i = 0; i < 24; i += 1) {
        p.px(x + i, y + Math.sin(i * 0.3) * 1.2, "#5a3a26");
      }
    }
    for (let k = 0; k < 10; k += 1) {
      p.rect(r() * w, r() * h, 6, 1, "#9a6e4a");
    }
  },
  pine(g, _w, _h, r) {
    // cut out: a black-green fir
    for (let y = 2; y < 60; y += 1) {
      const t = (y - 2) / 58,
        tier = (y % 14) / 14,
        half = (2 + t * 24) * (0.65 + tier * 0.45);
      for (let x = -half; x <= half; x += 1) {
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        const k = x < -half * 0.3 ? 1.18 : x > half * 0.5 ? 0.76 : 1;
        g.fillStyle = C(tier > 0.8 ? "#1e5a48" : "#2a7a5e", k);
        g.fillRect(Math.round(32 + x), y, 1, 1);
      }
    }
    for (let i = 0; i < 50; i += 1) {
      g.fillStyle = "#6ac08e";
      const y = 4 + r() * 54,
        half = (2 + ((y - 2) / 58) * 24) * 0.7;
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      g.fillRect(Math.round(32 - r() * half), y | 0, 1, 1);
    }
    g.fillStyle = "#2a201a";
    g.fillRect(30, 58, 4, 6);
  },
  seaRock(g, w, h, r) {
    PAINT.rock(g, w, h, r);
    const p = P(g, w, h);
    for (let y = 44; y < 64; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (r() < (y - 44) / 22) {
          p.px(x, y, pick(r, ["#2e7a66", "#3a8a70", "#26685a"]));
        }
      }
    }
  },
  clay(g, w, h, r) {
    // an earthenware pot with a black band
    const p = P(g, w, h);
    p.fill("#c06a3e");
    for (let i = 0; i < 14; i += 1) {
      p.disc(
        r() * w,
        r() * h,
        3 + r() * 6,
        pick(r, ["#b46036", "#cc7646", "#ba663a"])
      );
    }
    for (const y of [6, 7, 42, 43]) {
      p.rect(0, y, w, 1, "#3a1e12");
    }
    p.rect(0, 14, w, 20, "#26202a");
    p.rect(0, 14, w, 1, "#3a1e12");
    p.rect(0, 33, w, 1, "#3a1e12");
    for (let x = 0; x < w; x += 1) {
      const y = 18 + Math.abs((x % 12) - 6) * 1.6;
      p.rect(x, y, 1, 2, "#a08a6a");
    }
  },
  ball(g, w, h) {
    for (let x = 0; x < w; x += 1) {
      g.fillStyle = Math.floor(x / 4) % 2 ? "#5a3e28" : "#6a4a30";
      g.fillRect(x, 0, 1, h);
    }
  },
  ball2(g, w, h) {
    // a stitched leather ball
    for (let x = 0; x < w; x += 1) {
      g.fillStyle =
        x >= 28
          ? "#4a3220"
          : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            Math.floor((x / 28) * 6) % 2
            ? "#6a4a2e"
            : "#7a5636";
      g.fillRect(x, 0, 1, h);
    }
  },
  brick(g, w, h, r) {
    // oven and hearth bricks, sooty toward the top
    const p = P(g, w, h);
    p.fill("#4a3e38");
    for (let row = 0; row < 8; row += 1) {
      const y = row * 8,
        off = row % 2 ? 8 : 0;
      for (let x = off - 16; x < w; x += 16) {
        const c = pick(r, [
            "#8a3a26",
            "#7a3220",
            "#96442c",
            "#72301e",
            "#8a4030",
          ]),
          k = 0.5 + 0.5 * (row / 7);
        p.rect(x + 1, y + 1, 14, 6, C(c, k));
        p.rect(x + 1, y + 1, 14, 1, C(c, k * 1.18));
        p.rect(x + 1, y + 6, 14, 1, C(c, k * 0.78));
      }
    }
  },
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  rug(g, w, h, r) {
    // a worn rug: black border, blood-red field, a pale medallion
    const p = P(g, w, h);
    p.fill("#6a1a22");
    p.rect(0, 0, w, 6, "#1e1a24");
    p.rect(0, h - 6, w, 6, "#1e1a24");
    p.rect(0, 0, 6, h, "#1e1a24");
    p.rect(w - 6, 0, 6, h, "#1e1a24");
    for (let x = 2; x < w; x += 6) {
      p.rect(x, 2, 2, 2, "#a88a4a");
      p.rect(x, h - 4, 2, 2, "#a88a4a");
    }
    for (let y = 2; y < h; y += 6) {
      p.rect(2, y, 2, 2, "#a88a4a");
      p.rect(w - 4, y, 2, 2, "#a88a4a");
    }
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const d = Math.abs(x - 31.5) + Math.abs(y - 31.5);
        if (d < 16) {
          p.px(
            x,
            y,
            d < 6
              ? "#c8b080"
              : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                d < 10
                ? "#1e1a24"
                : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                  d < 13
                  ? "#a88a4a"
                  : "#4a1018"
          );
        }
      }
    }
    for (let i = 0; i < 160; i += 1) {
      p.px(r() * w, r() * h, "#521820");
    }
  },
  sack(g, w, h, _r) {
    const p = P(g, w, h);
    p.fill("#9a8a6c");
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if ((x + y) % 3 === 0 || (x - y + 64) % 4 === 0) {
          p.px(x, y, (x * 7 + y) % 5 ? "#887a5e" : "#a8987a");
        }
      }
    }
    p.rect(0, 4, w, 2, "#5e5038");
    for (let x = 1; x < w; x += 3) {
      p.px(x, 5, "#b8a888");
    }
    for (let i = -6; i <= 6; i += 1) {
      p.rect(31 + i * 0.5, 22 + Math.abs(i), 1, 14, "#3a2a2a");
    }
    for (let k = 0; k < 5; k += 1) {
      p.rect(27 + k * 2, 18 + (k % 2) * 2, 2, 5, "#3a2a2a");
    }
    p.rect(24, 40, 16, 2, "#3a2a2a");
  },
  quilt(g, w, h, r) {
    const p = P(g, w, h);
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        const c = pick(r, [
          "#7a2a2e",
          "#8a7a4a",
          "#3a4a6a",
          "#a89a80",
          "#3e5a3e",
          "#5a3a5a",
          "#8a5a32",
        ]);
        p.rect(x * 16, y * 16, 16, 16, c);
        p.rect(x * 16, y * 16, 16, 1, C(c, 0.75));
        p.rect(x * 16, y * 16, 1, 16, C(c, 0.75));
        if ((x + y) % 2) {
          for (let i = 2; i < 14; i += 3) {
            p.px(x * 16 + i, y * 16 + i, C(c, 1.25));
          }
        } else {
          p.disc(x * 16 + 8, y * 16 + 8, 3, C(c, 0.78));
        }
      }
    }
  },
  books(g, w, h, r) {
    const p = P(g, w, h);
    p.fill("#2a1c12");
    for (const sy of [0, 32]) {
      let x = 1;
      while (x < w - 2) {
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        const bw = 3 + ((r() * 4) | 0),
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          bh = 20 + ((r() * 9) | 0),
          c = pick(r, [
            "#6a1e22",
            "#1e2e5a",
            "#1e4a2a",
            "#8a6a2a",
            "#4a2a5a",
            "#a8987a",
            "#2a2a2e",
          ]);
        p.rect(x, sy + 30 - bh, bw, bh, c);
        p.rect(x, sy + 30 - bh + 3, bw, 1, "#b89848");
        p.rect(x, sy + 30 - bh, 1, bh, C(c, 1.3));
        x += bw + (r() < 0.15 ? 2 : 0);
      }
      p.rect(0, sy + 30, w, 2, "#4a3424");
    }
  },
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  fire(g, _w, h, r) {
    // flames (cut out, drawn added on top)
    for (let k = 0; k < 7; k += 1) {
      const cx = 6 + k * 9 + r() * 4,
        ht = 34 + r() * 24,
        wd = 5 + r() * 3;
      for (let y = 0; y < ht; y += 1) {
        const t = y / ht,
          half = wd * Math.sin(Math.PI * (1 - t) * 0.5 + 0.2) * (1 - t * 0.6),
          x0 = cx + Math.sin(t * 6 + k) * 2;
        for (let x = -half; x <= half; x += 1) {
          const e = Math.abs(x) / Math.max(half, 0.5);
          g.fillStyle =
            t < 0.35 && e < 0.5
              ? "#fff4b0"
              : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                t < 0.6 && e < 0.7
                ? "#ffc040"
                : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                  t < 0.85
                  ? "#f06a20"
                  : "#a02a10";
          g.fillRect(Math.round(x0 + x), h - 1 - y, 1, 1);
        }
      }
    }
  },
  plasterIn(g, w, h, r) {
    const p = P(g, w, h);
    p.fill("#c8b898");
    for (let i = 0; i < 18; i += 1) {
      p.disc(
        r() * w,
        r() * h,
        3 + r() * 7,
        pick(r, ["#c0b090", "#d0c0a0", "#b8a888"])
      );
    }
    for (let i = 0; i < 30; i += 1) {
      p.px(r() * w, r() * h, pick(r, ["#a89878", "#dccca8"]));
    }
  },
  wainscot(g, w, h, _r) {
    const p = P(g, w, h);
    p.fill("#5a3e28");
    for (let x = 0; x < w; x += 16) {
      p.rect(x + 2, 10, 12, 50, "#4e3420");
      p.rect(x + 2, 10, 12, 1, "#7a5636");
      p.rect(x + 2, 10, 1, 50, "#7a5636");
      p.rect(x + 13, 10, 1, 50, "#342214");
      p.rect(x + 2, 59, 12, 1, "#342214");
    }
    p.rect(0, 0, w, 7, "#44301c");
    p.rect(0, 0, w, 2, "#7a5838");
    p.rect(0, 6, w, 1, "#2a1c10");
  },
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  castleWin(g, w, h, _r) {
    // 32x64, cut out: a lancet window, fire-lit from within (drawn full-bright), in a thin stone frame
    const p = P(g, w, h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (inLancet(x, y, 16, 6, 8, 56)) {
          const d = Math.abs(x - 16) / 8 + Math.abs(y - 36) / 40;
          p.px(
            x,
            y,
            x === 16 || y === 30
              ? "#2a1a10"
              : C(d < 0.5 ? "#ffb050" : "#e8602a", 1.1 - d * 0.4)
          );
        } else if (inLancet(x, y, 16, 3, 11, 58)) {
          p.px(x, y, y > 56 ? "#6a6872" : "#3a3842");
        }
      }
    }
  },
  slit(g, w, h, _r) {
    // 32x64, cut out: an arrow slit in a stone surround
    const p = P(g, w, h);
    p.rect(11, 9, 10, 48, "#6a6a82");
    p.rect(7, 23, 18, 9, "#6a6a82");
    p.rect(11, 9, 10, 1, "#9a9ab4");
    p.rect(14, 12, 4, 42, "#0e0e14");
    p.rect(10, 26, 12, 3, "#0e0e14");
    p.rect(13, 11, 6, 1, "#6a6872");
    p.rect(13, 54, 6, 1, "#6a6872");
  },
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  glass(g, w, h, _r) {
    // cut out: a rose window of stained glass, glowing (drawn full-bright)
    const p = P(g, w, h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const dx = x - 31.5,
          dy = y - 31.5,
          d = Math.hypot(dx, dy),
          a = Math.atan2(dy, dx);
        if (d > 29) {
          continue;
        }
        if (d > 26) {
          p.px(x, y, "#3a3842");
          continue;
        }
        const seg = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 12),
          // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          ring = d < 8 ? 0 : d < 17 ? 1 : 2;
        const lead =
          (d < 8.8 && d > 7.6) ||
          (d < 17.8 && d > 16.4) ||
          (Math.abs(((((a + Math.PI) / (Math.PI * 2)) * 12) % 1) - 0.5) >
            0.44 &&
            d > 8);
        const col =
          ring === 0
            ? "#ffd060"
            : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
              ring === 1
              ? ["#c81e2e", "#2a3ec0"][seg % 2]
              : ["#2a3ec0", "#e8a030", "#8a1e9a", "#c81e2e"][seg % 4];
        p.px(x, y, lead ? "#16101a" : C(col, 1.1 - d / 60));
      }
    }
  },
  banner(g, w, h, _r) {
    // cut out: a crimson banner, gold border, the black tower and the pale moon; swallowtail foot
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const tail = y > 48 && Math.abs(x - 31.5) < (y - 48) * 1.9;
        if (tail) {
          continue;
        }
        const fold = Math.sin((x / w) * Math.PI * 5) * 0.12;
        let c = C("#d02232", 0.92 + fold);
        if (x < 4 || x > 59 || y < 4) {
          c = C("#f0c050", 0.9 + fold);
        }
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    }
    const t = (x0, y0, ww, hh, c) => {
      g.fillStyle = c;
      g.fillRect(x0, y0, ww, hh);
    };
    t(26, 22, 12, 22, "#1e1428");
    t(24, 18, 16, 5, "#1e1428");
    for (const x of [24, 29, 34, 38]) {
      t(x, 15, 2, 3, "#1e1428");
    }
    t(30, 36, 4, 8, "#d02232");
    for (let a = 0; a < 40; a += 1) {
      const an = 0.6 + (a / 40) * 4.2,
        rr = 5;
      t(
        Math.round(32 + Math.cos(an) * rr),
        Math.round(9 + Math.sin(an) * rr),
        1,
        1,
        "#e8e0c8"
      );
    }
    t(31, 5, 3, 3, "#e8e0c8");
  },
  grave(g, w, h, r) {
    // a headstone face: worn, engraved, lichen at the foot
    const p = P(g, w, h);
    p.fill("#aaa6b8");
    for (let i = 0; i < 14; i += 1) {
      p.disc(
        r() * w,
        r() * h,
        3 + r() * 6,
        pick(r, ["#a09cb0", "#b4b0c2", "#a6a2b4"])
      );
    }
    p.rect(28, 8, 8, 30, "#5a5468");
    p.rect(20, 16, 24, 7, "#5a5468");
    p.rect(29, 8, 1, 30, "#d8d4e4");
    for (let y = 44; y < 58; y += 4) {
      p.rect(14 + r() * 4, y, 30 + r() * 6, 2, "#6a6478");
    }
    for (let y = 50; y < 64; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (r() < (y - 50) / 18) {
          p.px(x, y, pick(r, ["#5a9a5a", "#7ab86a"]));
        }
      }
    }
    for (let k = 0; k < 2; k += 1) {
      let x = r() * w,
        y = r() * 20;
      for (let i = 0; i < 12; i += 1) {
        p.px(x, y, "#2e2c34");
        x += (r() - 0.5) * 2;
        y += 1;
      }
    }
  },
  skulls(g, w, h, _r) {
    // an ossuary niche: stacked skulls
    const p = P(g, w, h);
    p.fill("#1a181e");
    for (let row = 0; row < 4; row += 1) {
      for (let k = 0; k < 4; k += 1) {
        const x = 8 + k * 16 + (row % 2) * 4 - 2,
          y = 10 + row * 15;
        p.disc(x, y, 6, "#b8b098");
        p.rect(x - 3, y + 4, 7, 4, "#a8a088");
        p.disc(x - 2, y, 1.6, "#2a2620");
        p.disc(x + 2, y, 1.6, "#2a2620");
        p.px(x, y + 3, "#3a3428");
        p.px(x - 3, y - 4, "#dcd4bc");
      }
    }
  },
  signFish(g, w, h, _r) {
    // 32x32
    const p = P(g, w, h);
    p.fill("#5a4028");
    p.rect(0, 0, 32, 2, "#2e2014");
    p.rect(0, 30, 32, 2, "#2e2014");
    p.rect(0, 0, 2, 32, "#2e2014");
    p.rect(30, 0, 2, 32, "#2e2014");
    for (let y = 4; y < 30; y += 6) {
      p.rect(2, y, 28, 1, "#4e3620");
    }
    for (let y = -6; y <= 6; y += 1) {
      for (let x = -9; x <= 9; x += 1) {
        if ((x * x) / 81 + (y * y) / 30 <= 1) {
          p.px(14 + x, 16 + y, y < -1 ? "#8a96a8" : "#5a6678");
        }
      }
    }
    for (let y = -6; y <= 6; y += 1) {
      for (let x = 0; x <= Math.abs(y); x += 1) {
        p.px(24 + x, 16 + y, "#5a6678");
      }
    }
    p.px(9, 14, "#e8e0c8");
    p.px(9, 15, "#101018");
  },
  signBread(g, w, h, _r) {
    // 32x32
    const p = P(g, w, h);
    p.fill("#5a4028");
    p.rect(0, 0, 32, 2, "#2e2014");
    p.rect(0, 30, 32, 2, "#2e2014");
    p.rect(0, 0, 2, 32, "#2e2014");
    p.rect(30, 0, 2, 32, "#2e2014");
    for (let y = 4; y < 30; y += 6) {
      p.rect(2, y, 28, 1, "#4e3620");
    }
    for (let y = -7; y <= 7; y += 1) {
      for (let x = -11; x <= 11; x += 1) {
        if ((x * x) / 121 + (y * y) / 49 <= 1 && y < 5) {
          p.px(16 + x, 17 + y, y < -3 ? "#c8904a" : "#a06a30");
        }
      }
    }
    for (const x of [-5, 0, 5]) {
      for (let i = 0; i < 4; i += 1) {
        p.px(16 + x + i, 12 + i, "#e8c890");
      }
    }
  },
  doorLeaf(g, w, h, _r) {
    // 32x64, cut out: a house door leaf, arched at the top, oak planks and iron straps
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (y < 16 && (x - 15.5) ** 2 / 256 + (y - 16) ** 2 / 256 > 1) {
          continue;
        }
        const pl = Math.floor(x / 5);
        g.fillStyle = C(
          ["#7a4a2e", "#6e4228", "#86543a", "#744630", "#80503a", "#6a4026"][
            pl % 6
          ],
          1 - 0.12 * (y / h)
        );
        if (x % 5 === 4) {
          g.fillStyle = "#3a2214";
        }
        g.fillRect(x, y, 1, 1);
      }
    }
    g.fillStyle = "#2a2a34";
    for (const y of [20, 48]) {
      g.fillRect(1, y, 30, 3);
      g.fillStyle = "#8a8a9a";
      for (let x = 3; x < 30; x += 5) {
        g.fillRect(x, y + 1, 1, 1);
      }
      g.fillStyle = "#2a2a34";
    }
    g.fillStyle = "#2a2a34";
    for (let a = 0; a < 20; a += 1) {
      const t = (a / 20) * Math.PI;
      g.fillRect(
        Math.round(23 + Math.cos(t) * 2.5),
        Math.round(36 + Math.sin(t) * 2.5),
        1,
        1
      );
    }
    g.fillStyle = "#c8b040";
    g.fillRect(22, 33, 2, 2);
  },
  gateLeaf(g, w, h, _r) {
    // 32x64, cut out: one leaf of the keep's great door (the left one; the right is mirrored)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const top = 22 * Math.cos(((x / 32) * Math.PI) / 2) ** 1.3;
        if (y < top) {
          continue;
        }
        const pl = Math.floor(x / 4);
        g.fillStyle = C(
          ["#5a3a24", "#4e321e", "#664228", "#523620"][pl % 4],
          1 - 0.1 * (y / h)
        );
        if (x % 4 === 3) {
          g.fillStyle = "#26160c";
        }
        g.fillRect(x, y, 1, 1);
      }
    }
    for (const y of [26, 40, 54]) {
      g.fillStyle = "#2a2a34";
      g.fillRect(0, y, 32, 3);
      g.fillStyle = "#9a9aaa";
      for (let x = 2; x < 32; x += 4) {
        g.fillRect(x, y + 1, 1, 1);
      }
    }
    g.fillStyle = "#d8b040";
    for (let k = 0; k < 6; k += 1) {
      g.fillRect(28, 30 + k * 4, 2, 2);
    }
    g.fillStyle = "#2a2a34";
    for (let a = 0; a < 24; a += 1) {
      const t = (a / 24) * Math.PI * 2;
      g.fillRect(
        Math.round(25 + Math.cos(t) * 3),
        Math.round(44 + Math.sin(t) * 3),
        1,
        1
      );
    }
  },
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  smoke(g, _w, _h, _r) {
    // four 32x32 frames of a chunky smoke puff: dense, billowing, thinning, breaking up
    const shades = ["#e8e0ec", "#b8b0c8", "#8a84a0", "#625e7a"];
    for (let f = 0; f < 4; f += 1) {
      const ox = (f % 2) * 32,
        oy = Math.floor(f / 2) * 32,
        R0 = 6 + f * 2.2,
        blobs = [
          [0, 0, 1],
          [-0.55, 0.25, 0.7],
          [0.55, 0.2, 0.75],
          [0, -0.45, 0.7],
          [-0.3, -0.3, 0.55],
        ];
      for (let y = 0; y < 32; y += 1) {
        for (let x = 0; x < 32; x += 1) {
          let best = 9,
            lit = 0;
          for (const [bx, by, br] of blobs) {
            const dx = (x - 15.5) / R0 - bx,
              dy = (y - 15.5) / R0 - by,
              d = Math.hypot(dx, dy) / br;
            if (d < best) {
              best = d;
              lit = -dx * 0.6 - dy * 0.8;
            }
          }
          if (best > 1) {
            continue;
          }
          if (f >= 2 && (x + y) % 2 === 0 && best > 1 - (f - 1) * 0.35) {
            continue; // dithered holes as it thins
          }
          if (f === 3 && (x * 7 + y * 3) % 5 === 0) {
            continue;
          }
          // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          const k = lit > 0.25 ? 0 : lit > -0.1 ? 1 : lit > -0.45 ? 2 : 3;
          g.fillStyle = shades[Math.min(3, k + (f >= 2 ? 1 : 0))];
          g.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    }
  },
  bronze(g, w, h, r) {
    // polished bronze and gold: the bell, the throne, finials
    const p = P(g, w, h);
    for (let x = 0; x < w; x += 1) {
      const k = 0.7 + 0.5 * Math.max(0, Math.cos((x / w - 0.35) * 6.283));
      p.rect(x, 0, 1, h, C("#c89040", k));
    }
    for (let i = 0; i < 30; i += 1) {
      p.px(r() * w, r() * h, "#ffe8a0");
    }
    for (const y of [10, 11, 40, 41]) {
      p.rect(0, y, w, 1, "#6a4818");
    }
    for (let i = 0; i < 12; i += 1) {
      p.rect(r() * w, r() * h, 3, 1, "#4a9a7a");
    }
  },
  pumpkin(g, w, h, r) {
    // a pumpkin's skin: orange ribs, a green crown (wrapped round the gourd)
    const p = P(g, w, h);
    for (let x = 0; x < w; x += 1) {
      const rib = Math.cos((x / w) * Math.PI * 2 * 8),
        k = 0.78 + 0.3 * Math.max(0, rib);
      p.rect(x, 0, 1, h, C("#ee7a26", k));
      if (rib < -0.85) {
        p.rect(x, 0, 1, h, "#a04a12");
      }
    }
    for (let y = 0; y < 10; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (r() < 1 - y / 10) {
          p.px(x, y, pick(r, ["#5a7a2a", "#46622a", "#c06a20"]));
        }
      }
    }
    for (let i = 0; i < 40; i += 1) {
      p.px(r() * w, 12 + r() * 50, "#ffb46a");
    }
  },
  urn(g, w, h, r) {
    // a glazed urn: deep blue, gold bands, a gold meander
    const p = P(g, w, h);
    for (let x = 0; x < w; x += 1) {
      p.rect(
        x,
        0,
        1,
        h,
        C(
          "#2e3e96",
          0.75 + 0.35 * Math.max(0, Math.cos((x / w - 0.3) * Math.PI * 2))
        )
      );
    }
    for (const y of [4, 5, 58, 59]) {
      p.rect(0, y, w, 1, "#e8b048");
    }
    for (let x = 0; x < w; x += 1) {
      const yy = 28 + (x % 8 < 4 ? x % 4 : 3 - (x % 4)) * 2;
      p.rect(x, yy, 1, 2, "#e8b048");
    }
    for (const y of [20, 21, 40, 41]) {
      p.rect(0, y, w, 1, "#c89030");
    }
    for (let i = 0; i < 20; i += 1) {
      p.px(r() * w, r() * h, "#a8c0ff");
    }
  },
  snow(g, w, h, r) {
    // the far peaks: wind-packed snow, blue in the hollows, rock showing through
    const p = P(g, w, h);
    p.fill("#dcdcf0");
    for (let i = 0; i < 18; i += 1) {
      p.disc(
        r() * w,
        r() * h,
        3 + r() * 7,
        pick(r, ["#e8e8f8", "#d0d4ee", "#f4f4ff", "#c4c8e8"])
      );
    }
    for (let i = 0; i < 10; i += 1) {
      const x = r() * w,
        y = r() * h;
      p.rect(x, y, 6 + r() * 10, 1, "#a8b0dc");
      p.rect(x + 1, y - 1, 4 + r() * 6, 1, "#ffffff");
    }
    for (let i = 0; i < 7; i += 1) {
      const x = r() * w,
        y = r() * h;
      p.rect(x, y, 2 + r() * 4, 2, "#6a6880");
      p.px(x, y, "#8a88a0");
    }
    grain(p, w, h, r, ["#ffffff", "#b8c0e8"], 70);
  },
  canopy(g, w, h, r) {
    // a forest seen from afar: fir crowns packed tight, lit tips, dark gaps
    const p = P(g, w, h);
    p.fill("#163e34");
    for (let i = 0; i < 40; i += 1) {
      const cx = r() * w,
        cy = r() * h,
        rad = 3 + r() * 4,
        c = pick(r, ["#1e5a48", "#226850", "#1a5040", "#2a7458"]);
      for (let j = -rad; j <= rad; j += 1) {
        for (let i2 = -rad; i2 <= rad; i2 += 1) {
          if (i2 * i2 + j * j > rad * rad) {
            continue;
          }
          p.px(
            cx + i2,
            cy + j,
            i2 + j < -rad * 0.6
              ? C(c, 1.35)
              : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                i2 + j > rad * 0.5
                ? C(c, 0.72)
                : c
          );
        }
      }
      p.px(cx - 1, cy - rad + 1, "#6ac08e");
    }
    grain(p, w, h, r, ["#5aa87a", "#0e2c26"], 50);
  },
  fields(g, w, h, r) {
    // farm country from afar: four strips (wheat, green crop, plough, lavender) with hedges
    const p = P(g, w, h);
    const F = [
      ["#d8b04a", "#b08a30"],
      ["#5a9a4a", "#3e7a3a"],
      ["#8a5e3a", "#6a4428"],
      ["#9a7ad0", "#7a5ab0"],
    ];
    for (let q = 0; q < 4; q += 1) {
      const x0 = (q % 2) * 32,
        y0 = Math.floor(q / 2) * 32,
        [a, b] = F[q];
      p.rect(x0, y0, 32, 32, a);
      for (let y = y0 + 2; y < y0 + 32; y += 3) {
        p.rect(x0, y, 32, 1, b);
      }
      for (let i = 0; i < 20; i += 1) {
        p.px(x0 + r() * 32, y0 + r() * 32, C(a, 1.25));
      }
    }
    for (const k of [0, 31, 32, 63]) {
      p.rect(k, 0, 1, 64, "#2e5a34");
      p.rect(0, k, 64, 1, "#2e5a34");
    }
    for (let i = 0; i < 12; i += 1) {
      p.disc(r() * 64, pick(r, [0, 32, 63]), 1.5, "#3e7244");
    }
  },
  blade(g, w, h, r) {
    // steel: a bright edge, a fuller down the middle
    const p = P(g, w, h);
    for (let y = 0; y < h; y += 1) {
      const d = Math.abs(y - 31.5) / 32;
      p.rect(
        0,
        y,
        w,
        1,
        d > 0.8
          ? "#f0f4ff"
          : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            d < 0.12
            ? "#6a7488"
            : C("#b8c4d8", 1.05 - d * 0.3)
      );
    }
    for (let i = 0; i < 12; i += 1) {
      p.rect(r() * w, 10 + r() * 44, 4, 1, "#ffffff");
    }
  },
  hay(g, w, h, r) {
    // straw bales
    const p = P(g, w, h);
    p.fill("#d8b04a");
    for (let i = 0; i < 260; i += 1) {
      const x = r() * w,
        y = r() * h,
        c = pick(r, ["#f0cc60", "#c09038", "#e8c050", "#a87830"]);
      p.rect(x, y, 3 + r() * 4, 1, c);
    }
    for (const y of [14, 46]) {
      p.rect(0, y, w, 2, "#7a5a2a");
    }
  },
  net(g, _w, _h, r) {
    // cut out: a fishing net hung to dry
    g.fillStyle = "#8a6a48";
    for (let k = -64; k < 64; k += 8) {
      for (let i = 0; i < 64; i += 1) {
        const sag = Math.sin((i / 64) * Math.PI) * 2;
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        g.fillRect(i, Math.round(k + i + sag) & 63, 1, 1);
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        g.fillRect(i, Math.round(k - i + 64 + sag) & 63, 1, 1);
      }
    }
    g.fillStyle = "#c8a070";
    for (let i = 0; i < 18; i += 1) {
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      g.fillRect((r() * 64) | 0, (r() * 64) | 0, 2, 2);
    }
    g.fillStyle = "#5a4430";
    g.fillRect(0, 0, 64, 2);
  },
  signTankard(g, w, h, _r) {
    // 32x32
    const p = P(g, w, h);
    p.fill("#5a4028");
    p.rect(0, 0, 32, 2, "#2e2014");
    p.rect(0, 30, 32, 2, "#2e2014");
    p.rect(0, 0, 2, 32, "#2e2014");
    p.rect(30, 0, 2, 32, "#2e2014");
    for (let y = 4; y < 30; y += 6) {
      p.rect(2, y, 28, 1, "#4e3620");
    }
    p.rect(9, 10, 11, 15, "#a8a8b4");
    p.rect(9, 10, 2, 15, "#d8d8e0");
    p.rect(9, 13, 11, 1, "#6a6a76");
    p.rect(9, 21, 11, 1, "#6a6a76");
    p.rect(20, 13, 4, 2, "#8a8a96");
    p.rect(22, 13, 2, 8, "#8a8a96");
    p.rect(20, 19, 4, 2, "#8a8a96");
    p.rect(8, 7, 13, 4, "#e8e0c8");
    p.px(10, 6, "#e8e0c8");
    p.px(16, 6, "#e8e0c8");
  },
  signSkull(g, w, h, _r) {
    // 32x32: a warning board
    const p = P(g, w, h);
    p.fill("#4a3826");
    p.rect(0, 0, 32, 2, "#261a10");
    p.rect(0, 30, 32, 2, "#261a10");
    p.disc(16, 13, 7, "#c8c0a8");
    p.rect(12, 18, 9, 5, "#b8b098");
    p.disc(13, 13, 2, "#1a1612");
    p.disc(19, 13, 2, "#1a1612");
    for (let i = 0; i < 18; i += 1) {
      p.px(7 + i, 24 + (i % 2), "#c8c0a8");
      p.px(24 - i, 24 + (i % 2), "#c8c0a8");
    }
  },
  candle(g, w, h, _r) {
    // 32x32: wax and a flame (full-bright)
    const p = P(g, w, h);
    p.fill("#d8d0b0");
    p.rect(0, 0, w, 10, "#ffd070");
    p.rect(12, 0, 8, 6, "#fff4c0");
  },
  ember(g, w, h, _r) {
    // 32x32: the soul shards' cold glow
    const p = P(g, w, h);
    p.fill("#8ad8ff");
    p.disc(16, 16, 10, "#c8f0ff");
    p.disc(16, 16, 5, "#ffffff");
  },
  shadow(g, w, h) {
    // blob shadow (used with B - F)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const d = Math.hypot(x - (w - 1) / 2, y - (h - 1) / 2) / (w / 2);
        if (d < 1) {
          const k = d < 0.7 ? 1 : 1 - (d - 0.7) / 0.3;
          const v = (Math.round(k * 4) / 4) * 255;
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(x, y, 1, 1);
        }
      }
    }
  },
};
PAINT.window_ = undefined;
const CUT = new Set([
  "doorArch",
  "leaves",
  "bush",
  "frond",
  "awning",
  "pine",
  "shadow",
  "fire",
  "deadTree",
  "reeds",
  "fence",
  "portcullis",
  "banner",
  "tatter",
  "doorLeaf",
  "gateLeaf",
  "smoke",
  "net",
  "castleWin",
  "slit",
  "glass",
]);
const NO_QUANT = new Set(["shadow", "ball", "ball2", "fire", "ember"]);

export function makeAtlas() {
  const c = document.createElement("canvas");
  c.width = AW;
  c.height = AH;
  const g = c.getContext("2d", { willReadFrequently: true });
  let seed = 11;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  for (const [name, [x, y, w, h]] of Object.entries(TILES) as any) {
    const t = document.createElement("canvas");
    t.width = w;
    t.height = h;
    const tg = t.getContext("2d", { willReadFrequently: true });
    // biome-ignore lint/suspicious/noAssignInExpressions: pre-existing game code; clean up incrementally
    PAINT[name](tg, w, h, rng((seed += 101)));
    if (!NO_QUANT.has(name)) {
      ps1Texture(tg, w, h, {
        colors: 16,
        mottle: CUT.has(name) ? 0.03 : 0.07,
        seed,
        dither: 8,
      });
    }
    g.drawImage(t, x, y);
  }
  return texFromCanvas(c, false);
}

// ---------- sky: a band that wraps round the dome; v = 0 is 30 degrees below the horizon, 1 the zenith ----------
// Night over Hollowmere: deep indigo overhead, a bruised violet glow along the horizon, stars, torn clouds
// lit at their edges, a big pale moon where the light comes from, and jagged mountains in the haze.
export const SKY_EL0 = -30,
  SKY_EL1 = 90;
export const FOG_COLOR = "#7a5a9a",
  DAWN_FOG = "#f0c8b0";
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
export function makeSky(moonDir, dawn = false) {
  const W = 256,
    H = 128;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true });
  const r = rng(77);
  // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
  const rowOf = (el) =>
    Math.round(H * (1 - (el - SKY_EL0) / (SKY_EL1 - SKY_EL0)));
  const hz = rowOf(0);
  const top = new THREE.Color(dawn ? "#3a78d8" : "#1a2468"),
    mid = new THREE.Color(dawn ? "#86b0f0" : "#4a3a96"),
    low = new THREE.Color(dawn ? "#ffc0a0" : "#c45a8a"),
    glow = new THREE.Color(dawn ? "#fff0b0" : "#ff9a6a"),
    fog = new THREE.Color(dawn ? DAWN_FOG : FOG_COLOR);
  for (let y = 0; y < H; y += 1) {
    // biome-ignore lint/suspicious/noImplicitAnyLet: pre-existing game code; clean up incrementally
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    let col;
    if (y >= hz) {
      col = fog.clone();
    } else {
      const t = y / hz;
      col =
        t < 0.55
          ? top.clone().lerp(mid, t / 0.55)
          : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            t < 0.9
            ? mid.clone().lerp(low, (t - 0.55) / 0.35)
            : low.clone().lerp(glow, (t - 0.9) / 0.1);
    }
    g.fillStyle = `#${col.getHexString()}`;
    g.fillRect(0, y, W, 1);
  }
  // stars, thicker toward the zenith
  for (let i = 0; i < (dawn ? 0 : 260); i += 1) {
    const y = Math.floor(r() ** 1.6 * (hz - 10)),
      x = Math.floor(r() * W);
    g.fillStyle = pick(r, ["#ffffff", "#c8d4ff", "#8a96c8", "#6a76a8"]);
    g.fillRect(x, y, 1, 1);
  }
  // the moon, where the light comes from
  const az = Math.atan2(moonDir.z, moonDir.x),
    el = (Math.asin(moonDir.y / moonDir.length()) * 180) / Math.PI;
  const su = ((((az / (Math.PI * 2)) % 1) + 1) % 1) * W,
    sv = rowOf(el);
  for (let y = -16; y <= 16; y += 1) {
    for (let x = -16; x <= 16; x += 1) {
      const d = Math.hypot(x, y * 1.6),
        X = ((Math.round(su + x) % W) + W) % W,
        Y = sv + y;
      if (d < 8) {
        const crater =
          !dawn &&
          (Math.sin(x * 1.7 + y * 2.3) > 0.6 ||
            Math.hypot(x + 2, y * 1.6 - 1) < 2.2);
        g.fillStyle = crater
          ? "#d8dcf0"
          : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            d < 6
            ? "#ffffff"
            : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
              dawn
              ? "#fff4b0"
              : "#eef0ff";
        g.fillRect(X, Y, 1, 1);
      } else if (d < 16 && ((x + y) % 2 === 0 || d < 11)) {
        g.fillStyle = dawn
          ? // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            d < 11
            ? "rgba(255,240,170,0.6)"
            : "rgba(255,220,150,0.3)"
          : d < 11
            ? "rgba(220,225,255,0.45)"
            : "rgba(180,190,255,0.22)";
        g.fillRect(X, Y, 1, 1);
      }
    }
  }
  // torn clouds: dark bodies, moonlit rims
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  const cloud = (cx, cy, wd) => {
    for (let i = 0; i < wd * 1.6; i += 1) {
      const x = cx + (r() - 0.5) * wd,
        rad = 1.5 + r() * 2.6 * (1 - Math.abs(x - cx) / wd),
        y = cy - r() * rad * 0.6;
      for (let j = -Math.ceil(rad); j <= 0; j += 1) {
        for (let k = -Math.ceil(rad * 1.8); k <= Math.ceil(rad * 1.8); k += 1) {
          if ((k / 1.8) ** 2 + j * j <= rad * rad) {
            g.fillStyle = dawn
              ? // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                j < -rad * 0.6
                ? "#ffffff"
                : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                  j < -1
                  ? "#ffe0d0"
                  : "#f0b0a8"
              : j < -rad * 0.6
                ? "#e8a0c0"
                : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
                  j < -1
                  ? "#7a5aa0"
                  : "#5a4686";
            g.fillRect(
              ((Math.round(x + k) % W) + W) % W,
              Math.round(y + j),
              1,
              1
            );
          }
        }
      }
    }
  };
  for (let i = 0; i < 6; i += 1) {
    cloud(r() * W, hz - 6 - r() * 20, 10 + r() * 16);
  }
  for (let i = 0; i < 3; i += 1) {
    cloud(r() * W, hz - 32 - r() * 20, 8 + r() * 10);
  }
  // jagged mountains in the haze, two ranges
  for (const [k, col, hmax] of (dawn
    ? [
        [0, "#a890c0", 12],
        [1, "#7a6aa0", 7],
      ]
    : [
        [0, "#6a4a8a", 12],
        [1, "#4a3670", 7],
        // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
      ]) as any) {
    let hgt = 3;
    for (let x = 0; x < W; x += 1) {
      hgt += (r() - 0.5) * 2.2 + (x % 23 === 0 ? (r() - 0.3) * 6 : 0);
      hgt = Math.max(1, Math.min(hmax, hgt));
      const hh = Math.round(hgt * (0.7 + 0.3 * Math.sin(x * 0.11 + k * 2)));
      g.fillStyle = col;
      g.fillRect(x, hz - hh, 1, hh + 1);
      if (k === 0 && r() < 0.3) {
        g.fillStyle = "#9a70b0";
        g.fillRect(x, hz - hh, 1, 1);
      }
    }
  }
  ps1Texture(g, W, H, { colors: 32, mottle: 0, dither: 12 });
  const t = texFromCanvas(c, true);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
