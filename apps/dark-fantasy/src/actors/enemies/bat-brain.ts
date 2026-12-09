// The bats' brains: hover at home, circle the knight, swoop, and the step
// that flies them.
import type { Enemies } from "./enemies.ts";
import { turnAt } from "@df/core/motion/locomotion.ts";
import * as THREE from "three";
import { LEASH } from "../../content/foe-kinds.ts";
import type { BatFoe, BatIntent, Foe } from "./types.ts";
import { arriveVel } from "@df/core/motion/steer.ts";

// ---- bats: hover at home, circle the knight, swoop ----
export function thinkBat(
  foes: Enemies,
  foe: BatFoe,
  dt: number,
  t: number,
  able: boolean
) {
  const { K: stats } = foe,
    { player } = foes,
    playerPos = player.pos,
    chest = new THREE.Vector3(playerPos.x, playerPos.y + 1.2, playerPos.z);
  const chestDist = foe.pos.distanceTo(chest),
    homeD = foe.pos.distanceTo(foe.home),
    sees = able && chestDist < stats.sight;
  const intent: BatIntent = {
    target: null,
    sp: 4,
    face: null,
    chest,
    d3: chestDist,
    homeD,
    sees,
    able,
  };
  batState(foes, foe, intent, dt, t);
  batMove(foes, foe, intent, dt);
}

// one bat state's thinking: sets the target point, speed and facing in c, and moves between states
export function batState(
  foes: Enemies,
  foe: BatFoe,
  intent: BatIntent,
  dt: number,
  t: number
) {
  switch (foe.state) {
    case "hover":
      batHover(foes, foe, intent, t);
      return;
    case "alert":
      intent.target = foe.pos.clone().setY(foe.pos.y + 0.3);
      intent.face = batToPlayer(foes, foe);
      if (foe.st > 0.4) {
        foes.set(foe, "circle");
        foe.circT = 1.3 + foe.r() * 1.5;
      }
      return;
    case "circle":
      batCircle(foes, foe, intent, dt, t);
      return;
    case "swoop":
      batSwoop(foes, foe, intent);
      return;
    case "climb":
      intent.target = new THREE.Vector3(
        foe.pos.x - Math.sin(foe.yaw) * 3,
        foes.player.pos.y + 4.5,
        foe.pos.z - Math.cos(foe.yaw) * 3
      );
      intent.sp = 6;
      if (foe.st > 0.8) {
        foes.set(foe, "circle");
        foe.circT = 1.2 + foe.r() * 1.8;
      }
      return;
    case "stagger":
      intent.target = foe.pos.clone();
      intent.sp = 1;
      if (foe.st > 0.3) {
        foes.set(foe, "circle");
      }
      return;
    case "return":
      intent.target = foe.home;
      intent.sp = 4.5;
      if (intent.homeD < 1.5) {
        foes.set(foe, "hover");
      } else if (intent.sees && intent.homeD < LEASH * 0.6) {
        foes.set(foe, "alert");
      }
      return;
    default:
  }
}

export function batToPlayer(foes: Enemies, foe: Foe) {
  const playerPos = foes.player.pos;
  return Math.atan2(playerPos.x - foe.pos.x, playerPos.z - foe.pos.z);
}

export function batHover(
  foes: Enemies,
  foe: BatFoe,
  intent: BatIntent,
  t: number
) {
  intent.target = new THREE.Vector3(
    foe.home.x + Math.cos(t * 0.6 + foe.seed) * 2.2,
    foe.home.y + Math.sin(t * 1.3 + foe.seed) * 0.5,
    foe.home.z + Math.sin(t * 0.6 + foe.seed) * 2.2
  );
  intent.sp = 2.5;
  if (intent.sees) {
    foes.set(foe, "alert");
  }
}

export function batCircle(
  foes: Enemies,
  foe: BatFoe,
  intent: BatIntent,
  dt: number,
  t: number
) {
  const playerPos = foes.player.pos;
  if (!intent.able || intent.homeD > LEASH) {
    foes.set(foe, "return");
    return;
  }
  foe.orbit += dt * 1.8;
  intent.target = new THREE.Vector3(
    playerPos.x + Math.cos(foe.orbit) * 3.6,
    playerPos.y + 2.6 + Math.sin(t * 2 + foe.seed) * 0.3,
    playerPos.z + Math.sin(foe.orbit) * 3.6
  );
  intent.sp = 7;
  intent.face = batToPlayer(foes, foe);
  if (foe.st > foe.circT) {
    foes.set(foe, "swoop");
  }
}

export function batSwoop(foes: Enemies, foe: BatFoe, intent: BatIntent) {
  intent.target = intent.chest;
  intent.sp = 10.5;
  intent.face = batToPlayer(foes, foe);
  if (!foe.struck && intent.d3 < 0.95) {
    foe.struck = true;
    foes.player.hurt(1, foe.pos, 5, 3);
    foes.set(foe, "climb");
  } else if (foe.st > 1.1) {
    foes.set(foe, "climb");
  }
}

// steer toward the target, keep above the ground, and face along the flight
export function batMove(
  foes: Enemies,
  foe: BatFoe,
  intent: BatIntent,
  dt: number
) {
  const { target, sp: speed } = intent;
  let { face } = intent;
  if (target) {
    const toTarget = target.clone().sub(foe.pos),
      gap = toTarget.length();
    arriveVel(
      foe.vel,
      toTarget,
      gap > 0.05 ? Math.min(speed, gap * 4) / gap : 0,
      foe.state === "swoop" ? 4 : 3,
      dt
    );
  }
  foe.pos.addScaledVector(foe.vel, dt);
  const floor = foes.world.H(foe.pos.x, foe.pos.z) + 0.7;
  if (foe.pos.y < floor) {
    foe.pos.y = floor;
    foe.vel.y = Math.max(0, foe.vel.y);
  }
  const flatSpeed = Math.hypot(foe.vel.x, foe.vel.z);
  if (face === null && flatSpeed > 0.5) {
    face = Math.atan2(foe.vel.x, foe.vel.z);
  }
  if (face !== null) {
    foe.yaw = turnAt(foe.yaw, face, 8, dt);
  }
  foe.speed = flatSpeed;
  foe.root.position.copy(foe.pos);
  foe.root.rotation.y = foe.yaw;
}
