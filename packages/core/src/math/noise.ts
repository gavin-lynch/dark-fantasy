// Value noise on the integer lattice: a sin-hash per cell corner, blended
// with a smoothstep across the cell. Cheap and deterministic (the far
// lands' shape rests on it, byte for byte); not a uniform stream.

/** a corner's value in [0, 1): fract(sin(i * 127.1 + j * 311.7) * 43758.5453) */
export const hash2 = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43_758.5453;
  return s - Math.floor(s);
};

/** value noise at (x, z), in [0, 1) */
export function vnoise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j,
    su = u * u * (3 - 2 * u),
    sv = v * v * (3 - 2 * v);
  const a = hash2(i, j),
    b = hash2(i + 1, j),
    c = hash2(i, j + 1),
    d = hash2(i + 1, j + 1);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
