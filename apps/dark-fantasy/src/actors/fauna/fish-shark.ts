// The mere's shark: it circles its stretch of water; a swimmer near it is
// stalked, charged and bitten, then it backs off before it tries again.
import * as THREE from "three";
import { turnAt } from "@df/core/motion/locomotion.ts";
import { damp } from "@df/core/math/scalar.ts";
import type { Timed } from "@df/core/time/timed.ts";
import { enter } from "@df/core/time/timed.ts";
import type { Timer } from "@df/core/time/timer.ts";
import type { Fish } from "./fish.ts";

export interface Shark
  extends Timed<"patrol" | "stalk" | "charge" | "retreat"> {
  m: THREE.Group;
  p: THREE.Vector3;
  yaw: number;
  th: number;
  wake: Timer;
  ph: number;
  jaw: number;
  away?: THREE.Vector3;
}

// the shark: circles its stretch of the mere; stalks a swimmer, charges, bites, backs off
export function sharkStep(mere: Fish, dt: number, t: number, inWater: boolean) {
  const { shark, player } = mere,
    playerPos = player.pos;
  shark.st += dt;
  const toP = new THREE.Vector3(
      playerPos.x - shark.p.x,
      0,
      playerPos.z - shark.p.z
    ),
    dist = toP.length();
  const { tgt, sp: speed } = sharkAim(mere, dt, inWater, toP, dist);
  // keep to water deep enough for it
  if (!mere.wet(tgt, 2.2)) {
    tgt.set(tgt.x * 0.7, 0, Math.max(tgt.z, 40));
  }
  const want = Math.atan2(tgt.x - shark.p.x, tgt.z - shark.p.z);
  shark.yaw = turnAt(shark.yaw, want, 1.6, dt);
  shark.p.x += Math.sin(shark.yaw) * speed * dt;
  shark.p.z += Math.cos(shark.yaw) * speed * dt;
  if (!mere.wet(shark.p, 1.8)) {
    shark.p.x -= Math.sin(shark.yaw) * speed * dt;
    shark.p.z -= Math.cos(shark.yaw) * speed * dt;
    shark.yaw += dt * 2;
  }
  shark.p.y = -0.62 + Math.sin(t * 0.8) * 0.04;
  shark.ph += dt * (2.5 + speed * 1.2);
  const { m: mesh } = shark;
  mesh.position.copy(shark.p);
  mesh.rotation.y = shark.yaw;
  mesh.rotation.z = Math.sin(shark.ph * 0.5) * 0.04;
  mesh.userData.tail.rotation.y = Math.sin(shark.ph) * 0.3;
  shark.jaw += ((shark.state === "charge" ? 1 : 0) - shark.jaw) * damp(6, dt);
  mesh.userData.jaw.rotation.x = shark.jaw * 0.5;
  // its fin's wake
  if (shark.wake.tick(dt * (speed / 2))) {
    mere.ripple?.(
      new THREE.Vector3(
        shark.p.x + Math.sin(shark.yaw) * 0.6,
        0,
        shark.p.z + Math.cos(shark.yaw) * 0.6
      ),
      speed > 4 ? 1.6 : 1.0
    );
  }
}

// where the shark is heading and how fast, switching its state as needed
export function sharkAim(
  mere: Fish,
  dt: number,
  inWater: boolean,
  toP: THREE.Vector3,
  dist: number
): { tgt: THREE.Vector3; sp: number } {
  const { shark } = mere;
  if (shark.state === "patrol") {
    return sharkPatrol(mere, dt, inWater, dist);
  }
  if (shark.state === "stalk") {
    return sharkStalk(mere, dt, inWater, dist);
  }
  if (shark.state === "charge") {
    return sharkCharge(mere, inWater, toP, dist);
  }
  const { away } = shark;
  if (!away) {
    throw new Error("sharkAim: retreating without a heading");
  }
  const tgt = shark.p.clone().addScaledVector(away, 8);
  if (shark.st > 4.5) {
    shark.state = "patrol";
    shark.th = Math.atan2(shark.p.z - 54, shark.p.x);
  }
  return { tgt, sp: 4 };
}

export function sharkPatrol(
  mere: Fish,
  dt: number,
  inWater: boolean,
  dist: number
) {
  const { shark } = mere;
  shark.th += dt * 0.085;
  const tgt = new THREE.Vector3(
    Math.cos(shark.th) * 24,
    0,
    54 + Math.sin(shark.th) * 11
  );
  if (inWater && dist < 14 && mere.player.downedT <= 0) {
    enter(shark, "stalk");
    mere.sfx?.sharkCue?.();
  }
  return { tgt, sp: 2.0 };
}

export function sharkStalk(
  mere: Fish,
  dt: number,
  inWater: boolean,
  dist: number
) {
  const { shark } = mere,
    playerPos = mere.player.pos;
  const angle =
    Math.atan2(shark.p.x - playerPos.x, shark.p.z - playerPos.z) + dt * 0.9;
  const tgt = new THREE.Vector3(
    playerPos.x + Math.sin(angle) * 5.5,
    0,
    playerPos.z + Math.cos(angle) * 5.5
  );
  if (!inWater || dist > 22) {
    enter(shark, "patrol");
  } else if (shark.st > 2.6) {
    enter(shark, "charge");
  }
  return { tgt, sp: 3.2 };
}

export function sharkCharge(
  mere: Fish,
  inWater: boolean,
  toP: THREE.Vector3,
  dist: number
) {
  const { shark } = mere,
    playerPos = mere.player.pos;
  const tgt = new THREE.Vector3(playerPos.x, 0, playerPos.z);
  if (dist < 1.7) {
    if (mere.player.hurt(1, shark.p, 6, 1.5)) {
      mere.splash?.(shark.p.clone().setY(0), true);
      mere.sfx?.chomp?.();
    }
    sharkRetreat(mere, toP);
  } else if (shark.st > 2.5 || !inWater) {
    sharkRetreat(mere, toP);
  }
  return { tgt, sp: 6.5 };
}

export function sharkRetreat(mere: Fish, toP: THREE.Vector3) {
  const { shark } = mere;
  enter(shark, "retreat");
  shark.away = toP.clone().normalize().multiplyScalar(-1);
}
