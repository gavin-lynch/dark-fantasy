// Steering: a velocity eased toward the one wanted, a heading eased toward
// another, and how fast a heading is turning. Three-free; each does the
// operations three's Vector3.lerp / multiplyScalar did, in that order.
import { damp, wrapA } from "../math/scalar.ts";
import type { Vec3 } from "../math/vec3.ts";

/** vel eased at `rate` toward the wanted velocity `to * scale` (an offset and the speed per unit of it) */
export function arriveVel(
  vel: Vec3,
  to: Readonly<Vec3>,
  scale: number,
  rate: number,
  dt: number
): void {
  const alpha = damp(rate, dt);
  vel.x += (to.x * scale - vel.x) * alpha;
  vel.y += (to.y * scale - vel.y) * alpha;
  vel.z += (to.z * scale - vel.z) * alpha;
}

/** a heading eased the short way round toward `to` at rate */
export const turnEase = (from: number, to: number, rate: number, dt: number) =>
  from + wrapA(to - from) * damp(rate, dt);

/** how fast a heading turned since `prev`, in radians a second (dt floored at 1 ms) */
export const yawRate = (yaw: number, prev: number, dt: number) =>
  wrapA(yaw - prev) / Math.max(dt, 1e-3);
