// The kinematic mover: a capsule on Rapier's character controller (slopes,
// steps, snapping, sliding) and the solve loop around it. It sorts what the
// capsule touched into feet / head / side, rides and weighs down dynamic
// ground, tracks the fall for the landing, and leaves every rule — speeds,
// jumps, modes, what a push does — to the title's LocomotionPolicy.
import type * as R from "@dimforge/rapier3d-compat";
import { RAPIER } from "@df/sim/rapier.ts";
import type { Vec3 } from "@df/core/math/vec3.ts";
import type {
  Contact,
  LocomotionPolicy,
  MoveFrame,
  MoverState,
} from "@df/core/motion/locomotion.ts";
import { contactBand } from "@df/core/motion/locomotion.ts";

export interface MoverSpec {
  radius: number;
  /** half the capsule's straight section */
  half: number;
  /** collision groups for the solve, and for the mover's own rays */
  filter: number;
  rayFilter: number;
  /** degrees */
  maxClimb: number;
  minSlide: number;
  step: { height: number; width: number };
  snap: number;
  /** what the body weighs on dynamic ground, and the gravity it's pressed by */
  mass: number;
  gravity: number;
  /** fraction of the weight pressed into what it rides */
  press: number;
}

/** how a walker's controller climbs: slope limits in degrees, the autostep and the ground snap */
export type WalkRules = Pick<
  MoverSpec,
  "maxClimb" | "minSlide" | "step" | "snap"
>;

/** Rapier's character controller set up for walking, up +y; it never pushes dynamic bodies
 * itself (pushing is the caller's, with its own strength) */
export function walkController(world: R.World, rules: WalkRules) {
  const controller = world.createCharacterController(0.02);
  controller.setUp({ x: 0, y: 1, z: 0 });
  controller.setMaxSlopeClimbAngle((rules.maxClimb * Math.PI) / 180);
  controller.setMinSlopeSlideAngle((rules.minSlide * Math.PI) / 180);
  controller.enableAutostep(rules.step.height, rules.step.width, true);
  controller.enableSnapToGround(rules.snap);
  controller.setApplyImpulsesToDynamicBodies(false);
  controller.setSlideEnabled(true);
  return controller;
}

/** a kinematic body centred at `center` with its capsule collider (friction left at Rapier's
 * default unless given) */
export function kinematicCapsule(
  world: R.World,
  center: Vec3,
  half: number,
  radius: number,
  filter: number,
  friction?: number
) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      center.x,
      center.y,
      center.z
    )
  );
  let desc = RAPIER.ColliderDesc.capsule(half, radius).setCollisionGroups(
    filter
  );
  if (friction !== undefined) {
    desc = desc.setFriction(friction);
  }
  const collider = world.createCollider(desc, body);
  return { body, collider };
}

/** metres: a controller nudge this small, standing still, is solver noise */
const REST = 1e-3;

const PROBE = [
  [0, 0],
  [0.15, 0],
  [-0.15, 0],
  [0, 0.15],
  [0, -0.15],
];

export class KinematicMover<
  S extends MoverState,
  I,
  P extends LocomotionPolicy<S, I, R.RigidBody> = LocomotionPolicy<
    S,
    I,
    R.RigidBody
  >,
> {
  readonly body: R.RigidBody;
  readonly collider: R.Collider;
  readonly controller: R.KinematicCharacterController;
  readonly spec: MoverSpec;
  readonly policy: P;
  private readonly world: R.World;
  private readonly lift: number;
  private readonly height: number;
  private readonly frame: MoveFrame<R.RigidBody>;
  private readonly hit: Contact<R.RigidBody>;

  constructor(world: R.World, spawn: Vec3, spec: MoverSpec, policy: P) {
    this.world = world;
    this.spec = spec;
    this.policy = policy;
    this.lift = spec.half + spec.radius;
    this.height = 2 * this.lift;
    const { body, collider } = kinematicCapsule(
      world,
      { x: spawn.x, y: spawn.y + this.lift, z: spawn.z },
      spec.half,
      spec.radius,
      spec.filter,
      0
    );
    this.body = body;
    this.collider = collider;
    this.controller = walkController(world, spec);
    this.frame = {
      dt: 0,
      wasGrounded: false,
      fallV: 0,
      horizSpeed: 0,
      groundPt: null,
      wallAhead: false,
      touched: new Set(),
    };
    this.hit = {
      point: { x: 0, y: 0, z: 0 },
      band: "side",
      body: null,
      dynamic: false,
      collider: -1,
    };
  }

  /** teleport: the body is there now, and stays there next step */
  place(pos: Vec3) {
    const at = { x: pos.x, y: pos.y + this.lift, z: pos.z };
    this.body.setTranslation(at, true);
    this.body.setNextKinematicTranslation(at);
  }
  /** the body follows a scripted position on the next physics step */
  follow(pos: Vec3) {
    this.body.setNextKinematicTranslation({
      x: pos.x,
      y: pos.y + this.lift,
      z: pos.z,
    });
  }
  /** snapping down steps and slopes — off while the policy owns the vertical */
  snap(on: boolean) {
    if (on) {
      this.controller.enableSnapToGround(this.spec.snap);
    } else {
      this.controller.disableSnapToGround();
    }
  }
  ray(from: Vec3, dir: Vec3, len: number) {
    return this.world.castRay(
      new RAPIER.Ray(from, dir),
      len,
      true,
      undefined,
      this.spec.rayFilter,
      this.collider
    );
  }

  update(state: S, dt: number, input: I, camYaw: number) {
    const { policy } = this;
    if (!policy.before(state, input, camYaw, dt)) {
      return;
    }
    const frame = this.solve(state, dt);
    this.probeGround(state, frame);
    policy.moved?.(state, frame);
    if (state.grounded && !state.floating) {
      if (state.vel.y < 0) {
        state.vel.y = 0;
      }
      policy.stand?.(
        state,
        frame.wasGrounded ? null : state.fallFrom - state.pos.y,
        frame
      );
      state.fallFrom = state.pos.y;
    } else {
      if (frame.wasGrounded) {
        state.fallFrom = state.pos.y;
      }
      state.fallFrom = Math.max(state.fallFrom, state.pos.y);
    }
    this.ride(state, dt, frame.groundPt);
    policy.after?.(state, frame);
  }

  // run the character controller, then sort out what it touched
  private solve(state: S, dt: number) {
    const want = {
      x: state.vel.x * dt + state.carry.x,
      y: state.vel.y * dt + state.carry.y,
      z: state.vel.z * dt + state.carry.z,
    };
    const { controller } = this;
    controller.computeColliderMovement(
      this.collider,
      want,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      this.spec.filter
    );
    const moved = controller.computedMovement();
    const { frame } = this;
    frame.dt = dt;
    frame.wasGrounded = state.grounded;
    frame.fallV = state.vel.y;
    frame.horizSpeed = Math.hypot(state.vel.x, state.vel.z);
    frame.groundPt = null;
    frame.wallAhead = false;
    frame.touched.clear();
    state.grounded = controller.computedGrounded();
    state.groundBody = null;
    for (let i = 0; i < controller.numComputedCollisions(); i += 1) {
      this.contact(state, controller.computedCollision(i), frame);
    }
    if (
      state.vel.y > 0 &&
      moved.y < want.y - 1e-3 &&
      !state.grounded &&
      !state.floating
    ) {
      state.vel.y = 0;
    }
    // Rapier's controller never settles a resting capsule: it hops a tenth of
    // a millimetre between heights (and creeps on slopes), and the snapped
    // picture of a camera following that flickers. Standing still holds.
    if (
      state.grounded &&
      frame.wasGrounded &&
      want.x === 0 &&
      want.z === 0 &&
      state.carry.y === 0 &&
      Math.abs(moved.x) + Math.abs(moved.y) + Math.abs(moved.z) < REST
    ) {
      this.follow(state.pos);
      return frame;
    }
    state.pos.x += moved.x;
    state.pos.y += moved.y;
    state.pos.z += moved.z;
    this.follow(state.pos);
    return frame;
  }

  private contact(
    state: S,
    collision: R.CharacterCollision | null,
    frame: MoveFrame<R.RigidBody>
  ) {
    if (!collision?.collider) {
      return;
    }
    const { hit } = this;
    hit.point = {
      x: collision.witness2.x,
      y: collision.witness2.y,
      z: collision.witness2.z,
    };
    hit.body = collision.collider.parent();
    hit.dynamic = hit.body?.isDynamic() ?? false;
    hit.collider = collision.collider.handle;
    hit.band = contactBand(hit.point.y - state.pos.y, this.height);
    if (hit.band === "feet") {
      if (hit.dynamic) {
        state.groundBody = hit.body;
        frame.groundPt = hit.point;
      }
    } else if (hit.band === "head") {
      if (state.vel.y > 0) {
        state.vel.y = 0; // bump your head
      }
      return;
    } else {
      const offX = hit.point.x - state.pos.x,
        offZ = hit.point.z - state.pos.z,
        dist = Math.hypot(offX, offZ) || 1;
      if (
        Math.sin(state.facing) * (offX / dist) +
          Math.cos(state.facing) * (offZ / dist) >
        0.5
      ) {
        frame.wallAhead = true;
      }
    }
    this.policy.contact?.(state, hit, frame);
  }

  // what's underfoot (snapping to the ground doesn't report a contact, so look)
  private probeGround(state: S, frame: MoveFrame<R.RigidBody>) {
    if (!state.grounded || state.groundBody) {
      return;
    }
    for (const [offX, offZ] of PROBE) {
      const from = {
        x: state.pos.x + offX,
        y: state.pos.y + 0.25,
        z: state.pos.z + offZ,
      };
      const hit = this.ray(from, { x: 0, y: -1, z: 0 }, 0.6);
      const body = hit?.collider.parent();
      if (hit && body?.isDynamic()) {
        state.groundBody = body;
        frame.groundPt = { x: from.x, y: from.y - hit.timeOfImpact, z: from.z };
        return;
      }
      if (hit) {
        return;
      }
    }
  }

  // standing on something that moves: ride along with it, and press down on it
  private ride(state: S, dt: number, groundPt: Vec3 | null) {
    state.carry.x = 0;
    state.carry.y = 0;
    state.carry.z = 0;
    const body = state.groundBody as R.RigidBody | null;
    if (body && groundPt) {
      const v = body.velocityAtPoint(groundPt);
      state.carry.x = v.x * dt;
      state.carry.y = Math.min(0, v.y) * dt;
      state.carry.z = v.z * dt;
      const { mass, gravity, press } = this.spec;
      body.applyImpulseAtPoint(
        { x: 0, y: -mass * gravity * dt * press, z: 0 },
        groundPt,
        true
      );
    }
  }
}
