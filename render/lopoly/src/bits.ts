// Integer bit helpers without bitwise operators (the lint's noBitwiseOperators).
// A Uint32Array slot wraps at 2^32 on assignment, which is the only reason
// this file exists: the seeded RNG below is uint32 arithmetic, and it must
// match the game's stream texel-for-texel, so the generator is ported verbatim
// rather than replaced. (Same arithmetic as src/engine/bits.ts, ported per the
// lopoly isolation rule — a package imports nothing from the game.)
const U = new Uint32Array(1);

/** Coerce to uint32. */
export function u32(n: number): number {
  U[0] = n;
  return U[0];
}

export function or32(a: number, b: number): number {
  let aa = u32(a),
    bb = u32(b),
    r = 0,
    place = 1;
  for (let i = 0; i < 32; i += 1) {
    const bitA = aa % 2,
      bitB = bb % 2;
    if (bitA === 1 || bitB === 1) {
      r += place;
    }
    aa = (aa - bitA) / 2;
    bb = (bb - bitB) / 2;
    place *= 2;
  }
  return r;
}

export function xor32(a: number, b: number): number {
  let aa = u32(a),
    bb = u32(b),
    r = 0,
    place = 1;
  for (let i = 0; i < 32; i += 1) {
    const bitA = aa % 2,
      bitB = bb % 2;
    if (bitA !== bitB) {
      r += place;
    }
    aa = (aa - bitA) / 2;
    bb = (bb - bitB) / 2;
    place *= 2;
  }
  return r;
}

export function shr32(a: number, n: number): number {
  let v = u32(a);
  const steps = ((n % 32) + 32) % 32;
  for (let i = 0; i < steps; i += 1) {
    v = Math.floor(v / 2);
  }
  return v;
}
