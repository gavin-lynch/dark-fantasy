// Drawing from a seeded stream: the stream's shape (any () => number in [0, 1)), the seeded
// generator every painter and builder draws from, and picking one of a list with a single draw.
import { or32, shr32, u32, xor32 } from "./bits.ts";

export type Rng = () => number;

/** The game's seeded generator (uint32 stream): same seed, same noise. */
export function rng(seed: number): Rng {
  let a = u32(seed);
  return () => {
    a = u32(a + 0x6d_2b_79_f5);
    let t = Math.imul(xor32(a, shr32(a, 15)), or32(1, a));
    t = xor32(t, t + Math.imul(xor32(t, shr32(t, 7)), or32(61, t)));
    return u32(xor32(t, shr32(t, 14))) / 4_294_967_296;
  };
}

export const pick = <T>(rand: Rng, options: readonly T[]): T =>
  options[Math.trunc(rand() * options.length)];

/** Park–Miller's minimal standard (×16807 mod 2³¹ − 1), scaled to [0, 1): the knight's painter's stream */
export function parkMiller(seed: number): Rng {
  let state = seed;
  return () => {
    state = (state * 16_807) % 2_147_483_647;
    return (state - 1) / 2_147_483_646;
  };
}

/** fract(sin(k * rate) * scale) for k = from, from + 1, ...: a cheap sin-hash stream, not uniform (the trees' sway phases) */
export function sinStream(from = 1, rate = 91.17, scale = 43_758.5): Rng {
  let k = from;
  return () => {
    const v = Math.sin(k * rate) * scale;
    k += 1;
    return v - Math.floor(v);
  };
}
