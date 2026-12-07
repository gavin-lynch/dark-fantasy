// Hit-feel maths: the small decaying meters that make impacts land (a camera
// shake, a HUD flash). A kick raises a meter to at least its amount, the meter
// falls linearly at the title's rate, and a jolt scatters a point by it. Which
// meters exist and how fast they fall is the title's. Three.js-free.

/** raise a meter to at least `amt` (a weaker kick never cuts a stronger one short) */
export const kick = (v: number, amt: number) => Math.max(v, amt);

/** a meter after `dt` seconds of falling at `rate` per second, floored at 0 */
export const decay = (v: number, rate: number, dt: number) =>
  Math.max(0, v - dt * rate);

/** scatter `p` by up to ±amt/2 on each axis; in place */
export function jolt(
  point: { x: number; y: number; z: number },
  amt: number,
  rnd: () => number = Math.random
) {
  const x = rnd() - 0.5,
    y = rnd() - 0.5,
    z = rnd() - 0.5;
  point.x += x * amt;
  point.y += y * amt;
  point.z += z * amt;
  return point;
}
