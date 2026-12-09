// The seeded streams, the uint32 bit helpers under them, and the particle step: the painters and the bakes
// draw from these, so each must give the same numbers as the operators and formulas it stands for.
import { describe, expect, test } from "bun:test";
import { or32, shr32, u32, xor32 } from "../src/math/bits.ts";
import { parkMiller, pick, rng, sinStream } from "../src/math/random.ts";
import {
  particleScale,
  ringVelocity,
  stepParticle,
} from "../src/fx/particles.ts";
import type { Particle } from "../src/fx/particles.ts";

const SAMPLES = [
  0, 1, 2, 7, 61, 255, 0x6d_2b_79_f5, 0x7f_ff_ff_ff, 0x80_00_00_00,
  0xff_ff_ff_ff, 123_456_789, 2_654_435_769,
];

describe("bits", () => {
  test("u32 wraps like a Uint32Array slot", () => {
    expect(u32(-1)).toBe(4_294_967_295);
    expect(u32(2 ** 32 + 5)).toBe(5);
    expect(u32(3.9)).toBe(3);
  });
  test("or32, xor32 and shr32 match the native operators", () => {
    for (const a of SAMPLES) {
      for (const b of SAMPLES) {
        // biome-ignore lint/suspicious/noBitwiseOperators: the native operator is the oracle
        expect(or32(a, b)).toBe((a | b) >>> 0);
        // biome-ignore lint/suspicious/noBitwiseOperators: the native operator is the oracle
        expect(xor32(a, b)).toBe((a ^ b) >>> 0);
      }
      for (const shift of [0, 1, 7, 14, 15, 31]) {
        // biome-ignore lint/suspicious/noBitwiseOperators: the native operator is the oracle
        expect(shr32(a, shift)).toBe(a >>> shift);
      }
    }
  });
});

// mulberry32 written with the native operators: the stream rng() reproduces without them
function mulberry32(seed: number) {
  // biome-ignore lint/suspicious/noBitwiseOperators: the native operator is the oracle
  let a = seed >>> 0;
  return () => {
    // biome-ignore lint/suspicious/noBitwiseOperators: the native operator is the oracle
    a = (a + 0x6d_2b_79_f5) >>> 0;
    // biome-ignore lint/suspicious/noBitwiseOperators: the native operator is the oracle
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    // biome-ignore lint/suspicious/noBitwiseOperators: the native operator is the oracle
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    // biome-ignore lint/suspicious/noBitwiseOperators: the native operator is the oracle
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

describe("random", () => {
  test("rng is mulberry32: the same seed, the same stream", () => {
    for (const seed of [1, 42, 9001, 0xde_ad_be_ef]) {
      const ours = rng(seed),
        oracle = mulberry32(seed);
      for (let i = 0; i < 64; i += 1) {
        expect(ours()).toBe(oracle());
      }
    }
  });
  test("rng stays in [0, 1)", () => {
    const rand = rng(7);
    for (let i = 0; i < 1000; i += 1) {
      const v = rand();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
  test("pick takes one draw and indexes by its floor", () => {
    let draws = 0;
    const fixed = (v: number) => () => {
      draws += 1;
      return v;
    };
    expect(pick(fixed(0), ["a", "b", "c"])).toBe("a");
    expect(pick(fixed(0.999), ["a", "b", "c"])).toBe("c");
    expect(pick(fixed(0.5), ["a", "b", "c"])).toBe("b");
    expect(draws).toBe(3);
  });
  test("parkMiller is x16807 mod 2^31 - 1, scaled", () => {
    const rand = parkMiller(1);
    expect(rand()).toBe((16_807 - 1) / 2_147_483_646);
    expect(rand()).toBe(
      (((16_807 * 16_807) % 2_147_483_647) - 1) / 2_147_483_646
    );
  });
  test("sinStream is fract(sin(k * rate) * scale) from k = from", () => {
    const rand = sinStream(3, 10, 100);
    for (let k = 3; k < 8; k += 1) {
      const v = Math.sin(k * 10) * 100;
      expect(rand()).toBe(v - Math.floor(v));
    }
  });
});

describe("particles", () => {
  const bit = (over: Partial<Particle> = {}): Particle => ({
    v: { x: 1, y: 2, z: -1 },
    life: 1,
    life0: 1,
    grav: 10,
    size: 0.5,
    ...over,
  });
  test("stepParticle ages, pulls down, then carries the position", () => {
    const p = bit(),
      pos = { x: 0, y: 0, z: 0 };
    expect(stepParticle(p, pos, 0.1)).toBe(true);
    expect(p.life).toBeCloseTo(0.9, 12);
    expect(p.v.y).toBeCloseTo(1, 12);
    expect(pos).toEqual({ x: 0.1, y: p.v.y * 0.1, z: -0.1 });
    expect(stepParticle(p, pos, 1)).toBe(false);
  });
  test("particleScale shrinks to nothing, or swells by grow", () => {
    expect(particleScale(bit({ life: 0.25 }))).toBe(0.125);
    expect(particleScale(bit({ life: -1 }))).toBe(0);
    expect(particleScale(bit({ life: 0.5, grow: 2 }))).toBe(1);
    expect(particleScale(bit({ size: 0, grow: 1 }))).toBe(0.01);
  });
  test("ringVelocity fans round the ring with its three draws", () => {
    const draws = [0, 0.5, 0.25];
    let i = 0;
    const v = ringVelocity(1, 4, 2, 3, () => {
      i += 1;
      return draws[i - 1];
    });
    expect(i).toBe(3);
    const angle = Math.PI / 2,
      speed = 2 * (0.6 + 0.5 * 0.6);
    expect(v.x).toBe(Math.cos(angle) * speed);
    expect(v.z).toBe(Math.sin(angle) * speed);
    expect(v.y).toBe(3 * (0.6 + 0.25 * 0.8));
  });
});
