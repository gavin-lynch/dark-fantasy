// Particles as data: a ballistic bit with a life, a velocity and a fall,
// stepped the same way in every title (age it, pull it down, carry it
// along), and a Spray, the spec an emitter fires bits by. How a bit is drawn
// (a mesh, a sprite), what colour, and what it shrinks or swells by over its
// life is the title's. Three.js-free.

export interface V3 {
  x: number;
  y: number;
  z: number;
}
export interface Particle {
  v: V3;
  life: number;
  life0: number;
  /** the fall, per second squared (negative floats up) */
  grav: number;
  size: number;
  /** swell over the life (size * (1 + grow * age)); none: shrink to nothing */
  grow?: number;
}
/** how an emitter fires a handful of bits */
export interface Spray {
  speed?: number;
  up?: number;
  size?: number;
  life?: number;
  /** additive blend (glows) rather than solid */
  add?: boolean;
  grav?: number;
  grow?: number;
}

/** one tick: age the bit, pull it down, carry `p` along; true while it lives */
export function stepParticle(pt: Particle, p: V3, dt: number) {
  pt.life -= dt;
  pt.v.y -= pt.grav * dt;
  p.x += pt.v.x * dt;
  p.y += pt.v.y * dt;
  p.z += pt.v.z * dt;
  return pt.life > 0;
}

/** the bit's scale now: shrinking to nothing, or swelling by `grow` */
export function particleScale(pt: Particle) {
  if (pt.grow === undefined) {
    return pt.size * Math.max(0, pt.life / pt.life0);
  }
  return Math.max(0.01, pt.size * (1 + pt.grow * (1 - pt.life / pt.life0)));
}

/** bit k of n fanned round a ring (jittered), thrown out at about `speed`
 * and up at about `up` */
export function ringVelocity(
  k: number,
  n: number,
  speed: number,
  up: number,
  rnd: () => number = Math.random
): V3 {
  const a = (k / n) * Math.PI * 2 + rnd() * 0.5,
    sp = speed * (0.6 + rnd() * 0.6);
  return {
    x: Math.cos(a) * sp,
    y: up * (0.6 + rnd() * 0.8),
    z: Math.sin(a) * sp,
  };
}
