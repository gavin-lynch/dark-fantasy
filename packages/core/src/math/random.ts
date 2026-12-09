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
