// The knight's locomotion: Hollowmere's rules on sim's kinematic mover. Runs, jumps (buffer, coyote time,
// variable height), dash-rolls, skids, climbs onto ledges, pushes and knocks rigid bodies about, and swims: in
// deep water a buoyancy force floats the knight with the head out, strokes push through the water against drag,
// waves lift and drop, and holding dive goes under. Plus footsteps, the lean and the bank.

import { decay } from "@df/core/anim/feel.ts";
import type {
  Contact,
  LocomotionPolicy,
  MoveFrame,
} from "@df/core/motion/locomotion.ts";
import {
  accelToward,
  jumpGate,
  stickWish,
  turnToward,
} from "@df/core/motion/locomotion.ts";
import { damp } from "@df/core/math/scalar.ts";
import { flags, GRAVITY, GROUP, groups } from "@df/sim/rapier.ts";
import { waveY } from "@df/sim/water.ts";
import { clamp } from "@df/core/math/scalar.ts";
import type { MoverSpec } from "@df/sim/mover.ts";
import type { RigidBody } from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { Prop } from "@df/sim/physics.ts";
import type { Mantle, StepCtx, StepInput } from "./player-types.ts";
import type { Player } from "./player.ts";
import { yawRate } from "@df/core/motion/steer.ts";
import { updateAttack } from "./player-swing.ts";

const JUMP_V = 7.8,
  RUN = 6.6,
  ACC_G = 40,
  DEC_G = 24,
  ACC_A = 15,
  MASS = 80;
const DASH_T = 0.4,
  DASH_V = 11.5,
  PUSH_F = 900;
const FLOAT_D = 1.3; // floats this deep (feet below the surface): chest in the water, helm out

export const KNIGHT_MOVER: MoverSpec = {
  radius: 0.32,
  half: 0.55,
  filter: groups(GROUP.CHAR, 0xff_ff),
  rayFilter: groups(GROUP.CHAR, flags(GROUP.STATIC, GROUP.PROP, GROUP.PLANK)),
  maxClimb: 50,
  minSlide: 56,
  step: { height: 0.45, width: 0.12 },
  snap: 0.35,
  mass: MASS,
  gravity: GRAVITY,
  press: 0.8,
};

// this frame's intent: `before` sets it, and the mover only calls the other hooks after `before` returns true
function stepOf(knight: Player): StepCtx {
  if (!knight.step) {
    throw new Error(
      "knight.step is read before the locomotion `before` hook ran"
    );
  }
  return knight.step;
}

// climb onto a ledge in front: find its top with a ray from above, take it if it's within reach
function tryMantle(
  knight: Player,
  lo: number,
  hi: number,
  minTop = -99,
  check = false
) {
  const fwdX = Math.sin(knight.facing),
    fwdZ = Math.cos(knight.facing);
  for (const reach of [0.5, 0.75]) {
    const probe = {
      x: knight.pos.x + fwdX * reach,
      y: knight.pos.y + hi + 0.4,
      z: knight.pos.z + fwdZ * reach,
    };
    const hit = knight.ray(probe, { x: 0, y: -1, z: 0 }, hi - lo + 0.4);
    if (!hit) {
      continue;
    }
    const top = probe.y - hit.timeOfImpact;
    if (top < knight.pos.y + lo || top > knight.pos.y + hi || top < minTop) {
      continue;
    }
    if (
      knight.ray(
        { x: probe.x, y: top + 0.05, z: probe.z },
        { x: 0, y: 1, z: 0 },
        1.8
      )
    ) {
      continue; // no room to stand
    }
    if (check) {
      return true;
    }
    knight.mantle = {
      t: 0,
      from: knight.pos.clone(),
      to: new THREE.Vector3(
        probe.x + fwdX * 0.15,
        top + 0.02,
        probe.z + fwdZ * 0.15
      ),
      dur: 0.42 + (top - knight.pos.y) * 0.15,
    };
    knight.vel.set(0, 0, 0);
    knight.dashT = -1;
    knight.sfx?.climb();
    return true;
  }
  return false;
}

// climbing onto a ledge: a short scripted move (up, then over), then back to normal
function mantleStep(knight: Player, mantle: Mantle, dt: number) {
  mantle.t += dt / mantle.dur;
  const prog = Math.min(1, mantle.t),
    up = Math.min(1, prog / 0.6),
    over = Math.max(0, (prog - 0.55) / 0.45),
    smooth = (x: number) => x * x * (3 - 2 * x);
  knight.pos.set(
    mantle.from.x + (mantle.to.x - mantle.from.x) * smooth(over),
    mantle.from.y + (mantle.to.y - mantle.from.y) * smooth(up),
    mantle.from.z + (mantle.to.z - mantle.from.z) * smooth(over)
  );
  knight.mover.follow(knight.pos);
  if (prog >= 1) {
    knight.mantle = null;
    knight.swim = false;
    knight.dive = false;
    knight.grounded = true;
    knight.landT = 0.5;
    knight.fallFrom = knight.pos.y;
    knight.mover.snap(true);
    knight.climbOK = false;
  }
}

// into the water, or back out of it
function waterState(knight: Player, depth: number) {
  if (!knight.swim && depth > 1.2 && !(knight.grounded && depth < 1.3)) {
    knight.swim = true;
    knight.dashT = -1;
    knight.attack = null;
    knight.drawnT = 0;
    knight.mover.snap(false);
    if (knight.vel.y < -3) {
      knight.events.push({
        splash: knight.pos.clone(),
        big: knight.vel.y < -7,
      });
      knight.sfx?.splash();
      knight.surprise = 0.5;
    }
    knight.vel.y *= 0.3;
  } else if (
    knight.swim &&
    depth < 1.1 &&
    knight.grounded &&
    knight.vel.y < 0.5
  ) {
    knight.swim = false;
    knight.mover.snap(true);
  }
}

function swimStep(knight: Player, ctx: StepCtx) {
  const { dt, ctrl, wishX, wishZ, mag, horizSpeed0: hs0, surf, depth } = ctx;
  // stroke-driven swimming: each stroke pushes, the water holds you back
  knight.stroke += dt * (mag > 0.1 ? 7.5 : 4.5);
  const surge = 0.55 + 0.9 * Math.max(0, Math.sin(knight.stroke));
  const thrust = mag * 6.2 * surge;
  knight.vel.x += wishX * thrust * dt;
  knight.vel.z += wishZ * thrust * dt;
  const drag = Math.exp(-1.9 * dt);
  knight.vel.x *= drag;
  knight.vel.z *= drag;
  if (mag > 0.1) {
    knight.facing = turnToward(knight.facing, wishX, wishZ, 6, dt);
  }
  // buoyancy: how much of him is under water sets the lift (he rides higher, flatter, once he's swimming
  // along); dive pushes down; the water damps it all
  const floatDepth = FLOAT_D - 0.33 * clamp(hs0 / 2.5, 0, 1),
    sub = clamp(depth / floatDepth, 0, 1.6);
  let liftY = GRAVITY * (sub - 1);
  if (ctrl.diveHeld) {
    liftY -= 15;
  }
  if (ctrl.jump && !knight.dive && depth < 1.6 && !knight.canClimb) {
    knight.vel.y = 5.2;
    knight.sfx?.splash(0.4);
    knight.events.push({ splash: knight.pos.clone(), big: false });
  }
  knight.vel.y += liftY * dt;
  knight.vel.y *= Math.exp(-2.4 * dt);
  knight.vel.y = clamp(knight.vel.y, -5, 6);
  knight.dive = surf - (knight.pos.y + 1.62) > 0.06;
  seaCurrent(knight, dt);
  if (knight.dive) {
    knight.underT += dt;
    if (Math.random() < dt * 4) {
      knight.events.push({
        bubble: knight.pos.clone().add(new THREE.Vector3(0, 1.6, 0)),
      });
    }
  } else {
    knight.underT = 0;
  }
}

// far out at sea: a gentle current back toward the island
function seaCurrent(knight: Player, dt: number) {
  const dx = knight.pos.x,
    dz = knight.pos.z - 12,
    dist = Math.hypot(dx, dz);
  if (dist > 52) {
    knight.vel.x -= (dx / dist) * (dist - 52) * 0.8 * dt;
    knight.vel.z -= (dz / dist) * (dist - 52) * 0.8 * dt;
  }
}

function walkStep(knight: Player, ctx: StepCtx) {
  const { dt, ctrl, wishX, wishZ, mag } = ctx;
  startDash(knight, ctrl, wishX, wishZ, mag, dt);
  knight.swordInput(ctrl, wishX, wishZ, mag);
  if (knight.dashT >= 0) {
    dashing(knight, ctx);
  } else {
    runAccel(knight, ctx);
  }
  knight.skid = decay(knight.skid, 1, dt);
  jumpStep(knight, ctrl, dt);
  knight.vel.y = Math.max(
    -30,
    knight.vel.y -
      GRAVITY * dt * (knight.dashT >= 0 && knight.vel.y < 0 ? 0.4 : 1)
  );
}

// dash roll: a burst along the way you face; once more in the air before you land
function startDash(
  knight: Player,
  ctrl: StepInput,
  wishX: number,
  wishZ: number,
  mag: number,
  dt: number
) {
  knight.dashCD -= dt;
  if (
    ctrl.dash &&
    knight.dashT < 0 &&
    knight.dashCD <= 0 &&
    (knight.grounded || knight.airDash)
  ) {
    if (mag > 0.1) {
      knight.facing = Math.atan2(wishX, wishZ);
    }
    knight.dashT = 0;
    knight.dashCD = 0.6;
    if (!knight.grounded) {
      knight.airDash = false;
      knight.vel.y = Math.max(knight.vel.y, 3.5);
    }
    knight.vel.x = Math.sin(knight.facing) * DASH_V;
    knight.vel.z = Math.cos(knight.facing) * DASH_V;
    knight.sfx?.dash();
  }
}

function dashing(knight: Player, ctx: StepCtx) {
  const { dt, wishX, wishZ, mag } = ctx;
  knight.dashT += dt / DASH_T;
  if (mag > 0.1) {
    knight.facing = turnToward(knight.facing, wishX, wishZ, 3, dt);
  }
  const speed = DASH_V * (1 - 0.35 * knight.dashT);
  knight.vel.x = Math.sin(knight.facing) * speed;
  knight.vel.z = Math.cos(knight.facing) * speed;
  if (knight.dashT >= 1) {
    knight.dashT = -1;
  }
}

function runAccel(knight: Player, ctx: StepCtx) {
  const { dt, wishX, wishZ, mag, horizSpeed0: hs0, depth } = ctx;
  const wading = depth > 0.2 && knight.grounded;
  const top =
    RUN *
    mag *
    (wading ? 0.55 : 1) *
    (knight.attack && knight.grounded ? 0.18 : 1); // you plant your feet to swing
  // skid: let go or turn hard at a run and the feet slide before you stop
  const reverse =
    mag > 0.3 &&
    hs0 > 4.5 &&
    (knight.vel.x * wishX + knight.vel.z * wishZ) / hs0 < -0.4;
  if (
    knight.grounded &&
    hs0 > 4.8 &&
    (mag < 0.1 || reverse) &&
    knight.skid <= 0
  ) {
    knight.skid = 0.3;
    knight.sfx?.skid();
    knight.events.push({ dust: knight.pos.clone() });
  }
  let rate = ACC_A;
  if (knight.grounded) {
    rate = mag < 0.1 || knight.skid > 0 ? DEC_G : ACC_G;
  }
  accelToward(knight.vel, wishX * top, wishZ * top, rate, dt);
  if (mag > 0.1 && knight.skid <= 0 && !knight.attack) {
    knight.facing = turnToward(knight.facing, wishX, wishZ, 14, dt);
  }
}

// jump buffer, coyote time, variable jump height
function jumpStep(knight: Player, ctrl: StepInput, dt: number) {
  if (jumpGate(knight.jumpGate, ctrl.jump, knight.grounded, dt)) {
    knight.vel.y = JUMP_V;
    knight.grounded = false;
    knight.jumping = true;
    knight.skid = 0;
    if (knight.groundBody) {
      const v = knight.groundBody.linvel();
      knight.vel.x += v.x * 0.5;
      knight.vel.z += v.z * 0.5;
    }
    knight.sfx?.jump();
  }
  if (knight.jumping && !ctrl.jumpHeld && knight.vel.y > 2.5) {
    knight.vel.y = 2.5;
    knight.jumping = false;
  }
}

// push: give the body our speed along the contact, as hard as a kid can push (the roll hits much harder)
function push(
  knight: Player,
  contact: Contact<RigidBody>,
  prop: Prop | undefined,
  frame: MoveFrame<RigidBody>
) {
  const { body, point } = contact;
  // a dynamic contact always has its body
  if (!(contact.dynamic && body) || frame.touched.has(body)) {
    return;
  }
  let dx = point.x - knight.pos.x,
    dz = point.z - knight.pos.z;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len;
  dz /= len;
  const into = knight.vel.x * dx + knight.vel.z * dz;
  if (into < 0.2) {
    return;
  }
  frame.touched.add(body);
  knight.pushing =
    knight.grounded && stepOf(knight).mag > 0.3 && knight.dashT < 0;
  if (prop?.kind === "pot" && (knight.dashT >= 0 || frame.horizSpeed > 5.2)) {
    knight.phys.breakProp(prop);
    return;
  }
  const bodyVel = body.velocityAtPoint(point),
    rel = into - (bodyVel.x * dx + bodyVel.z * dz);
  if (rel <= 0) {
    return;
  }
  const reducedMass = (body.mass() * MASS) / (body.mass() + MASS);
  let impulse = Math.min(reducedMass * rel, PUSH_F * frame.dt),
    impulseY = 0;
  if (knight.dashT >= 0) {
    impulse = Math.max(impulse, Math.min(body.mass(), 60) * 6);
    impulseY = impulse * 0.35;
    knight.sfx?.thud(0.7, "hit");
    knight.dashT = Math.max(knight.dashT, 0.75);
  }
  body.applyImpulseAtPoint(
    { x: dx * impulse, y: impulseY, z: dz * impulse },
    { x: point.x, y: Math.min(point.y, knight.pos.y + 0.9), z: point.z },
    true
  );
}

// climb out of the water onto something, or pull up onto a ledge you just missed
// (in the water: a ledge in reach shows a prompt, and jump climbs it)
function climbStep(knight: Player, ctx: StepCtx, wallAhead: boolean) {
  const { dt, ctrl, mag, surf } = ctx;
  knight.canClimb = false;
  if (knight.swim && !knight.dive) {
    knight.climbProbe = (knight.climbProbe || 0) - dt;
    if (knight.climbProbe <= 0) {
      knight.climbProbe = 0.12;
      knight.climbOK = tryMantle(knight, 0.6, 2.65, surf + 0.15, true);
    }
    knight.canClimb = knight.climbOK;
    if (knight.canClimb && ctrl.jump) {
      tryMantle(knight, 0.6, 2.65, surf + 0.15);
    }
  } else if (
    !(knight.swim || knight.grounded) &&
    knight.vel.y < 1.5 &&
    mag > 0.3 &&
    wallAhead &&
    knight.dashT < 0
  ) {
    tryMantle(knight, 0.8, 1.75);
  }
}

// swimming nudges floating things about too
function nudgeFloaters(knight: Player, speed: number) {
  for (const prop of knight.phys.props) {
    if (!prop.float || prop.kind === "boat" || prop.kind === "plank") {
      continue;
    }
    const bodyPos = prop.body.translation(),
      dx = bodyPos.x - knight.pos.x,
      dz = bodyPos.z - knight.pos.z,
      dist = Math.hypot(dx, dz);
    if (dist < 0.9 && Math.abs(bodyPos.y - (knight.pos.y + 1.3)) < 0.9) {
      prop.body.applyImpulse(
        { x: (dx / dist) * speed * 0.6, y: 0, z: (dz / dist) * speed * 0.6 },
        true
      );
    }
  }
}

// footsteps, and how the body leans and banks
function gait(knight: Player, ctx: StepCtx, speed: number) {
  const { dt, mag, depth } = ctx;
  if (knight.grounded && !knight.swim && speed > 0.8 && knight.dashT < 0) {
    const runBlend = clamp((speed - 2.4) / 2.2, 0, 1);
    knight.stepT -= (dt * speed) / (0.6 + 0.575 * runBlend); // one per footfall
    if (knight.stepT <= 0) {
      knight.stepT = 1;
      let stepKind = "soft";
      if (depth > 0.15) {
        stepKind = "water";
      } else if (knight.groundBody) {
        stepKind = "wood";
      }
      knight.sfx?.step(stepKind);
    }
  }
  if (knight.swim && mag > 0.1 && !knight.dive) {
    const strokePhase = Math.sin(knight.stroke);
    if (strokePhase > 0.97 && !knight.strokeSnd) {
      knight.sfx?.stroke();
      knight.strokeSnd = true;
    }
    if (strokePhase < 0.5) {
      knight.strokeSnd = false;
    }
  }
  const turn = yawRate(knight.facing, knight.prevFacing, dt);
  knight.prevFacing = knight.facing;
  knight.bank +=
    (clamp(-turn * speed * 0.03, -0.35, 0.35) * (knight.grounded ? 1 : 0.4) -
      knight.bank) *
    damp(8, dt);
  knight.accel +=
    (clamp(
      ((speed - knight.prevSpeed) / Math.max(dt, 1e-3)) * 0.012,
      -0.12,
      0.2
    ) -
      knight.accel) *
    damp(6, dt);
  knight.prevSpeed = speed;
  knight.landT = decay(knight.landT, 5, dt);
  knight.surprise = decay(knight.surprise, 1, dt);
}

export const KNIGHT_LOCOMOTION: LocomotionPolicy<Player, StepInput, RigidBody> =
  {
    before: (knight, inp, camYaw, dt) => {
      const ctrl =
        knight.hurtT > 0 || knight.downedT > 0
          ? { ...inp, x: 0, y: 0, jump: false, dash: false, attack: false }
          : inp; // reeling, or down
      const wish = stickWish(ctrl.x, ctrl.y, camYaw);
      knight.events.length = 0;
      if (knight.mantle) {
        mantleStep(knight, knight.mantle, dt);
        return false;
      }
      const surf = waveY(knight.pos.x, knight.pos.z, knight.t, knight.w.waterY),
        depth = surf - knight.pos.y;
      waterState(knight, depth);
      const ctx: StepCtx = {
        dt,
        ctrl,
        wishX: wish.x,
        wishZ: wish.z,
        mag: wish.mag,
        horizSpeed0: Math.hypot(knight.vel.x, knight.vel.z),
        surf,
        depth,
      };
      knight.step = ctx;
      if (knight.swim) {
        swimStep(knight, ctx);
      } else {
        walkStep(knight, ctx);
      }
      if (knight.attack) {
        updateAttack(knight, knight.attack, dt);
      }
      knight.drawnT = decay(knight.drawnT, 1, dt);
      if (knight.drawnT === 0 && knight.sheathe) {
        knight.sheathe = false;
        knight.sfx?.sheathe();
      }
      knight.pushing = false;
      return true;
    },
    contact: (knight, contact, frame) => {
      const prop = knight.phys.byCollider.get(contact.collider);
      if (contact.band === "feet") {
        if (prop?.kind === "pot" && frame.fallV < -6) {
          knight.phys.breakProp(prop); // stomp
        }
        return;
      }
      push(knight, contact, prop, frame);
    },
    moved: (knight, frame) =>
      climbStep(knight, stepOf(knight), frame.wallAhead),
    stand: (knight, fall, frame) => {
      // touching down: the landing squash, dust, how far you fell
      if (fall !== null) {
        knight.landT = Math.min(1, 0.35 + Math.max(0, fall) * 0.18);
        knight.sfx?.land(Math.min(1, Math.max(0.2, -frame.fallV / 14)));
        if (fall > 2.5) {
          knight.events.push({ dust: knight.pos.clone() });
        }
      }
      knight.jumping = false;
      knight.airDash = true;
    },
    after: (knight, frame) => {
      const speed = frame.horizSpeed;
      if (knight.swim && speed > 0.5) {
        nudgeFloaters(knight, speed);
      }
      knight.safeT -= frame.dt;
      if (
        knight.grounded &&
        !knight.groundBody &&
        !knight.swim &&
        stepOf(knight).depth < 0 &&
        knight.safeT <= 0
      ) {
        knight.safePos.copy(knight.pos);
        knight.safeT = 0.3;
      }
      if (knight.pos.y < -30) {
        knight.respawn(knight.safePos);
      }
      gait(knight, stepOf(knight), speed);
    },
  };
