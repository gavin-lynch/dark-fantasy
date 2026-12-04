// CLUT authoring: a canvas drawing turned into a PS1 texture — the port of
// the game's ps1Texture (src/engine/ps1.ts, same repo, same author), kept
// bit-exact on purpose: the mottle noise is seed-driven, so a re-authored
// generator would re-seed every texture in the game and the day the game
// demo flips onto lopoly would diff. Median-cut to a 4-bit CLUT (16 colours)
// on the 15-bit grid, a soft painted mottle first, 4x4 ordered dither on the
// way down, alpha cut to on/off. The GPU-side dither-before-cut is the blit
// pass's job (shaders.ts); this bakes the *texture's* palette at author time.
import { or32, shr32, u32, xor32 } from "./bits.ts";

/** The game's seeded generator (uint32 stream): same seed, same noise. */
export function rng(seed: number): () => number {
  let a = u32(seed);
  return () => {
    a = u32(a + 0x6d_2b_79_f5);
    let t = Math.imul(xor32(a, shr32(a, 15)), or32(1, a));
    t = xor32(t, t + Math.imul(xor32(t, shr32(t, 7)), or32(61, t)));
    return u32(xor32(t, shr32(t, 14))) / 4_294_967_296;
  };
}

// the PS1's own 4x4 ordered-dither table, as in the blit shader's GLSL twin
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// a soft painted mottle: two layers of smooth value noise nudge each
// pixel's brightness — flat vector art ages into something painted by hand
interface MottleLayer {
  cx: number;
  cy: number;
  L: Float32Array;
  wt: number;
}

function mottleLayer(
  r: () => number,
  w: number,
  h: number,
  cx: number,
  wt: number
): MottleLayer {
  const cy = Math.max(1, Math.round((cx * h) / w));
  const L = new Float32Array(cx * cy);
  for (let i = 0; i < L.length; i += 1) {
    L[i] = r() * 2 - 1;
  }
  return { cx, cy, L, wt };
}

const smoothStep = (t: number) => t * t * (3 - 2 * t);

function mottleNoise(
  { cx, cy, L, wt }: MottleLayer,
  x: number,
  y: number,
  w: number,
  h: number
): number {
  const fx = ((x + 0.5) / w) * cx,
    fy = ((y + 0.5) / h) * cy,
    xi = Math.floor(fx),
    yi = Math.floor(fy),
    tx = smoothStep(fx - xi),
    ty = smoothStep(fy - yi);
  const sample = (si: number, sj: number) =>
    L[((sj + cy) % cy) * cx + ((si + cx) % cx)];
  return (
    wt *
    ((sample(xi, yi) * (1 - tx) + sample(xi + 1, yi) * tx) * (1 - ty) +
      (sample(xi, yi + 1) * (1 - tx) + sample(xi + 1, yi + 1) * tx) * ty)
  );
}

type Pixels = Uint8ClampedArray;

function applyMottle(
  d: Pixels,
  w: number,
  h: number,
  mottle: number,
  seed: number
) {
  const r = rng(seed * 977 + w * 31 + h);
  const layers = [
    mottleLayer(r, w, h, Math.max(2, Math.floor(w / 8)), 1),
    mottleLayer(r, w, h, Math.max(2, Math.floor(w / 4)), 0.45),
  ];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let n = 0;
      for (const layer of layers) {
        n += mottleNoise(layer, x, y, w, h);
      }
      const k = 1 + (n * mottle) / 1.45,
        i = (y * w + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        d[i + c] = Math.max(0, Math.min(255, d[i + c] * k));
      }
    }
  }
}

// the widest colour channel of a box of pixels: { c: channel, range }
function widestChannel(box: number[][]): { c: number; range: number } {
  let best = { c: 0, range: -1 };
  for (let c = 0; c < 3; c += 1) {
    let lo = 255,
      hi = 0;
    for (const p of box) {
      lo = Math.min(lo, p[c]);
      hi = Math.max(hi, p[c]);
    }
    if (hi - lo > best.range) {
      best = { c, range: hi - lo };
    }
  }
  return best;
}

// median cut: split the box with the widest colour spread (false when
// nothing is left to split)
function medianCutStep(boxes: number[][][]): boolean {
  let bi = -1,
    br = -1,
    bc = 0;
  boxes.forEach((box, biIdx) => {
    if (box.length < 2) {
      return;
    }
    const { c, range } = widestChannel(box);
    if (range > br) {
      br = range;
      bi = biIdx;
      bc = c;
    }
  });
  if (bi < 0 || br <= 0) {
    return false;
  }
  const b = boxes[bi].sort((p, q) => p[bc] - q[bc]),
    m = Math.floor(b.length / 2);
  boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
  return true;
}

// a palette of at most `colors` entries for the opaque pixels, or null when
// there are few enough already (the 15-bit cut alone will do)
function buildPalette(d: Pixels, colors: number): number[][] | null {
  const px: number[][] = [];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 127) {
      px.push([d[i], d[i + 1], d[i + 2]]);
    }
  }
  const seen = new Set(px.map((p) => p[0] * 65_536 + p[1] * 256 + p[2]));
  if (seen.size <= colors) {
    return null;
  }
  const boxes = [px];
  while (boxes.length < colors) {
    if (!medianCutStep(boxes)) {
      break;
    }
  }
  return boxes.map((b) =>
    [0, 1, 2].map((c) =>
      Math.min(
        248,
        Math.round(b.reduce((a, p) => a + p[c], 0) / b.length / 8) * 8
      )
    )
  );
}

// the nearest palette entry (weighted like the eye) to a colour
function nearestPalette(pal: number[][], r0: number, g0: number, b0: number) {
  let best = 0,
    bd = Number.POSITIVE_INFINITY;
  for (let k = 0; k < pal.length; k += 1) {
    const p = pal[k],
      e =
        (p[0] - r0) ** 2 * 0.3 +
        (p[1] - g0) ** 2 * 0.59 +
        (p[2] - b0) ** 2 * 0.11;
    if (e < bd) {
      bd = e;
      best = k;
    }
  }
  return best;
}

function quantizePixel(
  d: Pixels,
  i: number,
  x: number,
  y: number,
  pal: number[][] | null,
  dither: number
) {
  if (d[i + 3] <= 127) {
    return;
  }
  if (!pal) {
    for (let c = 0; c < 3; c += 1) {
      d[i + c] = Math.min(248, Math.round(d[i + c] / 8) * 8);
    }
    return;
  }
  const t = (BAYER4[(y % 4) * 4 + (x % 4)] / 15 - 0.5) * dither;
  const best = nearestPalette(pal, d[i] + t, d[i + 1] + t, d[i + 2] + t);
  d[i] = pal[best][0];
  d[i + 1] = pal[best][1];
  d[i + 2] = pal[best][2];
}

export interface Ps1TextureOptions {
  /** CLUT entries (0 keeps the 15-bit cut alone; a 4-bit page is 16) */
  colors?: number;
  /** painted-noise strength (0 disables) */
  mottle?: number;
  /** mottle noise seed — same seed, same texture */
  seed?: number;
  /** ordered-dither strength applied before the palette pick */
  dither?: number;
  /** window of pixels to cut (an atlas page inside a bigger canvas) */
  x0?: number;
  y0?: number;
}

/** Cut a canvas region to PS1 colour, in place: alpha on/off, mottle,
 * median-cut CLUT on the 15-bit grid, 4x4 ordered dither on the way down. */
export function ps1Texture(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  {
    colors = 16,
    mottle = 0.06,
    seed = 7,
    dither = 10,
    x0 = 0,
    y0 = 0,
  }: Ps1TextureOptions = {}
) {
  const id = g.getImageData(x0, y0, w, h),
    d = id.data as Pixels;
  for (let i = 3; i < d.length; i += 4) {
    d[i] = d[i] > 127 ? 255 : 0;
  }
  if (mottle > 0) {
    applyMottle(d, w, h, mottle, seed);
  }
  if (colors > 0) {
    const pal = buildPalette(d, colors);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        quantizePixel(d, (y * w + x) * 4, x, y, pal, dither);
      }
    }
  }
  g.putImageData(id, x0, y0);
}
