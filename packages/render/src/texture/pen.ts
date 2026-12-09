// Pixel pens for code-painted textures: a wrapping pen whose strokes come back round the tile
// edges (so tiles repeat without a seam), and a plain rectangle painter snapped to whole pixels.

/** the two canvas calls a pen needs */
export type PixelCtx = Pick<CanvasRenderingContext2D, "fillStyle" | "fillRect">;

export function wrapPainter(ctx: PixelCtx, width: number, height: number) {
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
  (ctx: PixelCtx): Painter =>
  (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(x),
      Math.round(y),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h))
    );
  };
