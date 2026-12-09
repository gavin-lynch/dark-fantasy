// Integer bit helpers without bitwise operators (the lint's noBitwiseOperators).
// A Uint32Array slot wraps at 2^32 on assignment, which is the only reason
// this file exists: the seeded RNG below is uint32 arithmetic, and it must
// match the game's stream texel-for-texel, so the generator is ported verbatim
// rather than replaced. (Same arithmetic as @df/core/math/bits.ts: the psx
// renderer is standalone and imports nothing, so it keeps its own copy;
// test/psx/rng.test.ts pins the two streams equal.)
const scratch = new Uint32Array(1);

/** Coerce to uint32. */
export function u32(value: number): number {
  scratch[0] = value;
  return scratch[0];
}

export function or32(a: number, b: number): number {
  let restA = u32(a),
    restB = u32(b),
    result = 0,
    place = 1;
  for (let i = 0; i < 32; i += 1) {
    const bitA = restA % 2,
      bitB = restB % 2;
    if (bitA === 1 || bitB === 1) {
      result += place;
    }
    restA = (restA - bitA) / 2;
    restB = (restB - bitB) / 2;
    place *= 2;
  }
  return result;
}

export function xor32(a: number, b: number): number {
  let restA = u32(a),
    restB = u32(b),
    result = 0,
    place = 1;
  for (let i = 0; i < 32; i += 1) {
    const bitA = restA % 2,
      bitB = restB % 2;
    if (bitA !== bitB) {
      result += place;
    }
    restA = (restA - bitA) / 2;
    restB = (restB - bitB) / 2;
    place *= 2;
  }
  return result;
}

export function shr32(a: number, shift: number): number {
  let value = u32(a);
  const steps = ((shift % 32) + 32) % 32;
  for (let i = 0; i < steps; i += 1) {
    value = Math.floor(value / 2);
  }
  return value;
}
