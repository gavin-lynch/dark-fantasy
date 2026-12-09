// The player: the knight. Its body is sim's kinematic mover; how it runs, jumps, dash-rolls, skids, climbs,
// pushes and swims is the knight's LocomotionPolicy (locomotion.ts). This file is the rest of him:
// health and getting hurt, the sword, and the picture (pose, skin, scarf, shade, blob shadow).

import { decay } from "@df/core/anim/feel.ts";
import type { Vec3 } from "@df/core/math/vec3.ts";
import type { JumpGate } from "@df/core/motion/locomotion.ts";
import { damp, wrapA } from "@df/core/math/scalar.ts";
import type { Physics } from "@df/sim/physics.ts";
import { waveY } from "@df/sim/water.ts";
import { clamp } from "@df/core/math/scalar.ts";
import type { World } from "@df/sim/world.ts";
import type { HeroShape } from "@df/runtime/hero/rig.ts";
import { makeHero, skinHero } from "@df/runtime/hero/rig.ts";
import { updateScarf } from "@df/runtime/hero/cloth.ts";
import { KinematicMover } from "@df/sim/mover.ts";
import { blobShadow } from "@df/runtime/fx/shadow.ts";
import type { RigidBody } from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { AttackDef } from "./knight-clips.ts";
import { ATTACKS } from "./knight-clips.ts";
import type { KnightInput } from "../../presentation/policies/input.ts";
import { KNIGHT_LOCOMOTION, KNIGHT_MOVER } from "./locomotion.ts";

/** What Player reads of the world, structurally — the water surface and the
 * sun probe are the player's whole world-knowledge */
interface PlayerWorld {
  waterY: number;
  sunlit: (p: [number, number, number]) => boolean;
}

/** a rigid prop in the physics world (crates, pots, barrels...) */
export type Prop = Physics["props"][number];

/** the sounds the knight makes (the game's Sfx fits) */
export interface KnightSfx {
  climb: () => void;
  dash: () => void;
  jump: () => void;
  land: (intensity: number) => void;
  sheathe: () => void;
  skid: () => void;
  splash: (intensity?: number) => void;
  step: (kind: string) => void;
  stroke: () => void;
  swing: (step: number) => void;
  thud: (intensity: number, kind: string) => void;
}

/** something the sword can hit besides props: an enemy, or a tree */
export interface SwordTarget {
  pos: THREE.Vector3;
  kind?: string;
  tree?: boolean;
  K: { rad?: number };
}

/** how a sword hit on a target lands; true when it broke (killed/felled) it */
export type FoeHit = (
  foe: SwordTarget,
  dir: { x: number; z: number },
  power: number,
  dmg: number,
  step: number
) => boolean;

/** a swing in progress: which attack, how far in, and what it has done so far */
export interface Swing {
  step: number;
  t: number;
  hit: Set<Prop | SwordTarget>;
  queued: boolean;
  lunged: boolean;
  swung: boolean;
  chain?: boolean;
  slam?: boolean;
  rang?: boolean;
}

/** a climb onto a ledge in progress: from where to where, how far along, how long it takes */
export interface Mantle {
  t: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  dur: number;
}

/** the nearest thing worth turning a swing toward: its heading, and how near it ranks */
interface Aim {
  best: number | null;
  bd: number;
}

export type StepInput = Pick<
  KnightInput,
  "x" | "y" | "jump" | "jumpHeld" | "dash" | "attack" | "diveHeld"
>;
/** this frame's intent as the locomotion hooks read it */
export interface StepCtx {
  dt: number;
  ctrl: StepInput;
  wishX: number;
  wishZ: number;
  mag: number;
  horizSpeed0: number;
  surf: number;
  depth: number;
}

// what the knight reports to the game through its event queue: each record
// carries one of the event fields, plus the modifiers that describe it
// (kind/power for hits, heavy/big for feels). shell/main.ts dispatches these.
export interface PlayerEvent {
  hit?: THREE.Vector3;
  hurt?: THREE.Vector3;
  clang?: THREE.Vector3;
  slam?: THREE.Vector3;
  splash?: THREE.Vector3;
  dust?: THREE.Vector3;
  bubble?: THREE.Vector3;
  kind?: string;
  broke?: boolean;
  power?: number;
  foe?: boolean;
  heavy?: boolean;
  big?: boolean;
  dmg?: number;
}

export class Player {
  accel: number;
  airDash: boolean;
  attack: Swing | null;
  bank: number;
  canClimb: boolean;
  carry: THREE.Vector3;
  climbOK: boolean;
  climbProbe: number;
  dashCD: number;
  dashT: number;
  dive: boolean;
  downedT: number;
  drawnT: number;
  events: PlayerEvent[];
  facing: number;
  fallFrom: number;
  foeHit: FoeHit;
  enemies: (() => SwordTarget[]) | null;
  groundBody: RigidBody | null;
  grounded: boolean;
  groundY: number;
  hero: ReturnType<typeof makeHero>;
  hp: number;
  hurtT: number;
  invulnT: number;
  jumpGate: JumpGate;
  jumping: boolean;
  landT: number;
  lastIn: [number, number, number] | null;
  lookAt: THREE.Vector3 | null;
  mantle: Mantle | null;
  maxHp: number;
  mover: KinematicMover<Player, StepInput>;
  phys: Physics;
  pos: THREE.Vector3;
  prevFacing: number;
  prevSpeed: number;
  pushing: boolean;
  root: THREE.Object3D;
  safePos: THREE.Vector3;
  safeT: number;
  shape: HeroShape;
  sfx: KnightSfx | null;
  shadow: THREE.Mesh;
  sheathe: boolean;
  skid: number;
  step: StepCtx | null;
  stepT: number;
  stroke: number;
  strokeSnd: boolean;
  sunUniform: { value: number };
  surprise: number;
  swim: boolean;
  t: number;
  talking: boolean;
  underT: number;
  vel: THREE.Vector3;
  w: PlayerWorld;

  constructor(
    scene: THREE.Scene,
    world: PlayerWorld | World,
    phys: Physics,
    atlas: THREE.Texture,
    spawn: THREE.Vector3,
    yaw: number,
    sfx: KnightSfx | null,
    shape: HeroShape
  ) {
    this.w = world;
    this.shape = shape;
    this.phys = phys;
    this.sfx = sfx;
    this.pos = spawn.clone();
    this.vel = new THREE.Vector3();
    this.facing = yaw;
    this.grounded = true;
    this.jumpGate = { buf: 0, coyote: 0 };
    this.landT = 0;
    this.jumping = false;
    this.dashT = -1;
    this.dashCD = 0;
    this.airDash = true;
    this.pushing = false;
    this.safePos = spawn.clone();
    this.safeT = 0;
    this.step = null;
    this.stepT = 0;
    this.fallFrom = spawn.y;
    this.carry = new THREE.Vector3();
    this.groundBody = null;
    this.groundY = spawn.y;
    this.swim = false;
    this.dive = false;
    this.stroke = 0;
    this.underT = 0;
    this.mantle = null;
    this.skid = 0;
    this.bank = 0;
    this.accel = 0;
    this.prevFacing = yaw;
    this.prevSpeed = 0;
    this.surprise = 0;
    this.talking = false;
    this.lookAt = null;
    this.events = [];
    this.sunUniform = { value: 1 };
    this.t = 0;
    this.attack = null;
    this.drawnT = 0; // the sword: the swing in progress, and how long it stays drawn
    this.maxHp = 8;
    this.hp = 8;
    this.invulnT = 0;
    this.hurtT = 0;
    this.downedT = 0; // health; a moment's grace after a hit; knocked down
    this.enemies = null;
    this.foeHit = () => false; // () => the enemies the sword can hit, and how a hit lands (enemies.js)
    this.sheathe = false;
    this.strokeSnd = false;
    this.canClimb = false;
    this.climbOK = false;
    this.climbProbe = 0;
    this.lastIn = null;
    this.mover = new KinematicMover(
      phys.world,
      spawn,
      KNIGHT_MOVER,
      KNIGHT_LOCOMOTION
    );
    this.hero = makeHero(scene, this.shape, { sunK: this.sunUniform });
    this.root = this.hero.root;
    this.shadow = blobShadow(atlas);
    scene.add(this.shadow);
  }

  /** swimming owns the vertical: no landing, no ceiling stop */
  get floating() {
    return this.swim;
  }

  respawn(position: THREE.Vector3Like, yaw?: number | null | undefined) {
    this.pos.copy(position);
    this.vel.set(0, 0, 0);
    // only an actual number claims the facing; null/undefined means
    // "keep looking where you looked" (the fall-respawn and the ?at=
    // override both arrive without one — a loose !== null let undefined
    // through, NaN'd the camera and culled the world)
    if (typeof yaw === "number") {
      this.facing = yaw;
    }
    this.grounded = true;
    this.dashT = -1;
    this.dashCD = 0;
    this.carry.set(0, 0, 0);
    this.groundBody = null;
    this.swim = false;
    this.dive = false;
    this.mantle = null;
    this.mover.snap(true);
    this.hurtT = 0;
    this.downedT = 0;
    this.attack = null;
    this.mover.place(position);
    for (const tail of this.hero.tails) {
      tail.init = false;
    }
  }
  ray(from: Vec3, dir: Vec3, len: number) {
    return this.mover.ray(from, dir, len);
  }

  // ---------- getting hurt ----------
  // a blow from `from`: knocked back and up, a moment's grace (and none at all while rolling: the roll dodges);
  // at no health left he goes down
  hurt(dmg: number, from: { x: number; z: number }, knock = 6, up = 4) {
    if (
      this.invulnT > 0 ||
      this.dashT >= 0 ||
      this.downedT > 0 ||
      this.hp <= 0 ||
      this.mantle
    ) {
      return false;
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.invulnT = 1.2;
    this.hurtT = 0.42;
    let dx = this.pos.x - from.x,
      dz = this.pos.z - from.z;
    const dist = Math.hypot(dx, dz) || 1;
    dx /= dist;
    dz /= dist;
    this.vel.x = dx * knock;
    this.vel.z = dz * knock;
    if (!this.swim) {
      this.vel.y = Math.max(this.vel.y, up);
      this.grounded = false;
    }
    this.facing = Math.atan2(-dx, -dz); // turned to face what hit him
    this.attack = null;
    this.events.push({ hurt: this.pos.clone(), dmg, heavy: knock > 9 });
    if (this.hp <= 0) {
      this.downedT = 2.8;
    }
    return true;
  }

  // ---------- the sword ----------
  // a swing turns you toward what you're pushing the stick at, or else toward the nearest thing worth hitting
  startAttack(step: number, wishX: number, wishZ: number, mag: number): Swing {
    const _A = ATTACKS[step];
    if (mag > 0.2) {
      this.facing = Math.atan2(wishX, wishZ);
    } else {
      const aim: Aim = { best: null, bd: 3.2 };
      this.aimAtFoes(aim);
      this.aimAtProps(aim);
      if (aim.best !== null) {
        this.facing = aim.best;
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
    this.attack = swing;
    this.drawnT = 3.0;
    this.sheathe = true;
    if (step === 3) {
      this.vel.y = Math.max(this.vel.y, 2.5);
    }
    return swing;
  }
  aimAtFoes(aim: Aim) {
    for (const foe of this.enemies?.() ?? []) {
      // enemies first: turn to the nearest one in front
      const dx = foe.pos.x - this.pos.x,
        dz = foe.pos.z - this.pos.z,
        dist = Math.hypot(dx, dz) - 0.5;
      const rankDist = dist + (foe.tree ? 1.2 : 0); // the dead before trees
      if (
        rankDist < aim.bd + 1 &&
        Math.abs(foe.pos.y - this.pos.y) < 2.6 &&
        Math.abs(wrapA(Math.atan2(dx, dz) - this.facing)) < 1.7
      ) {
        aim.bd = rankDist - 1;
        aim.best = Math.atan2(dx, dz);
      }
    }
  }
  aimAtProps(aim: Aim) {
    for (const prop of this.phys.props) {
      if (
        !prop.mesh ||
        prop.kind === "door" ||
        prop.kind === "plank" ||
        prop.kind === "boat"
      ) {
        continue;
      }
      const propPos = prop.body.translation(),
        dx = propPos.x - this.pos.x,
        dz = propPos.z - this.pos.z,
        dist = Math.hypot(dx, dz);
      if (
        dist < aim.bd &&
        Math.abs(propPos.y - this.pos.y - 0.6) < 1.6 &&
        Math.abs(wrapA(Math.atan2(dx, dz) - this.facing)) < 1.4
      ) {
        aim.bd = dist;
        aim.best = Math.atan2(dx, dz);
      }
    }
  }
  /** `swing` is this.attack, which the caller has checked is set */
  updateAttack(swing: Swing, dt: number) {
    const spec = ATTACKS[swing.step];
    swing.t += dt;
    const phase = swing.t / spec.dur;
    if (!swing.swung && phase > spec.win[0] - 0.08) {
      swing.swung = true;
      this.sfx?.swing(swing.step);
    }
    // a step into the swing
    if (!swing.lunged && phase > spec.win[0] - 0.05 && this.grounded) {
      swing.lunged = true;
      const lungeSpeed = swing.step === 2 ? 5.2 : 3.6;
      this.vel.x += Math.sin(this.facing) * lungeSpeed;
      this.vel.z += Math.cos(this.facing) * lungeSpeed;
    }
    if (swing.step === 3) {
      this.vel.y = Math.max(this.vel.y, -2.5); // the spin slash hangs a moment in the air
    }
    if (phase >= spec.win[0] && phase <= spec.win[1]) {
      this.swordHits(swing, spec, phase);
    }
    if (swing.step === 2 && !swing.slam && phase > 0.56) {
      swing.slam = true;
      this.events.push({
        slam: this.pos
          .clone()
          .add(
            new THREE.Vector3(
              Math.sin(this.facing) * 1.6,
              0,
              Math.cos(this.facing) * 1.6
            )
          ),
      });
    }
    this.drawnT = Math.max(this.drawnT, 2.5);
    if (swing.t >= spec.dur) {
      if (swing.queued && this.grounded) {
        const next = this.startAttack(
          swing.step + 1,
          ...(this.lastIn ?? ([0, 0, 0] as [number, number, number]))
        );
        next.chain = true;
      } // flows on from the last pose
      else {
        this.attack = null;
      }
    }
  }
  // what the blade meets: props in the arc in front get knocked (and break if they're breakable); a wall rings
  swordHits(swing: Swing, spec: AttackDef, phase: number) {
    const fwdX = Math.sin(this.facing),
      fwdZ = Math.cos(this.facing);
    for (const prop of this.phys.props) {
      this.swordHitProp(swing, spec, prop, fwdX, fwdZ);
    }
    // enemies: each once per swing, inside the same arc (a little more reach for their bodies)
    for (const foe of this.enemies?.() ?? []) {
      this.swordHitFoe(swing, spec, foe, fwdX, fwdZ);
    }
    // the blade rings off a wall right in front
    if (!swing.rang && phase > (spec.win[0] + spec.win[1]) / 2) {
      swing.rang = true;
      const from = { x: this.pos.x, y: this.pos.y + 1.2, z: this.pos.z },
        wallHit = this.ray(from, { x: fwdX, y: 0, z: fwdZ }, 1.7);
      if (wallHit && !this.phys.byCollider.get(wallHit.collider.handle)) {
        this.events.push({
          clang: new THREE.Vector3(
            from.x + fwdX * wallHit.timeOfImpact,
            from.y,
            from.z + fwdZ * wallHit.timeOfImpact
          ),
        });
      }
    }
  }
  swordHitProp(
    swing: Swing,
    spec: AttackDef,
    prop: Prop,
    fwdX: number,
    fwdZ: number
  ) {
    if (swing.hit.has(prop) || !prop.mesh || prop.kind === "plank") {
      return;
    }
    const propPos = prop.body.translation(),
      dx = propPos.x - this.pos.x,
      dz = propPos.z - this.pos.z,
      dy = propPos.y - this.pos.y,
      dist = Math.hypot(dx, dz);
    if (dist > spec.reach || dy < -0.6 || dy > 2.4) {
      return;
    }
    if (dist > 0.3 && (dx * fwdX + dz * fwdZ) / dist < Math.cos(spec.arc)) {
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
      this.phys.breakProp(prop, { x: pushX, z: pushZ });
      this.events.push({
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
    this.events.push({
      hit: hitPos,
      kind: prop.kind,
      broke: false,
      power: spec.power,
    });
  }
  swordHitFoe(
    swing: Swing,
    spec: AttackDef,
    foe: SwordTarget,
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
    const dx = target.x - this.pos.x,
      dz = target.z - this.pos.z,
      dy = target.y - this.pos.y,
      dist = Math.hypot(dx, dz),
      rad = foe.K.rad ?? 0.5;
    if (dist - rad > spec.reach || dy < -0.8 || dy > 3.0) {
      return;
    }
    if (
      dist > rad + 0.2 &&
      (dx * fwdX + dz * fwdZ) / dist < Math.cos(spec.arc)
    ) {
      return;
    }
    swing.hit.add(foe);
    const pushX = dist > 0.05 ? dx / dist : fwdX,
      pushZ = dist > 0.05 ? dz / dist : fwdZ;
    const broke = this.foeHit(
      foe,
      { x: pushX, z: pushZ },
      spec.power,
      swing.step === 2 ? 2 : 1,
      swing.step
    );
    this.events.push({
      hit: new THREE.Vector3(
        target.x - pushX * 0.3,
        foe.kind === "bat" ? target.y : this.pos.y + 1.1,
        target.z - pushZ * 0.3
      ),
      kind: foe.kind,
      broke,
      power: spec.power,
      foe: true,
    });
  }

  // inp: { x, y } move (camera relative), jump (pressed this step), jumpHeld, dash (pressed), diveHeld
  update(dt: number, inp: StepInput, camYaw: number, t: number) {
    this.t = t;
    this.invulnT = decay(this.invulnT, 1, dt);
    this.hurtT = decay(this.hurtT, 1, dt);
    if (this.downedT > 0) {
      this.downedT -= dt;
    }
    this.mover.update(this, dt, inp, camYaw);
  }

  swordInput(ctrl: StepInput, wishX: number, wishZ: number, mag: number) {
    // the sword: click to swing; click again in the back half of a swing to chain the next (three on the ground);
    // in the air it's one spinning slash
    this.lastIn = [wishX, wishZ, mag];
    if (ctrl.attack && !this.mantle && this.dashT < 0) {
      if (!this.attack) {
        this.startAttack(this.grounded ? 0 : 3, wishX, wishZ, mag);
      } else if (this.attack.step < 2 && this.attack.t > 0.06) {
        this.attack.queued = true; // buffered: a click any time in a swing chains the next
      }
    }
  }

  // the picture: pose and skin the knight, the scarf, the shade, the blob shadow
  animate(dt: number, t: number) {
    const groundSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.facing;
    let lookYaw: number | null = null,
      lookPitch = 0;
    if (this.lookAt) {
      const dx = this.lookAt.x - this.pos.x,
        dz = this.lookAt.z - this.pos.z,
        dist = Math.hypot(dx, dz);
      lookYaw = wrapA(Math.atan2(dx, dz) - this.facing);
      lookPitch = -clamp(
        Math.atan2(this.lookAt.y - (this.pos.y + 1.6), dist) * 0.6,
        -0.4,
        0.5
      );
      if (Math.abs(lookYaw) > 1.9) {
        lookYaw = null;
      }
    }
    const surf = waveY(this.pos.x, this.pos.z, t, this.w.waterY);
    const { anim } = this.hero;
    if (!anim) {
      throw new Error("makeHero always gives the hero an anim");
    }
    anim.update(dt, {
      speed: groundSpeed,
      grounded: this.grounded,
      vy: this.vel.y,
      land: this.landT,
      dash: this.dashT,
      push: this.pushing,
      skid: this.skid,
      bank: this.bank,
      accel: this.accel,
      swim: this.swim,
      dive: this.dive,
      divePitch: clamp(-this.vel.y * 0.12, -0.6, 0.6),
      strokePhase: this.stroke,
      mantle: this.mantle ? Math.min(1, this.mantle.t) : -1,
      lookYaw,
      lookPitch,
      talking: this.talking,
      surprise: this.surprise,
      t,
      drawn: this.drawnT > 0 && !this.swim,
      hurt: this.hurtT,
      down: this.downedT,
      attack: this.attack
        ? {
            step: this.attack.step,
            f: Math.min(1, this.attack.t / ATTACKS[this.attack.step].dur),
            w:
              (this.attack.chain ? 1 : Math.min(1, this.attack.t / 0.05)) *
              (this.attack.queued
                ? 1
                : Math.min(
                    1,
                    (ATTACKS[this.attack.step].dur - this.attack.t) / 0.12 +
                      0.15
                  )),
          }
        : null,
    });
    skinHero(this.hero);
    this.root.visible = !(
      this.invulnT > 0 &&
      this.hurtT <= 0 &&
      this.downedT <= 0 &&
      Math.floor(this.invulnT * 14) % 2 === 0
    ); // blink while the grace lasts

    const lit =
      this.w.sunlit([this.pos.x, this.pos.y + 1.5, this.pos.z]) && !this.dive
        ? 1
        : 0.15;
    this.sunUniform.value += (lit - this.sunUniform.value) * damp(8, dt);

    // what's underneath (anything: the ground, a crate, the boat)
    const hit = this.ray(
      { x: this.pos.x, y: this.pos.y + 0.6, z: this.pos.z },
      { x: 0, y: -1, z: 0 },
      14
    );
    const groundY = hit ? this.pos.y + 0.6 - hit.timeOfImpact : -99;
    this.groundY = groundY;
    const hgt = Math.max(0, this.pos.y - groundY),
      shadowScale = Math.max(0.4, 1.3 - hgt * 0.13);
    this.shadow.position.set(this.pos.x, groundY + 0.03, this.pos.z);
    this.shadow.scale.set(shadowScale, 1, shadowScale);
    this.shadow.visible = hit !== null && hgt < 8 && groundY > surf - 0.05;
    updateScarf(this.hero, dt, t, Math.max(groundY, -5), this.swim);
  }
}
