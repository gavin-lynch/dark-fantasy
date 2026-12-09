// Points around a ring and runs along a line: the angle of the k-th of n
// (half = 0.5 centres it in its slot), a fraction of a half turn, and a
// stepped run that accumulates its position (a += step, never a0 + i *
// step: the two differ in the last bit, and the baked level is
// byte-identical to the accumulated form).

/** the angle of point k of n around a ring: ((k + half) / n) of a turn, then phase */
export const ringAngle = (k: number, n: number, half = 0, phase = 0) =>
  ((k + half) / n) * Math.PI * 2 + phase;

/** k / d of a half turn: (k * PI) / d */
export const turn = (k: number, d: number) => (k * Math.PI) / d;

/** calls fn at from, from + step, ... while below to, accumulating */
export function steps(
  from: number,
  to: number,
  step: number,
  fn: (at: number) => void
): void {
  for (let at = from; at < to; at += step) {
    fn(at);
  }
}
