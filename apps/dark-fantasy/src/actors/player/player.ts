// The player: the knight. Its body is sim's kinematic mover; how it runs, jumps, dash-rolls, skids, climbs,
// pushes and swims is the knight's LocomotionPolicy (locomotion.ts). This file is the rest of him:
// health and getting hurt; the sword is player-swing.ts, the picture (pose, skin, scarf, shade, blob shadow)
// player-picture.ts, the shapes player-types.ts.

import { decay } from "@df/core/anim/feel.ts";
import type { Vec3 } from "@df/core/math/vec3.ts";
import type { JumpGate } from "@df/core/motion/locomotion.ts";
import type { Physics } from "@df/sim/physics.ts";
import type { World } from "@df/sim/world.ts";
import type { HeroShape } from "@df/runtime/hero/rig.ts";
import type { Hero } from "@df/runtime/hero/rig.ts";
import { makeHero } from "@df/runtime/hero/rig.ts";
import { KinematicMover } from "@df/sim/mover.ts";
import { blobShadow } from "@df/runtime/fx/shadow.ts";
import type { RigidBody } from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { KNIGHT_LOCOMOTION, KNIGHT_MOVER } from "./locomotion.ts";
import type { HitSource } from "@df/runtime/combat/hit.ts";
import type {
  Swing,
  PlayerEvent,
  Mantle,
  StepInput,
  KnightSfx,
  StepCtx,
  PlayerWorld,
} from "./player-types.ts";
import { startAttack } from "./player-swing.ts";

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
  /** what the sword can hit, in order: the dead, then the trees (foes.ts) */
  hitSources: HitSource[];
  groundBody: RigidBody | null;
  grounded: boolean;
  groundY: number;
  hero: Hero;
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
    this.hitSources = [];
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
        startAttack(this, this.grounded ? 0 : 3, wishX, wishZ, mag);
      } else if (this.attack.step < 2 && this.attack.t > 0.06) {
        this.attack.queued = true; // buffered: a click any time in a swing chains the next
      }
    }
  }
}
