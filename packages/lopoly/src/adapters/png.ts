// A small PNG writer for the bake tools: RGBA bytes in, a real PNG file out.
// When the pixels fit a 256-colour palette — which they do whenever the CLUT
// did its work — the file is written INDEXED (colour type 3): the palette is
// the CLUT, the pixels are its indices, and the file says what it is. More
// than 256 distinct colours (a whole atlas of per-tile CLUTs, say) falls back
// to truecolour RGBA; the pixels stay byte-exact either way, which is what
// the bake's identity check demands.
//
// No bitwise operators, per the house rule (see bits.ts): the CRC is zlib's
// own — the same polynomial PNG specifies — and every "shift" here is a byte
// of a number we can hold exactly in a double, so it is plain multiplication.
//
// Not in the barrel: this is a bun-side tool (node:zlib), like gui.ts is a
// peer entry (lil-gui). Browser code imports neither through index.ts.
import { crc32, deflateSync } from "node:zlib";

export type PngMode = "indexed" | "truecolor";
export interface PngResult {
  png: Uint8Array;
  mode: PngMode;
  /** distinct colours; the palette size when indexed */
  colors: number;
}

// ---------- big-endian byte packing of a uint32 (fits a double exactly) ----------
function u32bytes(n: number): number[] {
  return [
    Math.floor(n / 16_777_216) % 256,
    Math.floor(n / 65_536) % 256,
    Math.floor(n / 256) % 256,
    n % 256,
  ];
}

// ---------- chunk assembly ----------
function chunk(type: string, body: Uint8Array | number[]): Uint8Array {
  const data = Uint8Array.from(body);
  const out = new Uint8Array(12 + data.length);
  out.set(Uint8Array.from(u32bytes(data.length)), 0);
  for (let i = 0; i < 4; i += 1) {
    out[4 + i] = type.charCodeAt(i);
  }
  out.set(data, 8);
  const crc = u32bytes(crc32(out.subarray(4, 8 + data.length)));
  out.set(Uint8Array.from(crc), 8 + data.length);
  return out;
}

function ihdr(w: number, h: number, depth: number, ctype: number): Uint8Array {
  return chunk("IHDR", [
    ...u32bytes(w),
    ...u32bytes(h),
    depth,
    ctype,
    0, // compression: deflate
    0, // filter: the standard one
    0, // interlace: none
  ]);
}

// ---------- palette ----------
// the RGBA quadruple as one number: four bytes, base 256. No bitwise ops —
// the largest key is 2^32-1, which a double holds exactly.
function key4(r: number, g: number, b: number, a: number): number {
  return r * 16_777_216 + g * 65_536 + b * 256 + a;
}

function unkey4(k: number): [number, number, number, number] {
  const a = k % 256;
  const rest = Math.floor(k / 256);
  const b = rest % 256;
  const rest2 = Math.floor(rest / 256);
  const g = rest2 % 256;
  const r = Math.floor(rest2 / 256);
  return [r, g, b, a];
}

// first-seen order, so the same pixels always give the same file
function paletteOf(rgba: Uint8Array): Map<number, number> | null {
  const pal = new Map<number, number>();
  for (let i = 0; i < rgba.length; i += 4) {
    const k = key4(rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]);
    if (!pal.has(k)) {
      if (pal.size >= 256) {
        return null; // more distinct colours than a CLUT can hold
      }
      pal.set(k, pal.size);
    }
  }
  return pal;
}

// ---------- scanlines: filter 0 (None) on every row ----------
function scanlines(
  rows: Uint8Array,
  height: number,
  rowBytes: number
): Uint8Array {
  const out = new Uint8Array(height * (rowBytes + 1));
  for (let y = 0; y < height; y += 1) {
    const at = y * (rowBytes + 1);
    out[at] = 0;
    out.set(rows.subarray(y * rowBytes, (y + 1) * rowBytes), at + 1);
  }
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const SIGNATURE = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

// ---------- the encoders ----------
function encodeIndexed(
  w: number,
  h: number,
  rgba: Uint8Array,
  pal: Map<number, number>
): Uint8Array {
  const plte: number[] = [];
  const trns: number[] = [];
  let anyTransparency = false;
  for (const [k] of pal) {
    const [r, g, b, a] = unkey4(k);
    plte.push(r, g, b);
    trns.push(a);
    if (a !== 255) {
      anyTransparency = true;
    }
  }
  const idx = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p += 1) {
    const i = p * 4;
    idx[p] = pal.get(
      key4(rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3])
    ) as number;
  }
  const parts = [SIGNATURE, ihdr(w, h, 8, 3), chunk("PLTE", plte)];
  if (anyTransparency) {
    parts.push(chunk("tRNS", trns));
  }
  parts.push(
    chunk("IDAT", deflateSync(scanlines(idx, h, w))),
    chunk("IEND", [])
  );
  return concat(parts);
}

function encodeTrue(w: number, h: number, rgba: Uint8Array): Uint8Array {
  return concat([
    SIGNATURE,
    ihdr(w, h, 8, 6), // truecolour + alpha
    chunk("IDAT", deflateSync(scanlines(rgba, h, w * 4))),
    chunk("IEND", []),
  ]);
}

/** RGBA bytes (4 per pixel, row-major) -> a PNG file. Indexed when the
 * colours fit a CLUT, truecolour when they do not; pixels are exact both
 * ways. */
export function encodePng(w: number, h: number, rgba: Uint8Array): PngResult {
  if (rgba.length !== w * h * 4) {
    throw new Error(`png: expected ${w * h * 4} bytes, got ${rgba.length}`);
  }
  const pal = paletteOf(rgba);
  if (pal) {
    return {
      png: encodeIndexed(w, h, rgba, pal),
      mode: "indexed",
      colors: pal.size,
    };
  }
  return { png: encodeTrue(w, h, rgba), mode: "truecolor", colors: -1 };
}
