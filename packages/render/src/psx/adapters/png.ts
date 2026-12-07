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
function u32bytes(value: number): number[] {
  return [
    Math.floor(value / 16_777_216) % 256,
    Math.floor(value / 65_536) % 256,
    Math.floor(value / 256) % 256,
    value % 256,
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

function ihdr(
  width: number,
  height: number,
  depth: number,
  ctype: number
): Uint8Array {
  return chunk("IHDR", [
    ...u32bytes(width),
    ...u32bytes(height),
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

function unkey4(packed: number): [number, number, number, number] {
  const a = packed % 256;
  const rest = Math.floor(packed / 256);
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
    const packed = key4(rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]);
    if (!pal.has(packed)) {
      if (pal.size >= 256) {
        return null; // more distinct colours than a CLUT can hold
      }
      pal.set(packed, pal.size);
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
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const SIGNATURE = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

// ---------- the encoders ----------
function encodeIndexed(
  width: number,
  height: number,
  rgba: Uint8Array,
  pal: Map<number, number>
): Uint8Array {
  const plte: number[] = [];
  const trns: number[] = [];
  let anyTransparency = false;
  for (const [packed] of pal) {
    const [r, g, b, a] = unkey4(packed);
    plte.push(r, g, b);
    trns.push(a);
    if (a !== 255) {
      anyTransparency = true;
    }
  }
  const idx = new Uint8Array(width * height);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const offset = pixel * 4;
    idx[pixel] = pal.get(
      key4(rgba[offset], rgba[offset + 1], rgba[offset + 2], rgba[offset + 3])
    ) as number;
  }
  const parts = [SIGNATURE, ihdr(width, height, 8, 3), chunk("PLTE", plte)];
  if (anyTransparency) {
    parts.push(chunk("tRNS", trns));
  }
  parts.push(
    chunk("IDAT", deflateSync(scanlines(idx, height, width))),
    chunk("IEND", [])
  );
  return concat(parts);
}

function encodeTrue(
  width: number,
  height: number,
  rgba: Uint8Array
): Uint8Array {
  return concat([
    SIGNATURE,
    ihdr(width, height, 8, 6), // truecolour + alpha
    chunk("IDAT", deflateSync(scanlines(rgba, height, width * 4))),
    chunk("IEND", []),
  ]);
}

/** RGBA bytes (4 per pixel, row-major) -> a PNG file. Indexed when the
 * colours fit a CLUT, truecolour when they do not; pixels are exact both
 * ways. */
export function encodePng(
  width: number,
  height: number,
  rgba: Uint8Array
): PngResult {
  if (rgba.length !== width * height * 4) {
    throw new Error(
      `png: expected ${width * height * 4} bytes, got ${rgba.length}`
    );
  }
  const pal = paletteOf(rgba);
  if (pal) {
    return {
      png: encodeIndexed(width, height, rgba, pal),
      mode: "indexed",
      colors: pal.size,
    };
  }
  return {
    png: encodeTrue(width, height, rgba),
    mode: "truecolor",
    colors: -1,
  };
}
