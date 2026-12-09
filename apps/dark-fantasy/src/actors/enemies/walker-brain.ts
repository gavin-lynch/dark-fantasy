// The walkers' brains, thralls and brutes: buried, idle, chasing, striking
// and going home, the step that moves them, the strike and the brute's slam.
import type { Enemies } from "./enemies.ts";
import { placeFoe } from "./posing.ts";
import type { Prop } from "@df/sim/physics.ts";
import { turnAt } from "@df/core/motion/locomotion.ts";
import * as THREE from "three";
import { damp, wrapA } from "@df/core/math/scalar.ts";
import { GRAVITY, RAPIER } from "@df/sim/rapier.ts";
import { LEASH } from "../../content/foe-kinds.ts";
import type { WalkerFoe, WalkerIntent } from "./types.ts";
import { isKnockable } from "@df/runtime/combat/hit.ts";

// ---- thralls and brutes ----
export function think(
  foes: Enemies,
  foe: WalkerFoe,
  dt: number,
  _t: number,
  able: boolean
) {
  const { K: stats } = foe,
    { player } = foes,
    playerPos = player.pos;
  const dx = playerPos.x - foe.pos.x,
    dz = playerPos.z - foe.pos.z,
    dy = playerPos.y - foe.pos.y,
    dist = Math.hypot(dx, dz),
    toP = Math.atan2(dx, dz);
  const homeD = Math.hypot(foe.home.x - foe.pos.x, foe.home.z - foe.pos.z),
    sees = able && dist < stats.sight && Math.abs(dy) < 4;
  const intent: WalkerIntent = {
    want: 0,
    face: null,
    turn: stats.turn,
    dy,
    dist,
    toP,
    homeD,
    sees,
    able,
  };
  thinkState(foes, foe, intent);
  const { turn } = intent;
  let { want } = intent;
  if (intent.face !== null) {
    foe.yaw = turnAt(foe.yaw, intent.face, turn, dt);
  }
  // walk: ease toward the wanted speed along the facing; knock-back dies away; keep off ledges and deep water
  const faceX = Math.sin(foe.yaw),
    faceZ = Math.cos(foe.yaw);
  if (want > 0 && !foes.safe(foe, faceX, faceZ)) {
    want = 0;
  }
  const wantVX = faceX * want,
    wantVZ = faceZ * want,
    blend = damp(foe.state === "strike" ? 12 : 7, dt);
  foe.vel.x += (wantVX - foe.vel.x) * blend;
  foe.vel.z += (wantVZ - foe.vel.z) * blend;
  if (foe.state === "rise" || foe.state === "buried") {
    foe.vel.set(0, 0, 0);
    placeFoe(foe);
    return;
  }
  moveThrall(foes, foe, dt);
}

// gravity, collision, and the kinematic body follow
export function moveThrall(foes: Enemies, foe: WalkerFoe, dt: number) {
  if (!(foe.col && foe.body)) {
    throw new Error("a thrall or brute always has its capsule while it moves");
  }
  const { K: stats } = foe;
  foe.vel.y = foe.grounded ? -1 : Math.max(-25, foe.vel.y - GRAVITY * dt);
  const move = { x: foe.vel.x * dt, y: foe.vel.y * dt, z: foe.vel.z * dt };
  foes.controller.computeColliderMovement(
    foe.col,
    move,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    foes.filter
  );
  const moved = foes.controller.computedMovement();
  foe.grounded = foes.controller.computedGrounded();
  foe.pos.x += moved.x;
  foe.pos.y += moved.y;
  foe.pos.z += moved.z;
  if (foe.pos.y < -6) {
    foe.pos.copy(foe.home);
    foe.vel.set(0, 0, 0);
  }
  foe.body.setNextKinematicTranslation({
    x: foe.pos.x,
    y: foe.pos.y + stats.half + stats.rad,
    z: foe.pos.z,
  });
  foe.speed = Math.hypot(moved.x, moved.z) / dt;
  placeFoe(foe);
}

// one state's thinking: sets the wanted speed, facing and turn rate in c, and moves between states
export function thinkState(
  foes: Enemies,
  foe: WalkerFoe,
  intent: WalkerIntent
) {
  switch (foe.state) {
    case "buried":
      return thinkBuried(foes, foe, intent);
    case "rise":
      intent.face = intent.toP;
      intent.turn = 2;
      if (foe.st > 1.5) {
        foes.set(foe, "chase");
      }
      return;
    case "idle":
      return thinkIdle(foes, foe, intent);
    case "alert":
      intent.face = intent.toP;
      if (foe.st > 0.5) {
        foes.set(foe, "chase");
      }
      return;
    case "chase":
      return thinkChase(foes, foe, intent);
    case "windup":
      intent.face = intent.toP;
      intent.turn = foe.kind === "brute" ? 1.2 : 2.5;
      if (foe.st > foe.K.wind) {
        foes.set(foe, "strike");
      }
      return;
    case "strike":
      return thinkStrike(foes, foe, intent);
    case "recover":
      if (foe.st > foe.K.rec) {
        foe.cd = 0.5 + foe.r() * 0.9;
        foes.set(foe, "chase");
      }
      return;
    case "stagger":
      if (foe.st > foe.K.stag) {
        foe.cd = Math.max(foe.cd, 0.35);
        foes.set(foe, "chase");
      }
      return;
    case "return":
      return thinkReturn(foes, foe, intent);
    default:
  }
}

export function thinkBuried(
  foes: Enemies,
  foe: WalkerFoe,
  intent: WalkerIntent
) {
  if (intent.able && intent.dist < 8.5 && Math.abs(intent.dy) < 3) {
    foes.set(foe, "rise");
    if (!foe.col) {
      throw new Error("a buried thrall always has its capsule");
    }
    foe.col.setEnabled(true);
    foe.yaw = intent.toP;
  }
}

export function thinkIdle(foes: Enemies, foe: WalkerFoe, intent: WalkerIntent) {
  const { K: stats } = foe;
  if (intent.sees) {
    foes.set(foe, "alert");
    return;
  }
  if (!foe.wander || foe.st > foe.wander.t) {
    const angle = foe.r() * 6.28,
      radius = foe.r() * 4;
    foe.wander = {
      x: foe.home.x + Math.cos(angle) * radius,
      z: foe.home.z + Math.sin(angle) * radius,
      t: foe.st + 3 + foe.r() * 4,
    };
  }
  const toWanderX = foe.wander.x - foe.pos.x,
    toWanderZ = foe.wander.z - foe.pos.z;
  if (Math.hypot(toWanderX, toWanderZ) > 0.6 && foe.st < foe.wander.t - 1.5) {
    intent.want = stats.walk;
    intent.face = Math.atan2(toWanderX, toWanderZ);
  }
}

export function thinkChase(
  foes: Enemies,
  foe: WalkerFoe,
  intent: WalkerIntent
) {
  const { K: stats } = foe;
  if (!intent.able || intent.dist > stats.sight * 1.7 || intent.homeD > LEASH) {
    foes.set(foe, "return");
    return;
  }
  intent.face = intent.toP;
  if (intent.dist > stats.reach * 0.8) {
    intent.want = stats.run;
  }
  if (
    intent.dist < stats.reach &&
    foe.cd <= 0 &&
    Math.abs(intent.dy) < 1.6 &&
    Math.abs(wrapA(intent.toP - foe.yaw)) < 0.5
  ) {
    foes.set(foe, "windup");
  }
}

export function thinkStrike(
  foes: Enemies,
  foe: WalkerFoe,
  intent: WalkerIntent
) {
  const { K: stats } = foe;
  intent.want = foe.st < stats.strike ? stats.lunge : 0;
  if (!foe.struck && foe.st > stats.strike * 0.5) {
    foe.struck = true;
    strike(foes, foe);
  }
  if (foe.st > stats.strike) {
    foes.set(foe, "recover");
  }
}

export function thinkReturn(
  foes: Enemies,
  foe: WalkerFoe,
  intent: WalkerIntent
) {
  const { K: stats } = foe;
  const toHomeX = foe.home.x - foe.pos.x,
    toHomeZ = foe.home.z - foe.pos.z;
  intent.want = stats.walk * 1.6;
  intent.face = Math.atan2(toHomeX, toHomeZ);
  if (intent.homeD < 1.2) {
    foe.hp = stats.hp;
    foes.set(foe, "idle");
  } else if (
    intent.sees &&
    intent.homeD < LEASH * 0.6 &&
    intent.dist < stats.sight * 0.8
  ) {
    foes.set(foe, "alert");
  }
}

// the blow lands: a cut in front (thralls), a slam that hits all round where the maul comes down (brutes)
export function strike(foes: Enemies, foe: WalkerFoe) {
  const { K: stats } = foe,
    { player } = foes,
    faceX = Math.sin(foe.yaw),
    faceZ = Math.cos(foe.yaw);
  if (foe.kind === "brute") {
    slam(foes, foe, faceX, faceZ);
    return;
  }
  const dx = player.pos.x - foe.pos.x,
    dz = player.pos.z - foe.pos.z,
    dist = Math.hypot(dx, dz);
  if (
    dist < stats.reach + 0.35 &&
    Math.abs(player.pos.y - foe.pos.y) < 1.5 &&
    (dist < 0.5 || (dx * faceX + dz * faceZ) / dist > 0.35)
  ) {
    player.hurt(stats.dmg, foe.pos, stats.knock, 4);
  }
}

export function slam(
  foes: Enemies,
  foe: WalkerFoe,
  faceX: number,
  faceZ: number
) {
  const { K: stats } = foe,
    { player } = foes;
  const impact = new THREE.Vector3(
    foe.pos.x + faceX * 2.0,
    foe.pos.y,
    foe.pos.z + faceZ * 2.0
  );
  foes.events.push({ slam: impact.clone() });
  if (
    Math.hypot(player.pos.x - impact.x, player.pos.z - impact.z) < 2.6 &&
    Math.abs(player.pos.y - impact.y) < 1.6
  ) {
    player.hurt(stats.dmg, impact, stats.knock, 7);
  }
  for (const prop of foes.phys.props) {
    slamProp(prop, impact);
  }
}

// a brute's slam knocks the props round where it lands
function slamProp(prop: Prop, center: THREE.Vector3) {
  if (!isKnockable(prop)) {
    return;
  }
  const propPos = prop.body.translation(),
    ddx = propPos.x - center.x,
    ddz = propPos.z - center.z,
    dist = Math.hypot(ddx, ddz);
  if (dist > 3.2 || Math.abs(propPos.y - center.y) > 1.5) {
    return;
  }
  const impulse = Math.min(prop.body.mass() * 6, 500);
  prop.body.wakeUp();
  prop.body.applyImpulse(
    {
      x: (ddx / (dist || 1)) * impulse * 0.6,
      y: impulse,
      z: (ddz / (dist || 1)) * impulse * 0.6,
    },
    true
  );
}
