// Character locomotion as a contract: what a walking body is (MoverState),
// what a kinematic solve reports (Contact, MoveFrame), and the policy a title
// writes to turn intent into velocity (LocomotionPolicy). The solver itself is
// sim's (a Rapier character controller); the rules — a knight's roll and swim,
// a captain's carry pace — are the title's. Everything here is three.js-free.
import { decay } from "../anim/feel.ts";
import type { Vec3 } from "../math/vec3.ts";
import { clamp, wrapA } from "../math/scalar.ts";
import { turnEase } from "./steer.ts";

/** where on the body a contact sits: under the feet, on the crown, or beside */
export type Band = "feet" | "head" | "side";

export interface MoverState {
  pos: Vec3;
  vel: Vec3;
  /** displacement handed down by what the mover stands on, added next solve */
  carry: Vec3;
  facing: number;
  grounded: boolean;
  /** vertical motion belongs to the policy (swimming, flying): no landing,
   * no ceiling stop */
  floating: boolean;
  /** highest point since last standing — the landing measures the drop */
  fallFrom: number;
  groundBody: unknown;
}

export interface Contact<B = unknown> {
  point: Vec3;
  band: Band;
  body: B | null;
  dynamic: boolean;
  /** the solver's collider id, for the title's own lookups */
  collider: number;
}

/** one solve, as the policy hooks see it */
export interface MoveFrame<B = unknown> {
  dt: number;
  wasGrounded: boolean;
  /** vertical speed going into the solve */
  fallV: number;
  horizSpeed: number;
  groundPt: Vec3 | null;
  /** a side contact in front of the facing (a ledge to climb, a wall) */
  wallAhead: boolean;
  /** bodies a hook already acted on this solve */
  touched: Set<B>;
}

/**
 * The title's rules. `before` sets velocity and facing from intent and
 * returns false on frames it moves the body by script (no solve). The hooks
 * run in solve order: each contact, after the move, on standing, then last.
 */
export interface LocomotionPolicy<S extends MoverState, I, B = unknown> {
  before: (state: S, input: I, camYaw: number, dt: number) => boolean;
  contact?: (state: S, contact: Contact<B>, frame: MoveFrame<B>) => void;
  moved?: (state: S, frame: MoveFrame<B>) => void;
  /** each frame stood on the ground; `fall` is the drop on the landing frame,
   * otherwise null */
  stand?: (state: S, fall: number | null, frame: MoveFrame<B>) => void;
  after?: (state: S, frame: MoveFrame<B>) => void;
}

export interface Wish {
  x: number;
  z: number;
  /** stick deflection, 0..1 */
  mag: number;
}

/** a stick (x right, y forward) turned to a world direction for a camera at
 * `camYaw`: unit (x, z) plus the deflection */
export function stickWish(x: number, y: number, camYaw: number): Wish {
  const fwdX = -Math.sin(camYaw),
    fwdZ = -Math.cos(camYaw);
  let wishX = fwdX * y - fwdZ * x,
    wishZ = fwdZ * y + fwdX * x;
  const mag = Math.min(1, Math.hypot(wishX, wishZ));
  if (mag > 1e-3) {
    const wishLen = Math.hypot(wishX, wishZ);
    wishX /= wishLen;
    wishZ /= wishLen;
  }
  return { x: wishX, z: wishZ, mag };
}

/** move horizontal velocity toward (tx, tz) by at most rate * dt */
export function accelToward(
  vel: Vec3,
  targetX: number,
  targetZ: number,
  rate: number,
  dt: number
): void {
  const acc = rate * dt;
  const dvx = targetX - vel.x,
    dvz = targetZ - vel.z,
    deltaLen = Math.hypot(dvx, dvz);
  if (deltaLen > 0) {
    const frac = Math.min(1, acc / deltaLen);
    vel.x += dvx * frac;
    vel.z += dvz * frac;
  }
}

/** a heading eased toward the direction (x, z) at rate k */
export const turnToward = (
  facing: number,
  x: number,
  z: number,
  rate: number,
  dt: number
) => turnEase(facing, Math.atan2(x, z), rate, dt);

/** a heading turned toward the heading `target` at no more than `rate` radians a second */
export const turnAt = (
  facing: number,
  target: number,
  rate: number,
  dt: number
) => facing + clamp(wrapA(target - facing), -rate * dt, rate * dt);

/** a contact's band from its height above the feet on a body `height` tall */
export function contactBand(heightAbove: number, height: number): Band {
  if (heightAbove < 0.18) {
    return "feet";
  }
  return heightAbove > height - 0.2 ? "head" : "side";
}

export interface JumpGate {
  buf: number;
  coyote: number;
}

/** jump buffer and coyote time: a press is held `buffer` seconds, and the
 * ground is remembered `coyote` seconds after leaving it. True on the frame
 * the jump goes. */
export function jumpGate(
  gate: JumpGate,
  pressed: boolean,
  grounded: boolean,
  dt: number,
  buffer = 0.14,
  coyote = 0.1
): boolean {
  gate.buf = pressed ? buffer : decay(gate.buf, 1, dt);
  gate.coyote = grounded ? coyote : decay(gate.coyote, 1, dt);
  if (gate.buf > 0 && (grounded || gate.coyote > 0)) {
    gate.coyote = 0;
    gate.buf = 0;
    return true;
  }
  return false;
}
