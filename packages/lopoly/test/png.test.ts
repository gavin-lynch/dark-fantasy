// The PNG writer's contract: a file that round-trips byte-exactly, indexed
// when the colours fit a CLUT and truecolour when they don't, and decodable
// by the real world — Chrome's decode is proven by the bake tool's identity
// check; here a minimal decoder proves our own writer is honest.
import { describe, expect, test } from "bun:test";
import { crc32, inflateSync } from "node:zlib";
import { encodePng } from "../src/adapters/png.ts";

function px(rgba: number[][], rows: number[]): Uint8Array {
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
  let at = 8; // past the signature
  let w = 0;
  let h = 0;
  let ctype = 0;
  let plte: number[][] = [];
  const trns: number[] = [];
  const idat: number[] = [];
  while (at < png.length) {
    const len = view.getUint32(at);
    const type = String.fromCharCode(
      png[at + 4],
      png[at + 5],
      png[at + 6],
      png[at + 7]
    );
    const body = png.subarray(at + 8, at + 8 + len);
    const want = view.getUint32(at + 8 + len);
    if (crc32(png.subarray(at + 4, at + 8 + len)) !== want) {
      throw new Error(`png: bad CRC on ${type}`);
    }
    if (type === "IHDR") {
      w = view.getUint32(at + 8);
      h = view.getUint32(at + 12);
      ctype = png[at + 8 + 9]; // after width(4), height(4), depth(1)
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
    at += 12 + len;
  }
  const bpp = ctype === 3 ? 1 : 4;
  const raw = new Uint8Array(inflateSync(Uint8Array.from(idat)));
  const indices: number[] = [];
  const rgba: number[] = [];
  for (let y = 0; y < h; y += 1) {
    const line = y * (1 + w * bpp);
    if (raw[line] !== 0) {
      throw new Error(`png: unexpected filter ${raw[line]} on row ${y}`);
    }
    for (let x = 0; x < w; x += 1) {
      if (ctype === 3) {
        const i = raw[line + 1 + x];
        indices.push(i);
        rgba.push(...plte[i]);
      } else {
        const p = line + 1 + x * 4;
        rgba.push(raw[p], raw[p + 1], raw[p + 2], raw[p + 3]);
      }
    }
  }
  return { w, h, ctype, plte, trns, indices, rgba };
}

const RED = [224, 32, 32, 255];
const GREEN = [32, 224, 32, 255];
const CLEAR = [0, 0, 0, 0];

describe("png writer", () => {
  test("indexed round-trip: exact pixels, palette, indices", () => {
    const rgba = px([RED, GREEN, CLEAR], [0, 1, 2, 0]); // 2x2
    const { png, mode, colors } = encodePng(2, 2, rgba);
    expect(mode).toBe("indexed");
    expect(colors).toBe(3);
    const d = decode(png);
    expect([d.w, d.h, d.ctype]).toEqual([2, 2, 3]);
    expect(d.indices).toEqual([0, 1, 2, 0]);
    expect(Array.from(d.rgba)).toEqual(Array.from(rgba));
    // transparency rode tRNS, not the RGB
    expect(d.trns).toEqual([255, 255, 0]);
  });

  test("truecolour past 256 colours, still byte-exact", () => {
    const w = 17;
    const h = 16; // 272 distinct colours
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      rgba[i * 4] = i % 256;
      rgba[i * 4 + 1] = i < 256 ? 0 : 10;
      rgba[i * 4 + 2] = 77;
      rgba[i * 4 + 3] = 255;
    }
    const { png, mode } = encodePng(w, h, rgba);
    expect(mode).toBe("truecolor");
    const d = decode(png);
    expect([d.w, d.h, d.ctype]).toEqual([w, h, 6]);
    expect(Array.from(d.rgba)).toEqual(Array.from(rgba));
  });

  test("the CLUT case is smaller than truecolour", () => {
    // a 64x64 tile of 16 colours: indices beat RGBA
    const w = 64;
    const pal: number[][] = [];
    for (let k = 0; k < 16; k += 1) {
      pal.push([k * 16, 255 - k * 16, (k * 97) % 256, 255]);
    }
    const rows: number[] = [];
    for (let i = 0; i < w * w; i += 1) {
      rows.push(i % 16);
    }
    const rgba = px(pal, rows);
    const { png, mode, colors } = encodePng(w, w, rgba);
    expect(mode).toBe("indexed");
    expect(colors).toBe(16);
    expect(png.length).toBeLessThan(w * w * 4); // deflate + 1 byte per px
    expect(Array.from(decode(png).rgba)).toEqual(Array.from(rgba));
  });

  test("deterministic: the same pixels, byte for byte the same file", () => {
    const rgba = px([RED, GREEN, CLEAR], [2, 0, 1, 2, 2, 0]);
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
