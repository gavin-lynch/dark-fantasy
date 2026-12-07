// Small vector helpers on [x, y, z] arrays, and the two curve/step fades the level maths lean on.
type Vec = readonly number[];
export const sub = (a: Vec, b: Vec) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec, b: Vec) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a: Vec, scale: number) => [
  a[0] * scale,
  a[1] * scale,
  a[2] * scale,
];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: Vec) => {
  const mag = len(a) || 1;
  return [a[0] / mag, a[1] / mag, a[2] / mag];
};
export const lerp3 = (a: Vec, b: Vec, t: number) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const clamp = (x: number, a: number, b: number) =>
  Math.max(a, Math.min(b, x));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
