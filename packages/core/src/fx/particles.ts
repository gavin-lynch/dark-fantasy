// Particles as data: a ballistic bit with a life, a velocity and a fall,
// stepped the same way in every title (age it, pull it down, carry it
// along), and a Spray, the spec an emitter fires bits by. How a bit is drawn
// (a mesh, a sprite), what colour, and what it shrinks or swells by over its
// life is the title's. Three.js-free.
import type { Vec3 } from "../math/vec3.ts";
import { ringAngle } from "../math/ring.ts";

export interface Particle {
  v: Vec3;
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
export function stepParticle(particle: Particle, pos: Vec3, dt: number) {
  particle.life -= dt;
  particle.v.y -= particle.grav * dt;
  pos.x += particle.v.x * dt;
  pos.y += particle.v.y * dt;
  pos.z += particle.v.z * dt;
  return particle.life > 0;
}

/** the bit's scale now: shrinking to nothing, or swelling by `grow` */
export function particleScale(particle: Particle) {
  if (particle.grow === undefined) {
    return particle.size * Math.max(0, particle.life / particle.life0);
  }
  return Math.max(
    0.01,
    particle.size * (1 + particle.grow * (1 - particle.life / particle.life0))
  );
}

/** bit k of n fanned round a ring (jittered), thrown out at about `speed`
 * and up at about `up` */
export function ringVelocity(
  index: number,
  count: number,
  speed: number,
  up: number,
  rnd: () => number = Math.random
): Vec3 {
  const angle = ringAngle(index, count, 0, rnd() * 0.5),
    throwSpeed = speed * (0.6 + rnd() * 0.6);
  return {
    x: Math.cos(angle) * throwSpeed,
    y: up * (0.6 + rnd() * 0.8),
    z: Math.sin(angle) * throwSpeed,
  };
}
