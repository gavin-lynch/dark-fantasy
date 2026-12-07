// The PNG writer's contract: a file that round-trips byte-exactly, indexed
// when the colours fit a CLUT and truecolour when they don't, and decodable
// by the real world — Chrome's decode is proven by the bake tool's identity
// check; here a minimal decoder proves our own writer is honest.
import { describe, expect, test } from "bun:test";
import { crc32, inflateSync } from "node:zlib";
import { encodePng } from "../../src/psx/adapters/png.ts";

function pixels(rgba: number[][], rows: number[]): Uint8Array {
  const out: number[] = [];
  for (const i of rows) {
    out.push(...rgba[i]);
  }
  return Uint8Array.from(out);
}

// the smallest honest PNG reader: chunks, CRCs, IHDR/PLTE/tRNS/IDAT,
// filter 0 only (all this writer emits)
function decode(png: Uint8Array): {
  w: number;
  h: number;
  ctype: number;
  plte: number[][];
  trns: number[];
  indices: number[];
  rgba: number[];
} {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let offset = 8; // past the signature
  let width = 0;
  let height = 0;
  let ctype = 0;
  let plte: number[][] = [];
  const trns: number[] = [];
  const idat: number[] = [];
  while (offset < png.length) {
    const len = view.getUint32(offset);
    const type = String.fromCharCode(
      png[offset + 4],
      png[offset + 5],
      png[offset + 6],
      png[offset + 7]
    );
    const body = png.subarray(offset + 8, offset + 8 + len);
    const want = view.getUint32(offset + 8 + len);
    if (crc32(png.subarray(offset + 4, offset + 8 + len)) !== want) {
      throw new Error(`png: bad CRC on ${type}`);
    }
    if (type === "IHDR") {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      ctype = png[offset + 8 + 9]; // after width(4), height(4), depth(1)
    } else if (type === "PLTE") {
      plte = [];
      for (let i = 0; i < body.length; i += 3) {
        plte.push([body[i], body[i + 1], body[i + 2], 255]);
      }
    } else if (type === "tRNS") {
      for (let i = 0; i < body.length; i += 1) {
        plte[i][3] = body[i];
        trns.push(body[i]);
      }
    } else if (type === "IDAT") {
      idat.push(...body);
    }
    offset += 12 + len;
  }
  const bpp = ctype === 3 ? 1 : 4;
  const raw = new Uint8Array(inflateSync(Uint8Array.from(idat)));
  const indices: number[] = [];
  const rgba: number[] = [];
  for (let y = 0; y < height; y += 1) {
    const line = y * (1 + width * bpp);
    if (raw[line] !== 0) {
      throw new Error(`png: unexpected filter ${raw[line]} on row ${y}`);
    }
    for (let x = 0; x < width; x += 1) {
      if (ctype === 3) {
        const paletteIndex = raw[line + 1 + x];
        indices.push(paletteIndex);
        rgba.push(...plte[paletteIndex]);
      } else {
        const pixelAt = line + 1 + x * 4;
        rgba.push(
          raw[pixelAt],
          raw[pixelAt + 1],
          raw[pixelAt + 2],
          raw[pixelAt + 3]
        );
      }
    }
  }
  return { w: width, h: height, ctype, plte, trns, indices, rgba };
}

const RED = [224, 32, 32, 255];
const GREEN = [32, 224, 32, 255];
const CLEAR = [0, 0, 0, 0];

describe("png writer", () => {
  test("indexed round-trip: exact pixels, palette, indices", () => {
    const rgba = pixels([RED, GREEN, CLEAR], [0, 1, 2, 0]); // 2x2
    const { png, mode, colors } = encodePng(2, 2, rgba);
    expect(mode).toBe("indexed");
    expect(colors).toBe(3);
    const decoded = decode(png);
    expect([decoded.w, decoded.h, decoded.ctype]).toEqual([2, 2, 3]);
    expect(decoded.indices).toEqual([0, 1, 2, 0]);
    expect(Array.from(decoded.rgba)).toEqual(Array.from(rgba));
    // transparency rode tRNS, not the RGB
    expect(decoded.trns).toEqual([255, 255, 0]);
  });

  test("truecolour past 256 colours, still byte-exact", () => {
    const width = 17;
    const height = 16; // 272 distinct colours
    const rgba = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      rgba[i * 4] = i % 256;
      rgba[i * 4 + 1] = i < 256 ? 0 : 10;
      rgba[i * 4 + 2] = 77;
      rgba[i * 4 + 3] = 255;
    }
    const { png, mode } = encodePng(width, height, rgba);
    expect(mode).toBe("truecolor");
    const decoded = decode(png);
    expect([decoded.w, decoded.h, decoded.ctype]).toEqual([width, height, 6]);
    expect(Array.from(decoded.rgba)).toEqual(Array.from(rgba));
  });

  test("the CLUT case is smaller than truecolour", () => {
    // a 64x64 tile of 16 colours: indices beat RGBA
    const size = 64;
    const pal: number[][] = [];
    for (let k = 0; k < 16; k += 1) {
      pal.push([k * 16, 255 - k * 16, (k * 97) % 256, 255]);
    }
    const rows: number[] = [];
    for (let i = 0; i < size * size; i += 1) {
      rows.push(i % 16);
    }
    const rgba = pixels(pal, rows);
    const { png, mode, colors } = encodePng(size, size, rgba);
    expect(mode).toBe("indexed");
    expect(colors).toBe(16);
    expect(png.length).toBeLessThan(size * size * 4); // deflate + 1 byte per px
    expect(Array.from(decode(png).rgba)).toEqual(Array.from(rgba));
  });

  test("deterministic: the same pixels, byte for byte the same file", () => {
    const rgba = pixels([RED, GREEN, CLEAR], [2, 0, 1, 2, 2, 0]);
    const a = encodePng(3, 2, rgba).png;
    const b = encodePng(3, 2, rgba).png;
    expect(a).toEqual(b);
  });

  test("a wrong byte count is refused, not encoded", () => {
    expect(() =>
      encodePng(2, 2, Uint8Array.from(new Array(7).fill(0)))
    ).toThrow(/expected 16 bytes/);
  });
});
