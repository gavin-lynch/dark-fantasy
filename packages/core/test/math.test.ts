// The ring, turn and run helpers: each must equal, bit for bit, the inline
// form it replaced, or the baked level moves.
import { describe, expect, test } from "bun:test";
import { ringAngle, steps, turn } from "../src/math/ring.ts";

describe("ring", () => {
  test("ringAngle is ((k + half) / n) * PI * 2 + phase, either way round", () => {
    for (let k = 0; k < 13; k += 1) {
      expect(ringAngle(k, 12)).toBe((k / 12) * Math.PI * 2);
      expect(ringAngle(k, 12, 0.5)).toBe(((k + 0.5) / 12) * Math.PI * 2);
      expect(ringAngle(k, 8, 1, Math.PI / 8)).toBe(
        Math.PI / 8 + ((k + 1) / 8) * Math.PI * 2
      );
    }
  });

  test("turn is (k * PI) / d", () => {
    for (let k = 0; k < 9; k += 1) {
      expect(turn(k, 4)).toBe((k * Math.PI) / 4);
    }
  });

  test("steps accumulates, as the loops did", () => {
    const seen: number[] = [];
    steps(-6.3, 6.0, 1.05, (x) => seen.push(x));
    const loop: number[] = [];
    for (let x = -6.3; x < 6.0; x += 1.05) {
      loop.push(x);
    }
    expect(seen).toEqual(loop);
  });
});
