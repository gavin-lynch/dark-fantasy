// Steering, the timed state, the transients' sweep and the water's swell: the small pieces the brains and the
// effects step every frame.
import { describe, expect, test } from "bun:test";
import { damp } from "../src/math/scalar.ts";
import { arriveVel, turnEase, yawRate } from "../src/motion/steer.ts";
import { enter } from "../src/time/timed.ts";
import type { Timed } from "../src/time/timed.ts";
import { sweep } from "../src/fx/sweep.ts";
import { WATER_WAVE, waveSum } from "../src/env/wave.ts";

describe("steer", () => {
  test("arriveVel eases each axis toward to * scale by damp(rate, dt)", () => {
    const vel = { x: 1, y: 0, z: -2 },
      alpha = damp(4, 0.1);
    arriveVel(vel, { x: 1, y: 2, z: 0 }, 3, 4, 0.1);
    expect(vel.x).toBe(1 + (3 - 1) * alpha);
    expect(vel.y).toBe(0 + (6 - 0) * alpha);
    expect(vel.z).toBe(-2 + (0 - -2) * alpha);
  });
  test("turnEase goes the short way round", () => {
    const from = 3,
      to = -3,
      next = turnEase(from, to, 10, 0.1);
    expect(next).toBeGreaterThan(from); // across pi, not back through 0
    expect(turnEase(1, 1, 10, 0.1)).toBe(1);
  });
  test("yawRate wraps the step and floors dt at 1 ms", () => {
    expect(yawRate(-3, 3, 0.5)).toBeCloseTo((2 * Math.PI - 6) / 0.5, 12);
    expect(yawRate(0.002, 0, 0)).toBeCloseTo(2, 12);
  });
});

describe("timed", () => {
  test("enter switches the state and restarts its clock", () => {
    const brain: Timed<"idle" | "chase"> = { state: "idle", st: 3.5 };
    enter(brain, "chase");
    expect(brain).toEqual({ state: "chase", st: 0 });
  });
});

describe("sweep", () => {
  test("walks from the end with each item's index, dropping the spent", () => {
    const list = ["a", "b", "c", "d"],
      seen: string[] = [];
    sweep(list, (item, i) => {
      seen.push(`${item}${i}`);
      return item !== "b" && item !== "d";
    });
    expect(seen).toEqual(["d3", "c2", "b1", "a0"]);
    expect(list).toEqual(["a", "c"]);
  });
});

describe("wave", () => {
  test("waveSum is the two weighted sines times amp", () => {
    const { a, b } = WATER_WAVE,
      [x, z, t] = [3.2, -1.7, 12.5];
    expect(waveSum(x, z, t)).toBe(
      (Math.sin(t * a.t + x * a.x + z * a.z) +
        Math.sin(t * b.t + x * b.x + z * b.z) * b.w) *
        WATER_WAVE.amp
    );
    expect(waveSum(0, 0, 0)).toBe(0);
  });
  test("amp scales the swell", () => {
    expect(waveSum(1, 2, 3, 0.12)).toBeCloseTo(2 * waveSum(1, 2, 3), 12);
  });
});
