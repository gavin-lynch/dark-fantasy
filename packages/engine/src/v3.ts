// Small vector helpers on [x, y, z] arrays, and the two curve/step fades the level maths lean on.
type V = readonly number[];
export const sub = (a: V, b: V) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V, b: V) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a: V, k: number) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp3 = (a: V, b: V, t: number) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const clamp = (x: number, a: number, b: number) =>
  Math.max(a, Math.min(b, x));
export const sm = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
