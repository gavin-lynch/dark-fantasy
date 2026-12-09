// The knight's sword: a swing turned toward what you push at or the nearest
// thing worth hitting, its lunge and slam, and what the blade meets (props
// knocked or broken, the dead and the trees, a wall that rings).
import { wrapA } from "@df/core/math/scalar.ts";
import type { Prop } from "@df/sim/physics.ts";
import * as THREE from "three";
import type { AttackSpec } from "@df/core/hero/channels.ts";
import { ATTACKS } from "./knight-clips.ts";
import type { HitSource, HitTarget } from "@df/runtime/combat/hit.ts";
import { inArc, isKnockable } from "@df/runtime/combat/hit.ts";
import type { Swing, Aim } from "./player-types.ts";
import type { Player } from "./player.ts";

// ---------- the sword ----------
// a swing turns you toward what you're pushing the stick at, or else toward the nearest thing worth hitting
export function startAttack(
  knight: Player,
  step: number,
  wishX: number,
  wishZ: number,
  mag: number
): Swing {
  if (mag > 0.2) {
    knight.facing = Math.atan2(wishX, wishZ);
  } else {
    const aim: Aim = { best: null, bd: 3.2 };
    aimAtFoes(knight, aim);
    aimAtProps(knight, aim);
    if (aim.best !== null) {
      knight.facing = aim.best;
    }
  }
  const swing: Swing = {
    step,
    t: 0,
    hit: new Set(),
    queued: false,
    lunged: false,
    swung: false,
  };
  knight.attack = swing;
  knight.drawnT = 3.0;
  knight.sheathe = true;
  if (step === 3) {
    knight.vel.y = Math.max(knight.vel.y, 2.5);
  }
  return swing;
}

export function aimAtFoes(knight: Player, aim: Aim) {
  for (const source of knight.hitSources) {
    for (const foe of source.targets()) {
      // enemies first: turn to the nearest one in front
      const dx = foe.pos.x - knight.pos.x,
        dz = foe.pos.z - knight.pos.z,
        dist = Math.hypot(dx, dz) - 0.5;
      const rankDist = dist + (source.aimBias ?? 0); // the dead before trees
      if (
        rankDist < aim.bd + 1 &&
        Math.abs(foe.pos.y - knight.pos.y) < 2.6 &&
        Math.abs(wrapA(Math.atan2(dx, dz) - knight.facing)) < 1.7
      ) {
        aim.bd = rankDist - 1;
        aim.best = Math.atan2(dx, dz);
      }
    }
  }
}

export function aimAtProps(knight: Player, aim: Aim) {
  for (const prop of knight.phys.props) {
    if (!isKnockable(prop)) {
      continue;
    }
    const propPos = prop.body.translation(),
      dx = propPos.x - knight.pos.x,
      dz = propPos.z - knight.pos.z,
      dist = Math.hypot(dx, dz);
    if (
      dist < aim.bd &&
      Math.abs(propPos.y - knight.pos.y - 0.6) < 1.6 &&
      Math.abs(wrapA(Math.atan2(dx, dz) - knight.facing)) < 1.4
    ) {
      aim.bd = dist;
      aim.best = Math.atan2(dx, dz);
    }
  }
}

/** `swing` is this.attack, which the caller has checked is set */
export function updateAttack(knight: Player, swing: Swing, dt: number) {
  const spec = ATTACKS[swing.step];
  swing.t += dt;
  const phase = swing.t / spec.dur;
  if (!swing.swung && phase > spec.win[0] - 0.08) {
    swing.swung = true;
    knight.sfx?.swing(swing.step);
  }
  // a step into the swing
  if (!swing.lunged && phase > spec.win[0] - 0.05 && knight.grounded) {
    swing.lunged = true;
    const lungeSpeed = swing.step === 2 ? 5.2 : 3.6;
    knight.vel.x += Math.sin(knight.facing) * lungeSpeed;
    knight.vel.z += Math.cos(knight.facing) * lungeSpeed;
  }
  if (swing.step === 3) {
    knight.vel.y = Math.max(knight.vel.y, -2.5); // the spin slash hangs a moment in the air
  }
  if (phase >= spec.win[0] && phase <= spec.win[1]) {
    swordHits(knight, swing, spec, phase);
  }
  if (swing.step === 2 && !swing.slam && phase > 0.56) {
    swing.slam = true;
    knight.events.push({
      slam: knight.pos
        .clone()
        .add(
          new THREE.Vector3(
            Math.sin(knight.facing) * 1.6,
            0,
            Math.cos(knight.facing) * 1.6
          )
        ),
    });
  }
  knight.drawnT = Math.max(knight.drawnT, 2.5);
  if (swing.t >= spec.dur) {
    if (swing.queued && knight.grounded) {
      const next = startAttack(
        knight,
        swing.step + 1,
        ...(knight.lastIn ?? ([0, 0, 0] as [number, number, number]))
      );
      next.chain = true;
    } // flows on from the last pose
    else {
      knight.attack = null;
    }
  }
}

// what the blade meets: props in the arc in front get knocked (and break if they're breakable); a wall rings
export function swordHits(
  knight: Player,
  swing: Swing,
  spec: AttackSpec,
  phase: number
) {
  const fwdX = Math.sin(knight.facing),
    fwdZ = Math.cos(knight.facing);
  for (const prop of knight.phys.props) {
    swordHitProp(knight, swing, spec, prop, fwdX, fwdZ);
  }
  // enemies: each once per swing, inside the same arc (a little more reach for their bodies)
  for (const source of knight.hitSources) {
    for (const foe of source.targets()) {
      swordHitFoe(knight, swing, spec, source, foe, fwdX, fwdZ);
    }
  }
  // the blade rings off a wall right in front
  if (!swing.rang && phase > (spec.win[0] + spec.win[1]) / 2) {
    swing.rang = true;
    const from = { x: knight.pos.x, y: knight.pos.y + 1.2, z: knight.pos.z },
      wallHit = knight.ray(from, { x: fwdX, y: 0, z: fwdZ }, 1.7);
    if (wallHit && !knight.phys.byCollider.get(wallHit.collider.handle)) {
      knight.events.push({
        clang: new THREE.Vector3(
          from.x + fwdX * wallHit.timeOfImpact,
          from.y,
          from.z + fwdZ * wallHit.timeOfImpact
        ),
      });
    }
  }
}

export function swordHitProp(
  knight: Player,
  swing: Swing,
  spec: AttackSpec,
  prop: Prop,
  fwdX: number,
  fwdZ: number
) {
  if (swing.hit.has(prop) || !prop.mesh || prop.kind === "plank") {
    return;
  }
  const propPos = prop.body.translation(),
    dx = propPos.x - knight.pos.x,
    dz = propPos.z - knight.pos.z,
    dy = propPos.y - knight.pos.y,
    dist = Math.hypot(dx, dz);
  if (dist > spec.reach || dy < -0.6 || dy > 2.4) {
    return;
  }
  if (dist > 0.3 && !inArc(dx, dz, dist, fwdX, fwdZ, spec.arc)) {
    return;
  }
  swing.hit.add(prop);
  const pushX = dist > 0.05 ? dx / dist : fwdX,
    pushZ = dist > 0.05 ? dz / dist : fwdZ,
    mass = prop.body.mass();
  const dmg = swing.step === 2 ? 2 : 1;
  prop.hp -= dmg;
  const hitPos = new THREE.Vector3(
    propPos.x - pushX * 0.25,
    propPos.y + 0.1,
    propPos.z - pushZ * 0.25
  );
  if (prop.hp <= 0 && prop.shard) {
    knight.phys.breakProp(prop, { x: pushX, z: pushZ });
    knight.events.push({
      hit: hitPos,
      kind: prop.kind,
      broke: true,
      power: spec.power,
    });
    return;
  }
  const deltaV = 7 * spec.power,
    impulse = Math.min(mass * deltaV, 900 * spec.power);
  prop.body.wakeUp();
  prop.body.applyImpulse(
    {
      x: pushX * impulse,
      y: impulse * (swing.step === 2 ? 0.25 : 0.45),
      z: pushZ * impulse,
    },
    true
  );
  prop.body.applyTorqueImpulse(
    {
      x: (Math.random() - 0.5) * impulse * 0.3,
      y: (Math.random() - 0.5) * impulse * 0.3,
      z: (Math.random() - 0.5) * impulse * 0.3,
    },
    true
  );
  knight.events.push({
    hit: hitPos,
    kind: prop.kind,
    broke: false,
    power: spec.power,
  });
}

export function swordHitFoe(
  knight: Player,
  swing: Swing,
  spec: AttackSpec,
  source: HitSource,
  foe: HitTarget,
  fwdX: number,
  fwdZ: number
) {
  if (swing.hit.has(foe)) {
    return;
  }
  const target =
    foe.kind === "bat"
      ? foe.pos
      : { x: foe.pos.x, y: foe.pos.y + 0.9, z: foe.pos.z };
  const dx = target.x - knight.pos.x,
    dz = target.z - knight.pos.z,
    dy = target.y - knight.pos.y,
    dist = Math.hypot(dx, dz),
    { rad } = foe.K;
  if (dist - rad > spec.reach || dy < -0.8 || dy > 3.0) {
    return;
  }
  if (dist > rad + 0.2 && !inArc(dx, dz, dist, fwdX, fwdZ, spec.arc)) {
    return;
  }
  swing.hit.add(foe);
  const pushX = dist > 0.05 ? dx / dist : fwdX,
    pushZ = dist > 0.05 ? dz / dist : fwdZ;
  const broke = source.hit(foe, {
    dir: { x: pushX, z: pushZ },
    power: spec.power,
    dmg: swing.step === 2 ? 2 : 1,
    step: swing.step,
  });
  knight.events.push({
    hit: new THREE.Vector3(
      target.x - pushX * 0.3,
      foe.kind === "bat" ? target.y : knight.pos.y + 1.1,
      target.z - pushZ * 0.3
    ),
    kind: foe.kind,
    broke,
    power: spec.power,
    foe: true,
  });
}
