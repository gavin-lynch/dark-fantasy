// The kinematic mover: a capsule on Rapier's character controller (slopes,
// steps, snapping, sliding) and the solve loop around it. It sorts what the
// capsule touched into feet / head / side, rides and weighs down dynamic
// ground, tracks the fall for the landing, and leaves every rule — speeds,
// jumps, modes, what a push does — to the title's LocomotionPolicy.
import type * as R from "@dimforge/rapier3d-compat";
import { RAPIER } from "@df/engine/physics.ts";
import type { Vec3 } from "@df/engine/camera.ts";
import type {
  Contact,
  LocomotionPolicy,
  MoveFrame,
  MoverState,
} from "@df/engine/locomotion.ts";
import { contactBand } from "@df/engine/locomotion.ts";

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
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        spawn.x,
        spawn.y + this.lift,
        spawn.z
      )
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(spec.half, spec.radius)
        .setCollisionGroups(spec.filter)
        .setFriction(0),
      this.body
    );
    const cc = world.createCharacterController(0.02);
    cc.setUp({ x: 0, y: 1, z: 0 });
    cc.setMaxSlopeClimbAngle((spec.maxClimb * Math.PI) / 180);
    cc.setMinSlopeSlideAngle((spec.minSlide * Math.PI) / 180);
    cc.enableAutostep(spec.step.height, spec.step.width, true);
    cc.enableSnapToGround(spec.snap);
    cc.setApplyImpulsesToDynamicBodies(false); // pushing is the policy's, with its own strength
    cc.setSlideEnabled(true);
    this.controller = cc;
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
  place(p: Vec3) {
    const at = { x: p.x, y: p.y + this.lift, z: p.z };
    this.body.setTranslation(at, true);
    this.body.setNextKinematicTranslation(at);
  }
  /** the body follows a scripted position on the next physics step */
  follow(p: Vec3) {
    this.body.setNextKinematicTranslation({
      x: p.x,
      y: p.y + this.lift,
      z: p.z,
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
  ray(o: Vec3, d: Vec3, len: number) {
    return this.world.castRay(
      new RAPIER.Ray(o, d),
      len,
      true,
      undefined,
      this.spec.rayFilter,
      this.collider
    );
  }

  update(s: S, dt: number, input: I, camYaw: number) {
    const { policy } = this;
    if (!policy.before(s, input, camYaw, dt)) {
      return;
    }
    const f = this.solve(s, dt);
    this.probeGround(s, f);
    policy.moved?.(s, f);
    if (s.grounded && !s.floating) {
      if (s.vel.y < 0) {
        s.vel.y = 0;
      }
      policy.stand?.(s, f.wasGrounded ? null : s.fallFrom - s.pos.y, f);
      s.fallFrom = s.pos.y;
    } else {
      if (f.wasGrounded) {
        s.fallFrom = s.pos.y;
      }
      s.fallFrom = Math.max(s.fallFrom, s.pos.y);
    }
    this.ride(s, dt, f.groundPt);
    policy.after?.(s, f);
  }

  // run the character controller, then sort out what it touched
  private solve(s: S, dt: number) {
    const want = {
      x: s.vel.x * dt + s.carry.x,
      y: s.vel.y * dt + s.carry.y,
      z: s.vel.z * dt + s.carry.z,
    };
    const cc = this.controller;
    cc.computeColliderMovement(
      this.collider,
      want,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      this.spec.filter
    );
    const m = cc.computedMovement();
    const f = this.frame;
    f.dt = dt;
    f.wasGrounded = s.grounded;
    f.fallV = s.vel.y;
    f.horizSpeed = Math.hypot(s.vel.x, s.vel.z);
    f.groundPt = null;
    f.wallAhead = false;
    f.touched.clear();
    s.grounded = cc.computedGrounded();
    s.groundBody = null;
    for (let i = 0; i < cc.numComputedCollisions(); i += 1) {
      this.contact(s, cc.computedCollision(i), f);
    }
    if (s.vel.y > 0 && m.y < want.y - 1e-3 && !s.grounded && !s.floating) {
      s.vel.y = 0;
    }
    // Rapier's controller never settles a resting capsule: it hops a tenth of
    // a millimetre between heights (and creeps on slopes), and the snapped
    // picture of a camera following that flickers. Standing still holds.
    if (
      s.grounded &&
      f.wasGrounded &&
      want.x === 0 &&
      want.z === 0 &&
      s.carry.y === 0 &&
      Math.abs(m.x) + Math.abs(m.y) + Math.abs(m.z) < REST
    ) {
      this.follow(s.pos);
      return f;
    }
    s.pos.x += m.x;
    s.pos.y += m.y;
    s.pos.z += m.z;
    this.follow(s.pos);
    return f;
  }

  private contact(
    s: S,
    c: R.CharacterCollision | null,
    f: MoveFrame<R.RigidBody>
  ) {
    if (!c?.collider) {
      return;
    }
    const h = this.hit;
    h.point = { x: c.witness2.x, y: c.witness2.y, z: c.witness2.z };
    h.body = c.collider.parent();
    h.dynamic = h.body?.isDynamic() ?? false;
    h.collider = c.collider.handle;
    h.band = contactBand(h.point.y - s.pos.y, this.height);
    if (h.band === "feet") {
      if (h.dynamic) {
        s.groundBody = h.body;
        f.groundPt = h.point;
      }
    } else if (h.band === "head") {
      if (s.vel.y > 0) {
        s.vel.y = 0; // bump your head
      }
      return;
    } else {
      const ex = h.point.x - s.pos.x,
        ez = h.point.z - s.pos.z,
        L = Math.hypot(ex, ez) || 1;
      if (Math.sin(s.facing) * (ex / L) + Math.cos(s.facing) * (ez / L) > 0.5) {
        f.wallAhead = true;
      }
    }
    this.policy.contact?.(s, h, f);
  }

  // what's underfoot (snapping to the ground doesn't report a contact, so look)
  private probeGround(s: S, f: MoveFrame<R.RigidBody>) {
    if (!s.grounded || s.groundBody) {
      return;
    }
    for (const [ox, oz] of PROBE) {
      const o = { x: s.pos.x + ox, y: s.pos.y + 0.25, z: s.pos.z + oz };
      const hit = this.ray(o, { x: 0, y: -1, z: 0 }, 0.6);
      const b = hit?.collider.parent();
      if (hit && b?.isDynamic()) {
        s.groundBody = b;
        f.groundPt = { x: o.x, y: o.y - hit.timeOfImpact, z: o.z };
        return;
      }
      if (hit) {
        return;
      }
    }
  }

  // standing on something that moves: ride along with it, and press down on it
  private ride(s: S, dt: number, at: Vec3 | null) {
    s.carry.x = 0;
    s.carry.y = 0;
    s.carry.z = 0;
    const b = s.groundBody as R.RigidBody | null;
    if (b && at) {
      const v = b.velocityAtPoint(at);
      s.carry.x = v.x * dt;
      s.carry.y = Math.min(0, v.y) * dt;
      s.carry.z = v.z * dt;
      const { mass, gravity, press } = this.spec;
      b.applyImpulseAtPoint(
        { x: 0, y: -mass * gravity * dt * press, z: 0 },
        at,
        true
      );
    }
  }
}
