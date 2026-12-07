// The knight's locomotion: Hollowmere's rules on kit's kinematic mover. Runs, jumps (buffer, coyote time,
// variable height), dash-rolls, skids, climbs onto ledges, pushes and knocks rigid bodies about, and swims: in
// deep water a buoyancy force floats the knight with the head out, strokes push through the water against drag,
// waves lift and drop, and holding dive goes under. Plus footsteps, the lean and the bank.
import * as THREE from "three";
import type { RigidBody } from "@dimforge/rapier3d-compat";
import { G, groups, flags, GRAVITY, waveY } from "@df/engine/physics.ts";
import type {
  Contact,
  LocomotionPolicy,
  MoveFrame,
} from "@df/engine/locomotion.ts";
import {
  accelToward,
  jumpGate,
  stickWish,
  turnToward,
} from "@df/engine/locomotion.ts";
import { damp, wrapA } from "@df/engine/motion.ts";
import { clamp } from "@df/engine/v3.ts";
import type { MoverSpec } from "@df/kit/mover.ts";
import type { Player, StepCtx, StepInput } from "../player.ts";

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
  filter: groups(G.CHAR, 0xff_ff),
  rayFilter: groups(G.CHAR, flags(G.STATIC, G.PROP, G.PLANK)),
  maxClimb: 50,
  minSlide: 56,
  step: { height: 0.45, width: 0.12 },
  snap: 0.35,
  mass: MASS,
  gravity: GRAVITY,
  press: 0.8,
};

// climb onto a ledge in front: find its top with a ray from above, take it if it's within reach
function tryMantle(k: Player, lo, hi, minTop = -99, check = false) {
  const fx = Math.sin(k.facing),
    fz = Math.cos(k.facing);
  for (const reach of [0.5, 0.75]) {
    const o = {
      x: k.pos.x + fx * reach,
      y: k.pos.y + hi + 0.4,
      z: k.pos.z + fz * reach,
    };
    const hit = k.ray(o, { x: 0, y: -1, z: 0 }, hi - lo + 0.4);
    if (!hit) {
      continue;
    }
    const top = o.y - hit.timeOfImpact;
    if (top < k.pos.y + lo || top > k.pos.y + hi || top < minTop) {
      continue;
    }
    if (k.ray({ x: o.x, y: top + 0.05, z: o.z }, { x: 0, y: 1, z: 0 }, 1.8)) {
      continue; // no room to stand
    }
    if (check) {
      return true;
    }
    k.mantle = {
      t: 0,
      from: k.pos.clone(),
      to: new THREE.Vector3(o.x + fx * 0.15, top + 0.02, o.z + fz * 0.15),
      dur: 0.42 + (top - k.pos.y) * 0.15,
    };
    k.vel.set(0, 0, 0);
    k.dashT = -1;
    k.sfx?.climb();
    return true;
  }
  return false;
}

// climbing onto a ledge: a short scripted move (up, then over), then back to normal
function mantleStep(k: Player, dt: number) {
  const M = k.mantle;
  M.t += dt / M.dur;
  const s = Math.min(1, M.t),
    up = Math.min(1, s / 0.6),
    over = Math.max(0, (s - 0.55) / 0.45),
    e = (x) => x * x * (3 - 2 * x);
  k.pos.set(
    M.from.x + (M.to.x - M.from.x) * e(over),
    M.from.y + (M.to.y - M.from.y) * e(up),
    M.from.z + (M.to.z - M.from.z) * e(over)
  );
  k.mover.follow(k.pos);
  if (s >= 1) {
    k.mantle = null;
    k.swim = false;
    k.dive = false;
    k.grounded = true;
    k.landT = 0.5;
    k.fallFrom = k.pos.y;
    k.mover.snap(true);
    k.climbOK = false;
  }
}

// into the water, or back out of it
function waterState(k: Player, depth: number) {
  if (!k.swim && depth > 1.2 && !(k.grounded && depth < 1.3)) {
    k.swim = true;
    k.dashT = -1;
    k.attack = null;
    k.drawnT = 0;
    k.mover.snap(false);
    if (k.vel.y < -3) {
      k.events.push({ splash: k.pos.clone(), big: k.vel.y < -7 });
      k.sfx?.splash();
      k.surprise = 0.5;
    }
    k.vel.y *= 0.3;
  } else if (k.swim && depth < 1.1 && k.grounded && k.vel.y < 0.5) {
    k.swim = false;
    k.mover.snap(true);
  }
}

function swimStep(k: Player, u: StepCtx) {
  const {
    dt,
    ctrl,
    wishX: wx,
    wishZ: wz,
    mag,
    horizSpeed0: hs0,
    surf,
    depth,
  } = u;
  // stroke-driven swimming: each stroke pushes, the water holds you back
  k.stroke += dt * (mag > 0.1 ? 7.5 : 4.5);
  const surge = 0.55 + 0.9 * Math.max(0, Math.sin(k.stroke));
  const thrust = mag * 6.2 * surge;
  k.vel.x += wx * thrust * dt;
  k.vel.z += wz * thrust * dt;
  const drag = Math.exp(-1.9 * dt);
  k.vel.x *= drag;
  k.vel.z *= drag;
  if (mag > 0.1) {
    k.facing = turnToward(k.facing, wx, wz, 6, dt);
  }
  // buoyancy: how much of him is under water sets the lift (he rides higher, flatter, once he's swimming
  // along); dive pushes down; the water damps it all
  const eq = FLOAT_D - 0.33 * clamp(hs0 / 2.5, 0, 1),
    sub = clamp(depth / eq, 0, 1.6);
  let ay = GRAVITY * (sub - 1);
  if (ctrl.diveHeld) {
    ay -= 15;
  }
  if (ctrl.jump && !k.dive && depth < 1.6 && !k.canClimb) {
    k.vel.y = 5.2;
    k.sfx?.splash(0.4);
    k.events.push({ splash: k.pos.clone(), big: false });
  }
  k.vel.y += ay * dt;
  k.vel.y *= Math.exp(-2.4 * dt);
  k.vel.y = clamp(k.vel.y, -5, 6);
  k.dive = surf - (k.pos.y + 1.62) > 0.06;
  seaCurrent(k, dt);
  if (k.dive) {
    k.underT += dt;
    if (Math.random() < dt * 4) {
      k.events.push({
        bubble: k.pos.clone().add(new THREE.Vector3(0, 1.6, 0)),
      });
    }
  } else {
    k.underT = 0;
  }
}

// far out at sea: a gentle current back toward the island
function seaCurrent(k: Player, dt: number) {
  const dx = k.pos.x,
    dz = k.pos.z - 12,
    dist = Math.hypot(dx, dz);
  if (dist > 52) {
    k.vel.x -= (dx / dist) * (dist - 52) * 0.8 * dt;
    k.vel.z -= (dz / dist) * (dist - 52) * 0.8 * dt;
  }
}

function walkStep(k: Player, u: StepCtx) {
  const { dt, ctrl, wishX: wx, wishZ: wz, mag } = u;
  startDash(k, ctrl, wx, wz, mag, dt);
  k.swordInput(ctrl, wx, wz, mag);
  if (k.dashT >= 0) {
    dashing(k, u);
  } else {
    runAccel(k, u);
  }
  k.skid = Math.max(0, k.skid - dt);
  jumpStep(k, ctrl, dt);
  k.vel.y = Math.max(
    -30,
    k.vel.y - GRAVITY * dt * (k.dashT >= 0 && k.vel.y < 0 ? 0.4 : 1)
  );
}

// dash roll: a burst along the way you face; once more in the air before you land
function startDash(k: Player, ctrl: StepInput, wx, wz, mag, dt) {
  k.dashCD -= dt;
  if (ctrl.dash && k.dashT < 0 && k.dashCD <= 0 && (k.grounded || k.airDash)) {
    if (mag > 0.1) {
      k.facing = Math.atan2(wx, wz);
    }
    k.dashT = 0;
    k.dashCD = 0.6;
    if (!k.grounded) {
      k.airDash = false;
      k.vel.y = Math.max(k.vel.y, 3.5);
    }
    k.vel.x = Math.sin(k.facing) * DASH_V;
    k.vel.z = Math.cos(k.facing) * DASH_V;
    k.sfx?.dash();
  }
}

function dashing(k: Player, u: StepCtx) {
  const { dt, wishX: wx, wishZ: wz, mag } = u;
  k.dashT += dt / DASH_T;
  if (mag > 0.1) {
    k.facing = turnToward(k.facing, wx, wz, 3, dt);
  }
  const sp = DASH_V * (1 - 0.35 * k.dashT);
  k.vel.x = Math.sin(k.facing) * sp;
  k.vel.z = Math.cos(k.facing) * sp;
  if (k.dashT >= 1) {
    k.dashT = -1;
  }
}

function runAccel(k: Player, u: StepCtx) {
  const { dt, wishX: wx, wishZ: wz, mag, horizSpeed0: hs0, depth } = u;
  const wading = depth > 0.2 && k.grounded;
  const top =
    RUN * mag * (wading ? 0.55 : 1) * (k.attack && k.grounded ? 0.18 : 1); // you plant your feet to swing
  // skid: let go or turn hard at a run and the feet slide before you stop
  const reverse =
    mag > 0.3 && hs0 > 4.5 && (k.vel.x * wx + k.vel.z * wz) / hs0 < -0.4;
  if (k.grounded && hs0 > 4.8 && (mag < 0.1 || reverse) && k.skid <= 0) {
    k.skid = 0.3;
    k.sfx?.skid();
    k.events.push({ dust: k.pos.clone() });
  }
  let rate = ACC_A;
  if (k.grounded) {
    rate = mag < 0.1 || k.skid > 0 ? DEC_G : ACC_G;
  }
  accelToward(k.vel, wx * top, wz * top, rate, dt);
  if (mag > 0.1 && k.skid <= 0 && !k.attack) {
    k.facing = turnToward(k.facing, wx, wz, 14, dt);
  }
}

// jump buffer, coyote time, variable jump height
function jumpStep(k: Player, ctrl: StepInput, dt: number) {
  if (jumpGate(k.jumpGate, ctrl.jump, k.grounded, dt)) {
    k.vel.y = JUMP_V;
    k.grounded = false;
    k.jumping = true;
    k.skid = 0;
    if (k.groundBody) {
      const v = k.groundBody.linvel();
      k.vel.x += v.x * 0.5;
      k.vel.z += v.z * 0.5;
    }
    k.sfx?.jump();
  }
  if (k.jumping && !ctrl.jumpHeld && k.vel.y > 2.5) {
    k.vel.y = 2.5;
    k.jumping = false;
  }
}

// push: give the body our speed along the contact, as hard as a kid can push (the roll hits much harder)
function push(k: Player, c: Contact<RigidBody>, prop, f: MoveFrame<RigidBody>) {
  const b = c.body,
    w = c.point;
  if (!c.dynamic || f.touched.has(b)) {
    return;
  }
  let dx = w.x - k.pos.x,
    dz = w.z - k.pos.z;
  const L = Math.hypot(dx, dz) || 1;
  dx /= L;
  dz /= L;
  const into = k.vel.x * dx + k.vel.z * dz;
  if (into < 0.2) {
    return;
  }
  f.touched.add(b);
  k.pushing = k.grounded && k.step.mag > 0.3 && k.dashT < 0;
  if (prop?.kind === "pot" && (k.dashT >= 0 || f.horizSpeed > 5.2)) {
    k.phys.breakPot(prop);
    return;
  }
  const bv = b.velocityAtPoint(w),
    rel = into - (bv.x * dx + bv.z * dz);
  if (rel <= 0) {
    return;
  }
  const mr = (b.mass() * MASS) / (b.mass() + MASS);
  let J = Math.min(mr * rel, PUSH_F * f.dt),
    Jy = 0;
  if (k.dashT >= 0) {
    J = Math.max(J, Math.min(b.mass(), 60) * 6);
    Jy = J * 0.35;
    k.sfx?.thud(0.7, "hit");
    k.dashT = Math.max(k.dashT, 0.75);
  }
  b.applyImpulseAtPoint(
    { x: dx * J, y: Jy, z: dz * J },
    { x: w.x, y: Math.min(w.y, k.pos.y + 0.9), z: w.z },
    true
  );
}

// climb out of the water onto something, or pull up onto a ledge you just missed
// (in the water: a ledge in reach shows a prompt, and jump climbs it)
function climbStep(k: Player, u: StepCtx, wallAhead: boolean) {
  const { dt, ctrl, mag, surf } = u;
  k.canClimb = false;
  if (k.swim && !k.dive) {
    k.climbProbe = (k.climbProbe || 0) - dt;
    if (k.climbProbe <= 0) {
      k.climbProbe = 0.12;
      k.climbOK = tryMantle(k, 0.6, 2.65, surf + 0.15, true);
    }
    k.canClimb = k.climbOK;
    if (k.canClimb && ctrl.jump) {
      tryMantle(k, 0.6, 2.65, surf + 0.15);
    }
  } else if (
    !(k.swim || k.grounded) &&
    k.vel.y < 1.5 &&
    mag > 0.3 &&
    wallAhead &&
    k.dashT < 0
  ) {
    tryMantle(k, 0.8, 1.75);
  }
}

// swimming nudges floating things about too
function nudgeFloaters(k: Player, hs: number) {
  for (const p of k.phys.props) {
    if (!p.float || p.kind === "boat" || p.kind === "plank") {
      continue;
    }
    const tr = p.body.translation(),
      dx = tr.x - k.pos.x,
      dz = tr.z - k.pos.z,
      d = Math.hypot(dx, dz);
    if (d < 0.9 && Math.abs(tr.y - (k.pos.y + 1.3)) < 0.9) {
      p.body.applyImpulse(
        { x: (dx / d) * hs * 0.6, y: 0, z: (dz / d) * hs * 0.6 },
        true
      );
    }
  }
}

// footsteps, and how the body leans and banks
function gait(k: Player, u: StepCtx, hs: number) {
  const { dt, mag, depth } = u;
  if (k.grounded && !k.swim && hs > 0.8 && k.dashT < 0) {
    const rw = clamp((hs - 2.4) / 2.2, 0, 1);
    k.stepT -= (dt * hs) / (0.6 + 0.575 * rw); // one per footfall
    if (k.stepT <= 0) {
      k.stepT = 1;
      let stepKind = "soft";
      if (depth > 0.15) {
        stepKind = "water";
      } else if (k.groundBody) {
        stepKind = "wood";
      }
      k.sfx?.step(stepKind);
    }
  }
  if (k.swim && mag > 0.1 && !k.dive) {
    const s = Math.sin(k.stroke);
    if (s > 0.97 && !k.strokeSnd) {
      k.sfx?.stroke();
      k.strokeSnd = true;
    }
    if (s < 0.5) {
      k.strokeSnd = false;
    }
  }
  const turn = wrapA(k.facing - k.prevFacing) / Math.max(dt, 1e-3);
  k.prevFacing = k.facing;
  k.bank +=
    (clamp(-turn * hs * 0.03, -0.35, 0.35) * (k.grounded ? 1 : 0.4) - k.bank) *
    damp(8, dt);
  k.accel +=
    (clamp(((hs - k.prevSpeed) / Math.max(dt, 1e-3)) * 0.012, -0.12, 0.2) -
      k.accel) *
    damp(6, dt);
  k.prevSpeed = hs;
  k.landT = Math.max(0, k.landT - dt * 5);
  k.surprise = Math.max(0, k.surprise - dt);
}

export const KNIGHT_LOCOMOTION: LocomotionPolicy<Player, StepInput, RigidBody> =
  {
    before: (k, inp, camYaw, dt) => {
      const ctrl =
        k.hurtT > 0 || k.downedT > 0
          ? { ...inp, x: 0, y: 0, jump: false, dash: false, attack: false }
          : inp; // reeling, or down
      const w = stickWish(ctrl.x, ctrl.y, camYaw);
      k.events.length = 0;
      if (k.mantle) {
        mantleStep(k, dt);
        return false;
      }
      const surf = waveY(k.pos.x, k.pos.z, k.t, k.w.waterY),
        depth = surf - k.pos.y;
      waterState(k, depth);
      const u: StepCtx = {
        dt,
        ctrl,
        wishX: w.x,
        wishZ: w.z,
        mag: w.mag,
        horizSpeed0: Math.hypot(k.vel.x, k.vel.z),
        surf,
        depth,
      };
      k.step = u;
      if (k.swim) {
        swimStep(k, u);
      } else {
        walkStep(k, u);
      }
      if (k.attack) {
        k.updateAttack(dt);
      }
      k.drawnT = Math.max(0, k.drawnT - dt);
      if (k.drawnT === 0 && k.sheathe) {
        k.sheathe = false;
        k.sfx?.sheathe();
      }
      k.pushing = false;
      return true;
    },
    contact: (k, c, f) => {
      const prop = k.phys.byCollider.get(c.collider);
      if (c.band === "feet") {
        if (prop?.kind === "pot" && f.fallV < -6) {
          k.phys.breakPot(prop); // stomp
        }
        return;
      }
      push(k, c, prop, f);
    },
    moved: (k, f) => climbStep(k, k.step, f.wallAhead),
    stand: (k, fall, f) => {
      // touching down: the landing squash, dust, how far you fell
      if (fall !== null) {
        k.landT = Math.min(1, 0.35 + Math.max(0, fall) * 0.18);
        k.sfx?.land(Math.min(1, Math.max(0.2, -f.fallV / 14)));
        if (fall > 2.5) {
          k.events.push({ dust: k.pos.clone() });
        }
      }
      k.jumping = false;
      k.airDash = true;
    },
    after: (k, f) => {
      const hs = f.horizSpeed;
      if (k.swim && hs > 0.5) {
        nudgeFloaters(k, hs);
      }
      k.safeT -= f.dt;
      if (
        k.grounded &&
        !k.groundBody &&
        !k.swim &&
        k.step.depth < 0 &&
        k.safeT <= 0
      ) {
        k.safePos.copy(k.pos);
        k.safeT = 0.3;
      }
      if (k.pos.y < -30) {
        k.respawn(k.safePos);
      }
      gait(k, k.step, hs);
    },
  };
