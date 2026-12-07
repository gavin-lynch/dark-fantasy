// Hollowmere's textures, painted in code: every tile painter for the level's
// atlas (grass, slate, castle block, the signs and leaves...), the tile list
// and its rect splits, and the dusk sky — a band that wraps round the dome,
// with stars, torn clouds, the pale moon and jagged mountains in the haze.
// The machinery that lays these out and cuts them lives in render/texture/textures.ts.

import { texFromCanvas } from "@df/render/texture/canvas.ts";
import { rng } from "@df/render/material/psx.ts";
import { ps1Texture } from "@df/render/material/psx.ts";
import type { AtlasSpec } from "@df/render/texture/textures.ts";
import { defineSprite } from "@df/render/texture/textures.ts";
import * as THREE from "three";

type Rng = () => number;
type Ctx = CanvasRenderingContext2D;

const pick = <T>(rand: Rng, options: readonly T[]) =>
  options[Math.trunc(rand() * options.length)];

// ---------- painting helpers ----------
const shadeColour = (hex: THREE.ColorRepresentation | undefined, scale = 1) => {
  const color = new THREE.Color(hex).multiplyScalar(scale);
  return `rgb(${Math.trunc(Math.min(255, color.r * 255))},${Math.trunc(Math.min(255, color.g * 255))},${Math.trunc(
    Math.min(255, color.b * 255)
  )})`;
};
function wrapPainter(
  ctx: Pick<Ctx, "fillStyle" | "fillRect">,
  width: number,
  height: number
) {
  // drawing calls that wrap round the tile edges, so every tile repeats without a seam
  const wrap = (draw: (ox: number, oy: number) => void) => {
    for (const ox of [-width, 0, width]) {
      for (const oy of [-height, 0, height]) {
        draw(ox, oy);
      }
    }
  };
  return {
    rect: (
      x: number,
      y: number,
      rectWidth: number,
      rectHeight: number,
      col: string
    ) => {
      ctx.fillStyle = col;
      wrap((ox, oy) =>
        ctx.fillRect(
          Math.round(x + ox),
          Math.round(y + oy),
          rectWidth,
          rectHeight
        )
      );
    },
    px: (x: number, y: number, col: string) => {
      ctx.fillStyle = col;
      wrap((ox, oy) =>
        ctx.fillRect(Math.trunc(x + ox), Math.trunc(y + oy), 1, 1)
      );
    },
    disc: (x: number, y: number, radius: number, col: string) => {
      ctx.fillStyle = col;
      wrap((ox, oy) => {
        for (let j = -Math.ceil(radius); j <= Math.ceil(radius); j += 1) {
          for (let i = -Math.ceil(radius); i <= Math.ceil(radius); i += 1) {
            if (i * i + j * j <= radius * radius + 0.3) {
              ctx.fillRect(
                Math.round(x + i + ox),
                Math.round(y + j + oy),
                1,
                1
              );
            }
          }
        }
      });
    },
    line: (x0: number, y0: number, x1: number, y1: number, col: string) => {
      ctx.fillStyle = col;
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= steps; i += 1) {
        const x = x0 + ((x1 - x0) * i) / steps,
          y = y0 + ((y1 - y0) * i) / steps;
        wrap((ox, oy) =>
          ctx.fillRect(Math.round(x + ox), Math.round(y + oy), 1, 1)
        );
      }
    },
    fill: (col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(0, 0, width, height);
    },
  };
}
type Pen = ReturnType<typeof wrapPainter>;

// ---------- the tile painters (64x64 unless noted) ----------
// Hollowmere at dusk: cool, weathered stone and timber, moorland grass, slate roofs, black water; warm colour
// only where there is fire (windows, lanterns, braziers). Kept in the mid-tones so the night still reads.
const grain = (
  pen: Pen,
  width: number,
  height: number,
  rand: Rng,
  cols: string[],
  count: number
) => {
  for (let i = 0; i < count; i += 1) {
    pen.px(rand() * width, rand() * height, pick(rand, cols));
  }
};
// a dead, twisted branch (recursive) for the bare trees
function branch(
  ctx: Pick<Ctx, "fillStyle" | "fillRect">,
  rand: Rng,
  startX: number,
  startY: number,
  startAngle: number,
  len: number,
  thickness: number,
  depth: number,
  col: string,
  highlight: string
) {
  const steps = Math.max(2, Math.round(len / 2));
  let x = startX,
    y = startY,
    angle = startAngle;
  for (let i = 0; i < steps; i += 1) {
    angle += (rand() - 0.5) * 0.35;
    const nextX = x + Math.cos(angle) * 2,
      nextY = y + Math.sin(angle) * 2,
      size = Math.max(1, Math.round(thickness * (1 - (i / steps) * 0.5)));
    ctx.fillStyle = col;
    ctx.fillRect(
      Math.round(nextX - size / 2),
      Math.round(nextY - size / 2),
      size,
      size
    );
    if (size > 1) {
      ctx.fillStyle = highlight;
      ctx.fillRect(
        Math.round(nextX - size / 2),
        Math.round(nextY - size / 2),
        1,
        size
      );
    }
    x = nextX;
    y = nextY;
  }
  if (depth <= 0) {
    return;
  }
  const kids = depth > 2 ? 2 : 2 + (rand() < 0.5 ? 1 : 0);
  for (let k = 0; k < kids; k += 1) {
    branch(
      ctx,
      rand,
      x,
      y,
      angle + (k - (kids - 1) / 2) * (0.6 + rand() * 0.4),
      len * (0.55 + rand() * 0.2),
      thickness * 0.62,
      depth - 1,
      col,
      highlight
    );
  }
}
// a gothic lancet: inside the pointed arch?
const inLancet = (
  x: number,
  y: number,
  centreX: number,
  top: number,
  half: number,
  bot: number
) => {
  if (y > bot || Math.abs(x - centreX) > half) {
    return false;
  }
  const springY = top + half * 1.6;
  if (y >= springY) {
    return true;
  }
  const archRadius = half * 2;
  const dx = Math.abs(x - centreX),
    arcCentreX = half - archRadius;
  return (dx - arcCentreX) ** 2 + (y - springY) ** 2 <= archRadius * archRadius;
};

// brightness of one pixel of a slate: a dark top edge, lit left, shaded right and bottom
function slateShade(i: number, j: number) {
  if (j < 1) {
    return 0.62;
  }
  if (j > 5) {
    return 0.8;
  }
  if (i < 2) {
    return 1.16;
  }
  return i > 7 ? 0.84 : 1;
}

function paintSlate(pen: Pen, x: number, y: number, col: string) {
  for (let j = 0; j < 7; j += 1) {
    for (let i = 0; i < 9; i += 1) {
      if (j > 4 && (i === 0 || i === 8)) {
        continue;
      }
      pen.px(x + i, y + j, shadeColour(col, slateShade(i, j)));
    }
  }
}

function slate(
  ctx: Ctx,
  width: number,
  height: number,
  rand: Rng,
  cols: string[]
) {
  // overlapping rows of slates or tiles, a little moss
  const pen = wrapPainter(ctx, width, height);
  pen.fill(shadeColour(cols[0], 0.4));
  for (let row = 0; row < 8; row += 1) {
    const y = row * 8,
      off = row % 2 ? 5 : 0;
    for (let x = off - 10; x < width; x += 10) {
      const col = pick(rand, cols);
      paintSlate(pen, x, y, col);
      if (rand() < 0.1) {
        pen.rect(x + 1, y + 4, 4, 2, "#6aa86a");
      }
    }
  }
}
// the colour of one pixel of a rock lump: a dark rim, a lit top-left, a shaded bottom-right
function lumpColour(col: string, dist: number, lit: number) {
  if (dist > 0.8) {
    return shadeColour(col, 0.74);
  }
  if (lit > 0.45) {
    return shadeColour(col, 1.22);
  }
  return lit < -0.45 ? shadeColour(col, 0.84) : col;
}

function paintRockLump(
  pen: Pen,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  col: string
) {
  for (let j = -Math.ceil(ry); j <= Math.ceil(ry); j += 1) {
    for (let i2 = -Math.ceil(rx); i2 <= Math.ceil(rx); i2 += 1) {
      const dist = (i2 / rx) ** 2 + (j / ry) ** 2;
      if (dist <= 1) {
        const lit = -(i2 / rx) * 0.5 - (j / ry) * 0.8;
        pen.px(cx + i2, cy + j, lumpColour(col, dist, lit));
      }
    }
  }
}

// brightness of one pixel of a castle block: lit top and left edges, shaded bottom and right
function castleShade(i: number, j: number, blockWidth: number) {
  if (j === 1) {
    return 1.22;
  }
  if (j === 14) {
    return 0.72;
  }
  if (i === 1) {
    return 1.1;
  }
  return i === blockWidth - 2 ? 0.8 : 1;
}

function paintCastleBlock(
  pen: Pen,
  x: number,
  y: number,
  blockWidth: number,
  col: string
) {
  for (let j = 1; j < 15; j += 1) {
    for (let i = 1; i < blockWidth - 1; i += 1) {
      const shade = castleShade(i, j, blockWidth);
      pen.px(
        x + i,
        y + j,
        shadeColour(col, shade * (0.94 + 0.06 * Math.sin((x + i) * 0.9 + j)))
      );
    }
  }
}

// a rain streak down a block (now and then)
function castleStreak(
  pen: Pen,
  rand: Rng,
  x: number,
  y: number,
  blockWidth: number,
  col: string
) {
  if (rand() >= 0.5) {
    return;
  }
  const streakX = x + 3 + rand() * (blockWidth - 6);
  for (let j = 2; j < 14; j += 1) {
    if (rand() < 0.8) {
      pen.px(streakX, y + j, shadeColour(col, 0.8));
    }
  }
}

// the rug's diamond medallion: rings out from the middle
function medallionPixel(pen: Pen, x: number, y: number) {
  const dist = Math.abs(x - 31.5) + Math.abs(y - 31.5);
  if (dist >= 16) {
    return;
  }
  let med = "#4a1018";
  if (dist < 6) {
    med = "#c8b080";
  } else if (dist < 10) {
    med = "#1e1a24";
  } else if (dist < 13) {
    med = "#a88a4a";
  }
  pen.px(x, y, med);
}

// one pixel of the fire-lit lancet window and its stone frame
function castleWinPixel(pen: Pen, x: number, y: number) {
  if (inLancet(x, y, 16, 6, 8, 56)) {
    const dist = Math.abs(x - 16) / 8 + Math.abs(y - 36) / 40;
    pen.px(
      x,
      y,
      x === 16 || y === 30
        ? "#2a1a10"
        : shadeColour(dist < 0.5 ? "#ffb050" : "#e8602a", 1.1 - dist * 0.4)
    );
  } else if (inLancet(x, y, 16, 3, 11, 58)) {
    pen.px(x, y, y > 56 ? "#6a6872" : "#3a3842");
  }
}

// one pixel of the stained-glass rose window: rings of coloured petals between lead lines
function glassPixel(pen: Pen, x: number, y: number) {
  const dx = x - 31.5,
    dy = y - 31.5,
    dist = Math.hypot(dx, dy),
    angle = Math.atan2(dy, dx);
  if (dist > 29) {
    return;
  }
  if (dist > 26) {
    pen.px(x, y, "#3a3842");
    return;
  }
  const seg = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 12);
  let ring = 2;
  if (dist < 8) {
    ring = 0;
  } else if (dist < 17) {
    ring = 1;
  }
  const lead =
    (dist < 8.8 && dist > 7.6) ||
    (dist < 17.8 && dist > 16.4) ||
    (Math.abs(((((angle + Math.PI) / (Math.PI * 2)) * 12) % 1) - 0.5) > 0.44 &&
      dist > 8);
  let col = ["#2a3ec0", "#e8a030", "#8a1e9a", "#c81e2e"][seg % 4];
  if (ring === 0) {
    col = "#ffd060";
  } else if (ring === 1) {
    col = ["#c81e2e", "#2a3ec0"][seg % 2];
  }
  pen.px(x, y, lead ? "#16101a" : shadeColour(col, 1.1 - dist / 60));
}

const SMOKE_BLOBS = [
  [0, 0, 1],
  [-0.55, 0.25, 0.7],
  [0.55, 0.2, 0.75],
  [0, -0.45, 0.7],
  [-0.3, -0.3, 0.55],
];

// which shade (0 light .. 3 dark) one pixel of a smoke frame f gets, or null where there is no smoke
function smokeShade(frame: number, x: number, y: number, puffRadius: number) {
  let best = 9,
    lit = 0;
  for (const [blobX, blobY, blobRadius] of SMOKE_BLOBS) {
    const dx = (x - 15.5) / puffRadius - blobX,
      dy = (y - 15.5) / puffRadius - blobY,
      dist = Math.hypot(dx, dy) / blobRadius;
    if (dist < best) {
      best = dist;
      lit = -dx * 0.6 - dy * 0.8;
    }
  }
  if (best > 1) {
    return null;
  }
  if (frame >= 2 && (x + y) % 2 === 0 && best > 1 - (frame - 1) * 0.35) {
    return null; // dithered holes as it thins
  }
  if (frame === 3 && (x * 7 + y * 3) % 5 === 0) {
    return null;
  }
  if (lit > 0.25) {
    return 0;
  }
  if (lit > -0.1) {
    return 1;
  }
  return lit > -0.45 ? 2 : 3;
}

const PAINT = {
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
    PAINT.grass(ctx, width, height, rand);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "#b8c8d8";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  },

  flowers(ctx: Ctx, width: number, height: number, rand: Rng) {
    // wild nightshade, foxglove, bone-white campion
    PAINT.grass(ctx, width, height, rand);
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
      pen.px(x, y, shadeColour(col, 1.3));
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
      pen.px(x, y, shadeColour(col, 1.18));
      pen.px(x + 1, y + 1, shadeColour(col, 0.8));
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
        pen.rect(x + 2, y + 1, settWidth - 3, 1, shadeColour(col, 1.16));
        pen.rect(x + 1, y + 2, 1, rowHeight - 3, shadeColour(col, 1.08));
        pen.rect(
          x + 2,
          y + rowHeight - 1,
          settWidth - 2,
          1,
          shadeColour(col, 0.84)
        );
        pen.rect(
          x + settWidth - 1,
          y + 2,
          1,
          rowHeight - 3,
          shadeColour(col, 0.86)
        );
        for (let i = 0; i < 3; i += 1) {
          pen.px(
            x + 2 + rand() * (settWidth - 4),
            y + 2 + rand() * (rowHeight - 4),
            shadeColour(col, rand() < 0.5 ? 0.94 : 1.06)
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
      pen.px(x, y, shadeColour(col, 1.2));
      pen.px(x + 1, y + 2, "#4a4252");
    }
    grain(pen, width, height, rand, ["#5e566a", "#968ca0"], 100);
  },

  mud(ctx: Ctx, width: number, height: number, rand: Rng) {
    // the low road near the water: the same earth, darker and wetter, a few small dark puddles
    PAINT.dirt(ctx, width, height, rand);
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
    PAINT.rock(ctx, width, height, rand);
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
        pen.rect(x + 1, y + 1, 14, 1, shadeColour(col, 1.16));
        pen.rect(x + 1, y + 6, 14, 1, shadeColour(col, 0.76));
        pen.rect(x + 14, y + 1, 1, 6, shadeColour(col, 0.84));
        if (rand() < 0.4) {
          pen.px(
            x + 3 + rand() * 10,
            y + 3 + rand() * 2,
            shadeColour(col, 0.78)
          );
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
        pen.rect(x + 1, y + 1, 14, 1, shadeColour(col, 1.15));
        pen.rect(x + 1, y + 14, 14, 1, shadeColour(col, 0.78));
        if (rand() < 0.3) {
          pen.rect(
            x + 3 + rand() * 8,
            y + 4 + rand() * 8,
            3,
            1,
            shadeColour(col, 0.7)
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
          lead
            ? "#4a2a14"
            : shadeColour(dist < 0.35 ? "#ffd890" : "#ffb04a", glow)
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
    PAINT.plaster(ctx, width, height, rand);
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
    PAINT.door(ctx, width, height, rand);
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
    PAINT.castle(ctx, width, height, rand);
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
      pen.rect(0, y, width, 1, shadeColour(col, 1.2));
      pen.rect(0, y + 6, width, 1, shadeColour(col, 0.76));
      for (let k = 0; k < 3; k += 1) {
        const grainY = y + 2 + Math.trunc(rand() * 3);
        const x = rand() * width;
        for (let i = 0; i < 14; i += 1) {
          pen.px(x + i, grainY + (i > 7 ? 1 : 0), shadeColour(col, 0.82));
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

  barrel(ctx: Ctx, width: number, height: number, rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    for (let x = 0; x < width; x += 8) {
      const col = pick(rand, ["#9a6a3e", "#8c6038", "#a67446", "#94663c"]);
      pen.rect(x, 0, 8, height, col);
      pen.rect(x, 0, 1, height, "#2a1c10");
      pen.rect(x + 1, 0, 1, height, shadeColour(col, 1.18));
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
    PAINT.bark(ctx, width, height, rand);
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
        ctx.fillStyle = shadeColour(col, shade);
        ctx.fillRect(x, y, 1, 1);
      }
      const depth = 2 + ((x * 7) % 5) + Math.round(Math.sin(x * 1.3) * 2);
      for (let y = 56; y < 56 + depth; y += 1) {
        ctx.fillStyle = shadeColour(col, 0.76);
        ctx.fillRect(x, y, 1, 1);
      }
      if (x % 8 === 0) {
        ctx.fillStyle = shadeColour(col, 0.66);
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
  iron(ctx: Ctx, width: number, height: number, _rand: Rng) {
    const pen = wrapPainter(ctx, width, height);
    pen.fill("#4a4a58");
    for (let x = 0; x < width; x += 8) {
      pen.rect(x + 2, 0, 1, height, "#8a8a9a");
      pen.rect(x + 5, 0, 1, height, "#2a2a34");
    }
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
        ctx.fillStyle = shadeColour(tier > 0.8 ? "#1e5a48" : "#2a7a5e", shade);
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
  seaRock(ctx: Ctx, width: number, height: number, rand: Rng) {
    PAINT.rock(ctx, width, height, rand);
    const pen = wrapPainter(ctx, width, height);
    for (let y = 44; y < 64; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (rand() < (y - 44) / 22) {
          pen.px(x, y, pick(rand, ["#2e7a66", "#3a8a70", "#26685a"]));
        }
      }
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
        pen.rect(x + 1, y + 1, 14, 6, shadeColour(col, shade));
        pen.rect(x + 1, y + 1, 14, 1, shadeColour(col, shade * 1.18));
        pen.rect(x + 1, y + 6, 14, 1, shadeColour(col, shade * 0.78));
      }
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
        pen.rect(x * 16, y * 16, 16, 1, shadeColour(col, 0.75));
        pen.rect(x * 16, y * 16, 1, 16, shadeColour(col, 0.75));
        if ((x + y) % 2) {
          for (let i = 2; i < 14; i += 3) {
            pen.px(x * 16 + i, y * 16 + i, shadeColour(col, 1.25));
          }
        } else {
          pen.disc(x * 16 + 8, y * 16 + 8, 3, shadeColour(col, 0.78));
        }
      }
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
          shadeColour(col, 1.3)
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
  banner(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // cut out: a crimson banner, gold border, the black tower and the pale moon; swallowtail foot
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const tail = y > 48 && Math.abs(x - 31.5) < (y - 48) * 1.9;
        if (tail) {
          continue;
        }
        const fold = Math.sin((x / width) * Math.PI * 5) * 0.12;
        let col = shadeColour("#d02232", 0.92 + fold);
        if (x < 4 || x > 59 || y < 4) {
          col = shadeColour("#f0c050", 0.9 + fold);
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
  doorLeaf(ctx: Ctx, width: number, height: number, _rand: Rng) {
    // 32x64, cut out: a house door leaf, arched at the top, oak planks and iron straps
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (y < 16 && (x - 15.5) ** 2 / 256 + (y - 16) ** 2 / 256 > 1) {
          continue;
        }
        const plank = Math.floor(x / 5);
        ctx.fillStyle = shadeColour(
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
        ctx.fillStyle = shadeColour(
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
      const angle = (step / 24) * Math.PI * 2;
      ctx.fillRect(
        Math.round(25 + Math.cos(angle) * 3),
        Math.round(44 + Math.sin(angle) * 3),
        1,
        1
      );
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
      pen.rect(x, 0, 1, height, shadeColour("#c89040", shine));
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
      pen.rect(x, 0, 1, height, shadeColour("#ee7a26", shade));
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
        shadeColour(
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
            leaf = shadeColour(col, 1.35);
          } else if (i2 + j > rad * 0.5) {
            leaf = shadeColour(col, 0.72);
          }
          pen.px(cx + i2, cy + j, leaf);
        }
      }
      pen.px(cx - 1, cy - rad + 1, "#6ac08e");
    }
    grain(pen, width, height, rand, ["#5aa87a", "#0e2c26"], 50);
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
        pen.px(x0 + rand() * 32, y0 + rand() * 32, shadeColour(base, 1.25));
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
  blade(ctx: Ctx, width: number, height: number, rand: Rng) {
    // steel: a bright edge, a fuller down the middle
    const pen = wrapPainter(ctx, width, height);
    for (let y = 0; y < height; y += 1) {
      const dist = Math.abs(y - 31.5) / 32;
      let steel = shadeColour("#b8c4d8", 1.05 - dist * 0.3);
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
(PAINT as Partial<typeof PAINT>).window_ = undefined;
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

export function atlasSpec(): AtlasSpec {
  const tiles: AtlasSpec["tiles"] = {};
  // a placeholder rect, read once and cleared so it is split into smaller tiles instead of painted
  const takePlaceholder = (name: string) => {
    const rect = tiles[name];
    if (!rect) {
      throw new Error(`atlasSpec: no placeholder tile ${name}`);
    }
    tiles[name] = undefined;
    return rect;
  };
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
  order.forEach((tileName, i) => {
    tiles[tileName] = [(i % 8) * 64, Math.floor(i / 8) * 64, 64, 64];
  });
  const doorSigns = takePlaceholder("_doorSigns");
  const doorArch = takePlaceholder("_doorArch");
  tiles.doorArch = [doorArch[0], doorArch[1], 32, 64]; // the door alone, see-through round its arch (for stone walls)
  tiles.door = [doorSigns[0], doorSigns[1], 32, 64];
  tiles.signFish = [doorSigns[0] + 32, doorSigns[1], 32, 32];
  tiles.signBread = [doorSigns[0] + 32, doorSigns[1] + 32, 32, 32];
  const small = takePlaceholder("_small");
  tiles.shadow = [small[0], small[1], 32, 32];
  tiles.ball = [small[0] + 32, small[1], 32, 32];
  tiles.ball2 = [small[0], small[1] + 32, 32, 32];
  const lancets = takePlaceholder("_lancets");
  tiles.castleWin = [lancets[0], lancets[1], 32, 64];
  tiles.slit = [lancets[0] + 32, lancets[1], 32, 64];
  const signs2 = takePlaceholder("_signs2");
  const leaves2 = takePlaceholder("_leaves2");
  tiles.doorLeaf = [leaves2[0], leaves2[1], 32, 64];
  tiles.gateLeaf = [leaves2[0] + 32, leaves2[1], 32, 64];
  tiles.signTankard = [signs2[0], signs2[1], 32, 32];
  tiles.signSkull = [signs2[0] + 32, signs2[1], 32, 32];
  tiles.candle = [signs2[0], signs2[1] + 32, 32, 32];
  tiles.ember = [signs2[0] + 32, signs2[1] + 32, 32, 32];

  return { tiles, paint: PAINT, cut: CUT, noQuant: NO_QUANT };
}

// ---------- sky: a band that wraps round the dome; v = 0 is 30 degrees below the horizon, 1 the zenith ----------
// Night over Hollowmere: deep indigo overhead, a bruised violet glow along the horizon, stars, torn clouds
// lit at their edges, a big pale moon where the light comes from, and jagged mountains in the haze.
export const SKY_EL0 = -30,
  SKY_EL1 = 90;
export const FOG_COLOR = "#7a5a9a",
  DAWN_FOG = "#f0c8b0";
const SKY_W = 256,
  SKY_H = 128;
const skyElevRow = (elev: number) =>
  Math.round(SKY_H * (1 - (elev - SKY_EL0) / (SKY_EL1 - SKY_EL0)));

interface SkyColours {
  top: THREE.Color;
  mid: THREE.Color;
  low: THREE.Color;
  glow: THREE.Color;
  fog: THREE.Color;
}

// the sky's colour at row y: indigo overhead down through violet to a glow at the horizon, then fog below it
function skyRowColour(y: number, horizon: number, cols: SkyColours) {
  const { top, mid, low, glow, fog } = cols;
  if (y >= horizon) {
    return fog.clone();
  }
  const t = y / horizon;
  if (t < 0.55) {
    return top.clone().lerp(mid, t / 0.55);
  }
  if (t < 0.9) {
    return mid.clone().lerp(low, (t - 0.55) / 0.35);
  }
  return low.clone().lerp(glow, (t - 0.9) / 0.1);
}

function paintSkyGradient(ctx: Ctx, horizon: number, dawn: boolean) {
  const cols: SkyColours = {
    top: new THREE.Color(dawn ? "#3a78d8" : "#1a2468"),
    mid: new THREE.Color(dawn ? "#86b0f0" : "#4a3a96"),
    low: new THREE.Color(dawn ? "#ffc0a0" : "#c45a8a"),
    glow: new THREE.Color(dawn ? "#fff0b0" : "#ff9a6a"),
    fog: new THREE.Color(dawn ? DAWN_FOG : FOG_COLOR),
  };
  for (let y = 0; y < SKY_H; y += 1) {
    ctx.fillStyle = `#${skyRowColour(y, horizon, cols).getHexString()}`;
    ctx.fillRect(0, y, SKY_W, 1);
  }
}

// stars, thicker toward the zenith
function paintSkyStars(ctx: Ctx, rand: Rng, horizon: number, dawn: boolean) {
  for (let i = 0; i < (dawn ? 0 : 260); i += 1) {
    const y = Math.floor(rand() ** 1.6 * (horizon - 10)),
      x = Math.floor(rand() * SKY_W);
    ctx.fillStyle = pick(rand, ["#ffffff", "#c8d4ff", "#8a96c8", "#6a76a8"]);
    ctx.fillRect(x, y, 1, 1);
  }
}

// the moon's face colour at an offset (x, y) from its centre
function moonFaceColour(x: number, y: number, dist: number, dawn: boolean) {
  const crater =
    !dawn &&
    (Math.sin(x * 1.7 + y * 2.3) > 0.6 || Math.hypot(x + 2, y * 1.6 - 1) < 2.2);
  if (crater) {
    return "#d8dcf0";
  }
  if (dist < 6) {
    return "#ffffff";
  }
  return dawn ? "#fff4b0" : "#eef0ff";
}

function moonHaloColour(dist: number, dawn: boolean) {
  if (dawn) {
    return dist < 11 ? "rgba(255,240,170,0.6)" : "rgba(255,220,150,0.3)";
  }
  return dist < 11 ? "rgba(220,225,255,0.45)" : "rgba(180,190,255,0.22)";
}

// the moon, where the light comes from
function paintSkyMoon(ctx: Ctx, moonDir: THREE.Vector3, dawn: boolean) {
  const azimuth = Math.atan2(moonDir.z, moonDir.x),
    moonEl = (Math.asin(moonDir.y / moonDir.length()) * 180) / Math.PI;
  const moonX = ((((azimuth / (Math.PI * 2)) % 1) + 1) % 1) * SKY_W,
    moonY = skyElevRow(moonEl);
  for (let y = -16; y <= 16; y += 1) {
    for (let x = -16; x <= 16; x += 1) {
      const dist = Math.hypot(x, y * 1.6),
        skyX = ((Math.round(moonX + x) % SKY_W) + SKY_W) % SKY_W,
        skyY = moonY + y;
      if (dist < 8) {
        ctx.fillStyle = moonFaceColour(x, y, dist, dawn);
        ctx.fillRect(skyX, skyY, 1, 1);
      } else if (dist < 16 && ((x + y) % 2 === 0 || dist < 11)) {
        ctx.fillStyle = moonHaloColour(dist, dawn);
        ctx.fillRect(skyX, skyY, 1, 1);
      }
    }
  }
}

// a cloud pixel: pale on top, dark underneath
function cloudColour(j: number, rad: number, dawn: boolean) {
  if (dawn) {
    if (j < -rad * 0.6) {
      return "#ffffff";
    }
    return j < -1 ? "#ffe0d0" : "#f0b0a8";
  }
  if (j < -rad * 0.6) {
    return "#e8a0c0";
  }
  return j < -1 ? "#7a5aa0" : "#5a4686";
}

// a puff of cloud: rows of pixels in a flattened ellipse
function cloudPuff(ctx: Ctx, x: number, y: number, rad: number, dawn: boolean) {
  for (let j = -Math.ceil(rad); j <= 0; j += 1) {
    for (let k = -Math.ceil(rad * 1.8); k <= Math.ceil(rad * 1.8); k += 1) {
      if ((k / 1.8) ** 2 + j * j <= rad * rad) {
        ctx.fillStyle = cloudColour(j, rad, dawn);
        ctx.fillRect(
          ((Math.round(x + k) % SKY_W) + SKY_W) % SKY_W,
          Math.round(y + j),
          1,
          1
        );
      }
    }
  }
}

// torn clouds: dark bodies, moonlit rims
function paintCloud(
  ctx: Ctx,
  rand: Rng,
  cx: number,
  cy: number,
  spread: number,
  dawn: boolean
) {
  for (let i = 0; i < spread * 1.6; i += 1) {
    const x = cx + (rand() - 0.5) * spread,
      rad = 1.5 + rand() * 2.6 * (1 - Math.abs(x - cx) / spread),
      y = cy - rand() * rad * 0.6;
    cloudPuff(ctx, x, y, rad, dawn);
  }
}

// jagged mountains in the haze, two ranges
function paintSkyMountains(
  ctx: Ctx,
  rand: Rng,
  horizon: number,
  dawn: boolean
) {
  const ranges: [number, string, number][] = dawn
    ? [
        [0, "#a890c0", 12],
        [1, "#7a6aa0", 7],
      ]
    : [
        [0, "#6a4a8a", 12],
        [1, "#4a3670", 7],
      ];
  for (const [layer, col, hmax] of ranges) {
    let hgt = 3;
    for (let x = 0; x < SKY_W; x += 1) {
      hgt += (rand() - 0.5) * 2.2 + (x % 23 === 0 ? (rand() - 0.3) * 6 : 0);
      hgt = Math.max(1, Math.min(hmax, hgt));
      const ridgeHeight = Math.round(
        hgt * (0.7 + 0.3 * Math.sin(x * 0.11 + layer * 2))
      );
      ctx.fillStyle = col;
      ctx.fillRect(x, horizon - ridgeHeight, 1, ridgeHeight + 1);
      if (layer === 0 && rand() < 0.3) {
        ctx.fillStyle = "#9a70b0";
        ctx.fillRect(x, horizon - ridgeHeight, 1, 1);
      }
    }
  }
}

export function makeSky(moonDir: THREE.Vector3, dawn = false) {
  const width = SKY_W,
    height = SKY_H;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx === null) {
    throw new Error("makeSky: no 2d context");
  }
  const rand = rng(77);
  const horizon = skyElevRow(0);
  paintSkyGradient(ctx, horizon, dawn);
  paintSkyStars(ctx, rand, horizon, dawn);
  paintSkyMoon(ctx, moonDir, dawn);
  for (let i = 0; i < 6; i += 1) {
    paintCloud(
      ctx,
      rand,
      rand() * width,
      horizon - 6 - rand() * 20,
      10 + rand() * 16,
      dawn
    );
  }
  for (let i = 0; i < 3; i += 1) {
    paintCloud(
      ctx,
      rand,
      rand() * width,
      horizon - 32 - rand() * 20,
      8 + rand() * 10,
      dawn
    );
  }
  paintSkyMountains(ctx, rand, horizon, dawn);
  ps1Texture(ctx, width, height, { colors: 32, mottle: 0, dither: 12 });
  const tex = texFromCanvas(canvas, true);
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// the rune circle: violet-magenta lines inked over a dark indigo outline, so
// it reads on the pale paving. A registered sprite (main.ts binds it to the
// plaza decal; tools/bake-textures.ts files it as a PNG).
export function paintRune(ctx: Ctx) {
  const draw = (col: string, lineWidth: number, grow: number) => {
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = lineWidth;
    for (const radius of [60, 52, 30]) {
      ctx.beginPath();
      ctx.arc(64, 64, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    for (let k = 0; k <= 8; k += 1) {
      const angle = (k * Math.PI * 2 * 3) / 8 - Math.PI / 2;
      const x = 64 + Math.cos(angle) * 52,
        y = 64 + Math.sin(angle) * 52;
      if (k === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    for (let k = 0; k < 16; k += 1) {
      const angle = (k / 16) * Math.PI * 2,
        x = 64 + Math.cos(angle) * 56,
        y = 64 + Math.sin(angle) * 56;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillRect(-1 - grow, -3 - grow, 2 + 2 * grow, 6 + 2 * grow);
      if (k % 2) {
        ctx.fillRect(-3 - grow, -1 - grow, 6 + 2 * grow, 2 + 2 * grow);
      } else {
        ctx.fillRect(-3 - grow, 1 - grow, 4 + 2 * grow, 2 + 2 * grow);
      }
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(64, 64, 8 + grow, 0, Math.PI * 2);
    ctx.fill();
  };
  draw("#1c0848", 5.5, 1.5);
  draw("#d860ff", 2.5, 0);
}
defineSprite("rune", 128, 128, paintRune);
