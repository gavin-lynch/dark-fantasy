// The marks code-painted tiles keep making with a pen: grain (picked-colour
// pixels), specks (one colour), blotches (picked-colour discs) and a bevelled
// block. The rng is the caller's, and each mark draws from it in a fixed
// order (x, y, then radius, then the pick), so a page painted through these
// is the page painted by hand.
import { pick } from "@df/core/math/random.ts";
import type { Rng } from "@df/core/math/random.ts";
import { shadeRgb } from "./paint.ts";
import type { Pen } from "./pen.ts";

/** count pixels scattered over the tile, each a colour picked from cols */
export function grain(
  pen: Pen,
  width: number,
  height: number,
  rand: Rng,
  cols: string[],
  count: number
) {
  for (let i = 0; i < count; i += 1) {
    pen.px(rand() * width, rand() * height, pick(rand, cols));
  }
}

/** count one-colour pixels scattered over the box at (x0, y0), width by height */
export function speckle(
  pen: Pen,
  rand: Rng,
  col: string,
  count: number,
  width: number,
  height: number,
  x0 = 0,
  y0 = 0
) {
  for (let i = 0; i < count; i += 1) {
    pen.px(x0 + rand() * width, y0 + rand() * height, col);
  }
}

/** count discs scattered over the tile, radius r0 to r0 + rSpan, each a colour picked from cols */
export function blotches(
  pen: Pen,
  width: number,
  height: number,
  rand: Rng,
  cols: string[],
  count: number,
  r0: number,
  rSpan: number
) {
  for (let i = 0; i < count; i += 1) {
    pen.disc(
      rand() * width,
      rand() * height,
      r0 + rand() * rSpan,
      pick(rand, cols)
    );
  }
}

/** the shade factors of a bevelled block's one-pixel edges (an edge left out is not drawn), and of its face */
export interface Bevel {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  /** the face's own shade; the edges are shaded relative to it */
  base?: number;
}

/** a block at whole-pixel (x, y) with lit and shadowed edges, drawn face, top, bottom, left, right */
export function bevel(
  pen: Pen,
  x: number,
  y: number,
  width: number,
  height: number,
  col: string,
  edges: Bevel
) {
  const { base } = edges;
  const shade = (k: number) => shadeRgb(col, base === undefined ? k : base * k);
  pen.rect(x, y, width, height, base === undefined ? col : shadeRgb(col, base));
  if (edges.top !== undefined) {
    pen.rect(x, y, width, 1, shade(edges.top));
  }
  if (edges.bottom !== undefined) {
    pen.rect(x, y + height - 1, width, 1, shade(edges.bottom));
  }
  if (edges.left !== undefined) {
    pen.rect(x, y, 1, height, shade(edges.left));
  }
  if (edges.right !== undefined) {
    pen.rect(x + width - 1, y, 1, height, shade(edges.right));
  }
}
