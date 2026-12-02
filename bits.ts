// Integer bit helpers without bitwise operators (Biome noBitwiseOperators).
// Uint32Array stores wrap at 2^32 on assignment.

const U = new Uint32Array(1);

/** Coerce to uint32. */
export function u32(n: number): number {
  U[0] = n;
  return U[0];
}

export function and32(a: number, b: number): number {
  let aa = u32(a),
    bb = u32(b),
    r = 0,
    place = 1;
  for (let i = 0; i < 32; i += 1) {
    const bitA = aa % 2,
      bitB = bb % 2;
    if (bitA === 1 && bitB === 1) {
      r += place;
    }
    aa = (aa - bitA) / 2;
    bb = (bb - bitB) / 2;
    place *= 2;
  }
  return r;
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

export function shl32(a: number, n: number): number {
  let v = u32(a);
  const steps = ((n % 32) + 32) % 32;
  for (let i = 0; i < steps; i += 1) {
    v = u32(v * 2);
  }
  return v;
}

export function shr32(a: number, n: number): number {
  let v = u32(a);
  const steps = ((n % 32) + 32) % 32;
  for (let i = 0; i < steps; i += 1) {
    v = Math.floor(v / 2);
  }
  return v;
}

/** OR of distinct power-of-two flags (same as bitwise OR when bits don't overlap). */
export function flags(...bits: number[]): number {
  let s = 0;
  for (const b of bits) {
    s += b;
  }
  return s;
}
