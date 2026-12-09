// The one 3-vector shape: plain x, y, z (a THREE.Vector3 is one, so is a
// Rapier vector), plus small helpers on [x, y, z] arrays (Triple), the form
// the mesh and level maths build in.
/** a direction or point as plain x, y, z */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
/** a point or direction as an [x, y, z] array */
export type Triple = readonly number[];
export const sub = (a: Triple, b: Triple) => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
export const add = (a: Triple, b: Triple) => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
export const mul = (a: Triple, scale: number) => [
  a[0] * scale,
  a[1] * scale,
  a[2] * scale,
];
export const dot = (a: Triple, b: Triple) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Triple, b: Triple) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: Triple) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: Triple) => {
  const mag = len(a) || 1;
  return [a[0] / mag, a[1] / mag, a[2] / mag];
};
export const lerp3 = (a: Triple, b: Triple, t: number) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
