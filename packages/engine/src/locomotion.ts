// Character locomotion as a contract: what a walking body is (MoverState),
// what a kinematic solve reports (Contact, MoveFrame), and the policy a title
// writes to turn intent into velocity (LocomotionPolicy). The solver itself is
// kit's (a Rapier character controller); the rules — a knight's roll and swim,
// a captain's carry pace — are the title's. Everything here is three.js-free.
import type { Vec3 } from "./camera.ts";
import { damp, wrapA } from "./motion.ts";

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
  before: (s: S, input: I, camYaw: number, dt: number) => boolean;
  contact?: (s: S, c: Contact<B>, f: MoveFrame<B>) => void;
  moved?: (s: S, f: MoveFrame<B>) => void;
  /** each frame stood on the ground; `fall` is the drop on the landing frame,
   * otherwise null */
  stand?: (s: S, fall: number | null, f: MoveFrame<B>) => void;
  after?: (s: S, f: MoveFrame<B>) => void;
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
  const fx = -Math.sin(camYaw),
    fz = -Math.cos(camYaw);
  let wx = fx * y - fz * x,
    wz = fz * y + fx * x;
  const mag = Math.min(1, Math.hypot(wx, wz));
  if (mag > 1e-3) {
    const l = Math.hypot(wx, wz);
    wx /= l;
    wz /= l;
  }
  return { x: wx, z: wz, mag };
}

/** move horizontal velocity toward (tx, tz) by at most rate * dt */
export function accelToward(
  vel: Vec3,
  tx: number,
  tz: number,
  rate: number,
  dt: number
): void {
  const acc = rate * dt;
  const dvx = tx - vel.x,
    dvz = tz - vel.z,
    dl = Math.hypot(dvx, dvz);
  if (dl > 0) {
    const k = Math.min(1, acc / dl);
    vel.x += dvx * k;
    vel.z += dvz * k;
  }
}

/** a heading eased toward the direction (x, z) at rate k */
export const turnToward = (
  facing: number,
  x: number,
  z: number,
  k: number,
  dt: number
) => facing + wrapA(Math.atan2(x, z) - facing) * damp(k, dt);

/** a contact's band from its height above the feet on a body `height` tall */
export function contactBand(up: number, height: number): Band {
  if (up < 0.18) {
    return "feet";
  }
  return up > height - 0.2 ? "head" : "side";
}

export interface JumpGate {
  buf: number;
  coyote: number;
}

/** jump buffer and coyote time: a press is held `buffer` seconds, and the
 * ground is remembered `coyote` seconds after leaving it. True on the frame
 * the jump goes. */
export function jumpGate(
  g: JumpGate,
  pressed: boolean,
  grounded: boolean,
  dt: number,
  buffer = 0.14,
  coyote = 0.1
): boolean {
  g.buf = pressed ? buffer : Math.max(0, g.buf - dt);
  g.coyote = grounded ? coyote : Math.max(0, g.coyote - dt);
  if (g.buf > 0 && (grounded || g.coyote > 0)) {
    g.coyote = 0;
    g.buf = 0;
    return true;
  }
  return false;
}
