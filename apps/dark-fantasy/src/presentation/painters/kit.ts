// The tile painters' kit: a pen whose strokes wrap round the tile edges so tiles repeat without a
// seam, grain, branches, and the slate, rock lump, castle block, lancet, glass and smoke motifs
// several tiles share.
import { shadeRgb } from "@df/render/texture/paint.ts";
import { pick } from "@df/core/math/random.ts";
import type { Rng } from "@df/core/math/random.ts";

export type Ctx = CanvasRenderingContext2D;

// ---------- painting helpers ----------
export function wrapPainter(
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
export type Pen = ReturnType<typeof wrapPainter>;
// a plain (non-wrapping) rectangle painter, snapped to whole pixels and never thinner than one
export type Painter = (
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) => void;
export const snapPainter =
  (ctx: Pick<Ctx, "fillStyle" | "fillRect">): Painter =>
  (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(x),
      Math.round(y),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h))
    );
  };

// ---------- the tile painters (64x64 unless noted) ----------
// Hollowmere at dusk: cool, weathered stone and timber, moorland grass, slate roofs, black water; warm colour
// only where there is fire (windows, lanterns, braziers). Kept in the mid-tones so the night still reads.
export const grain = (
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
export function branch(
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
export const inLancet = (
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
      pen.px(x + i, y + j, shadeRgb(col, slateShade(i, j)));
    }
  }
}

export function slate(
  ctx: Ctx,
  width: number,
  height: number,
  rand: Rng,
  cols: string[]
) {
  // overlapping rows of slates or tiles, a little moss
  const pen = wrapPainter(ctx, width, height);
  pen.fill(shadeRgb(cols[0], 0.4));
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
    return shadeRgb(col, 0.74);
  }
  if (lit > 0.45) {
    return shadeRgb(col, 1.22);
  }
  return lit < -0.45 ? shadeRgb(col, 0.84) : col;
}

export function paintRockLump(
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

export function paintCastleBlock(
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
        shadeRgb(col, shade * (0.94 + 0.06 * Math.sin((x + i) * 0.9 + j)))
      );
    }
  }
}

// a rain streak down a block (now and then)
export function castleStreak(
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
      pen.px(streakX, y + j, shadeRgb(col, 0.8));
    }
  }
}

// the rug's diamond medallion: rings out from the middle
export function medallionPixel(pen: Pen, x: number, y: number) {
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
export function castleWinPixel(pen: Pen, x: number, y: number) {
  if (inLancet(x, y, 16, 6, 8, 56)) {
    const dist = Math.abs(x - 16) / 8 + Math.abs(y - 36) / 40;
    pen.px(
      x,
      y,
      x === 16 || y === 30
        ? "#2a1a10"
        : shadeRgb(dist < 0.5 ? "#ffb050" : "#e8602a", 1.1 - dist * 0.4)
    );
  } else if (inLancet(x, y, 16, 3, 11, 58)) {
    pen.px(x, y, y > 56 ? "#6a6872" : "#3a3842");
  }
}

// one pixel of the stained-glass rose window: rings of coloured petals between lead lines
export function glassPixel(pen: Pen, x: number, y: number) {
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
  pen.px(x, y, lead ? "#16101a" : shadeRgb(col, 1.1 - dist / 60));
}

const SMOKE_BLOBS = [
  [0, 0, 1],
  [-0.55, 0.25, 0.7],
  [0.55, 0.2, 0.75],
  [0, -0.45, 0.7],
  [-0.3, -0.3, 0.55],
];

// which shade (0 light .. 3 dark) one pixel of a smoke frame f gets, or null where there is no smoke
export function smokeShade(
  frame: number,
  x: number,
  y: number,
  puffRadius: number
) {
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
