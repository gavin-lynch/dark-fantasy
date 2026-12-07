// The camera as a contract, not a camera. Every third-person game keeps the same
// state (an orbit yaw and pitch about a followed point, a distance, a height, a
// field of view) and the same mechanics (springs toward a wanted framing, a yaw
// pulled toward a heading, a boom that snaps in on a wall and eases back out).
// What differs is the RULES: when to pull behind, how zoom maps to distance,
// what the water or a room does. Those are a FramingPolicy; the runner that
// owns the state lives in @df/kit/camera.ts. Nothing here touches three.js, so
// a headless sim or a different renderer can share it.
import { damp, wrapA } from "../math/scalar.ts";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** The shape of a shot: what the springs ease toward. */
export interface Framing {
  pitch: number;
  dist: number;
  height: number;
  fov: number;
}

/** The orbit state a policy reads and the runner writes. */
export interface CameraState extends Framing {
  yaw: number;
  /** the player's own pitch offset, accumulated from orbit input */
  pitchUser: number;
  /** seconds since the player last orbited by hand */
  manualT: number;
  /** the boom length actually used after wall clearance */
  curDist: number;
  /** the followed point, chasing the subject */
  target: Vec3;
  /** what the lens orbits and aims at: target plus the policy's lead */
  focus: Vec3;
  /** yaw angular velocity, used only by a sprung YawPull */
  yawVel: number;
}

/** One frame of manual orbit, already scaled to radians by the policy. */
export interface OrbitInput {
  yaw: number;
  pitch: number;
  /** the player touched the orbit controls this frame */
  active: boolean;
}

/**
 * A pull of the yaw toward a heading. Without `spring`:
 * yaw += wrap(toward - yaw) * damp(rate) * gain. With `spring`, a critically
 * damped spring on the raw (unwrapped) error, speed-capped — for policies
 * that accumulate their own target yaw in steps.
 */
export interface YawPull {
  toward: number;
  rate: number;
  gain?: number;
  spring?: { k: number; maxSpeed: number };
}

/**
 * How the followed point chases the subject: sideways rate, vertical rate, max
 * lag above, and a lead offset (look-ahead, aim bias) added on top of it.
 */
export interface Follow {
  xz: number;
  y: number;
  maxDrop?: number;
  lead?: Vec3;
}

/** Wall clearance for the boom: probe radius, a solid group to see through, and the closest it may come. */
export interface Boom {
  radius: number;
  /** a group of solids the boom ignores (a room's walls that fade instead); its meaning is the env's */
  seeThrough?: unknown;
  minDist: number;
  /** how fast the boom eases back out after a wall lets go */
  recover: number;
}

/** The world queries a camera needs. A World, a Rapier adapter or a nav mesh can answer them. */
export interface CameraEnv {
  /** free distance along from -> to before something solid, for a probe of the given radius */
  clearance: (
    from: Vec3,
    to: Vec3,
    radius: number,
    seeThrough: unknown
  ) => number;
}

/**
 * The title's rules. `S` is the title's own subject (a knight, a captain, a
 * cursor); `I` its own input record. The runner calls `orbit` first each
 * frame (the one hook with dt, where a policy may keep its own bookkeeping:
 * zoom steps, drift timers), then reads the rest and applies the results
 * with the shared mechanics.
 */
export interface FramingPolicy<S extends { pos: Vec3 }, I> {
  initial: Framing;
  /** spring rate for pitch, distance, height and fov */
  ease: number;
  orbit: (
    input: I,
    dt: number,
    state: Readonly<CameraState>,
    subject: S
  ) => OrbitInput;
  /** clamp range for the accumulated user pitch */
  pitchUserRange: [number, number];
  framing: (state: Readonly<CameraState>, subject: S) => Framing;
  yawPull: (state: Readonly<CameraState>, subject: S) => YawPull | null;
  follow: (state: Readonly<CameraState>, subject: S) => Follow;
  boom: (state: Readonly<CameraState>, subject: S) => Boom;
  /** the yaw to start from on a cut */
  snapYaw: (subject: S) => number;
  /** where the lens aims relative to the followed point */
  lookOffset?: Vec3;
  /** a last nudge of the lens position (keep off a water line, out of a floor) */
  adjust?: (pos: Vec3, state: Readonly<CameraState>, subject: S) => void;
}

/** Unit vector from the followed point out to the lens, for an orbit yaw and pitch. */
export function orbitDir(yaw: number, pitch: number, out: Vec3): Vec3 {
  out.x = Math.sin(yaw) * Math.cos(pitch);
  out.y = Math.sin(pitch);
  out.z = Math.cos(yaw) * Math.cos(pitch);
  return out;
}

/** Advance yaw (and, for a sprung pull, its velocity) one step toward the pull. */
export function applyYawPull(
  state: { yaw: number; yawVel: number },
  pull: YawPull,
  dt: number
): void {
  const { spring } = pull;
  if (!spring) {
    state.yaw +=
      wrapA(pull.toward - state.yaw) * damp(pull.rate, dt) * (pull.gain ?? 1);
    return;
  }
  const err = pull.toward - state.yaw;
  state.yawVel +=
    (err * spring.k * spring.k - 2 * spring.k * state.yawVel) * dt;
  state.yawVel = Math.max(
    -spring.maxSpeed,
    Math.min(spring.maxSpeed, state.yawVel)
  );
  state.yaw += state.yawVel * dt;
}

/** Snap in to a wall at once, ease back out at `recover`. */
export function boomStep(
  cur: number,
  free: number,
  recover: number,
  dt: number
): number {
  return free < cur ? free : cur + (free - cur) * damp(recover, dt);
}

/** Ease the followed point toward `want`, tight sideways and loose vertically. */
export function followStep(
  target: Vec3,
  want: Vec3,
  follow: Follow,
  dt: number
): void {
  const kxz = damp(follow.xz, dt);
  target.x += (want.x - target.x) * kxz;
  target.z += (want.z - target.z) * kxz;
  target.y += (want.y - target.y) * damp(follow.y, dt);
  if (follow.maxDrop !== undefined && want.y < target.y - follow.maxDrop) {
    target.y = want.y + follow.maxDrop;
  }
}

/** The point the lens orbits: the followed point plus any lead. */
export function focusOf(target: Vec3, lead: Vec3 | undefined, out: Vec3): Vec3 {
  out.x = target.x + (lead?.x ?? 0);
  out.y = target.y + (lead?.y ?? 0);
  out.z = target.z + (lead?.z ?? 0);
  return out;
}
