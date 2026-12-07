// CLUT parity: the game authors its textures through src/engine/ps1.ts's
// ps1Texture, seed-for-seed. The port must be byte-identical or the day the
// game flips onto lopoly, every texture in the world diffs. This test runs
// both implementations over the same pixels (no canvas needed — a fake 2D
// context is enough) and demands the same bytes back.
import { expect, test } from "bun:test";
import { ps1Texture as mine } from "../../src/psx/authoring/clut.ts";

const game = (await import("../../src/material/ps1.ts")) as unknown as {
  ps1Texture: (
    g: CanvasRenderingContext2D,
    w: number,
    h: number,
    opts?: Parameters<typeof mine>[3]
  ) => void;
};

const WIDTH = 13;
const HEIGHT = 9;

// a ragged input: gradients that miss 8-multiple alignment, alphas on both
// sides of the 127 cut
const source = () => {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const i = (y * WIDTH + x) * 4;
      pixels[i] = (x * 19 + y * 7) % 256;
      pixels[i + 1] = (x * 5 + y * 23) % 256;
      pixels[i + 2] = (x + y) % 2 === 0 ? 251 : 3;
      pixels[i + 3] = (x + y) % 3 === 0 ? 40 : 230;
    }
  }
  return pixels;
};

const runThrough = (
  fn: typeof mine,
  opts?: Parameters<typeof mine>[3]
): Uint8ClampedArray => {
  const pixels = source();
  let out: Uint8ClampedArray | null = null;
  fn(
    {
      getImageData: () => ({ data: pixels }),
      putImageData: (id: ImageData) => {
        out = id.data as Uint8ClampedArray;
      },
    } as unknown as CanvasRenderingContext2D,
    WIDTH,
    HEIGHT,
    opts
  );
  if (!out) {
    throw new Error("ps1Texture never wrote its image data back");
  }
  return out;
};

test("lopoly ps1Texture is byte-identical to the game's", () => {
  const theirs = runThrough(game.ps1Texture);
  const ours = runThrough(mine);
  expect(Array.from(ours)).toEqual(Array.from(theirs));
});

test("the cut holds across every option the game passes", () => {
  for (const opts of [
    { colors: 16 },
    { colors: 8, mottle: 0.12, seed: 41, dither: 6 },
    { colors: 0, mottle: 0, seed: 41 },
    { colors: 2, mottle: 0.3, dither: 15 },
  ]) {
    const theirs = runThrough(game.ps1Texture, opts);
    const ours = runThrough(mine, opts);
    expect(Array.from(ours)).toEqual(Array.from(theirs));
  }
});

test("the invariants the cut exists to enforce", () => {
  const pixels = runThrough(mine);
  for (let i = 0; i < pixels.length; i += 4) {
    expect(pixels[i + 3]).toBe(pixels[i + 3] > 127 ? 255 : 0); // alpha on/off
    if (pixels[i + 3] === 255) {
      for (let c = 0; c < 3; c += 1) {
        expect(pixels[i + c] % 8).toBe(0); // on the 15-bit grid
        expect(pixels[i + c]).toBeLessThanOrEqual(248);
      }
    }
  }
});
