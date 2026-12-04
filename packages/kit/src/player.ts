// The player: the knight on Rapier's kinematic character controller. Runs, jumps (buffer, coyote time, variable
// height), dash-rolls, skids, climbs onto ledges, pushes and knocks rigid bodies about, rides on moving ones and
// weighs them down, and swims: in deep water a buoyancy force floats the knight with the head out, strokes push through
// the water against drag, waves lift and drop, and holding dive goes under. Plus the blob shadow and the camera.
import * as THREE from "three";
import { mat } from "@df/engine/ps1.ts";
import { tileUV } from "@df/engine/textures.ts";
import {
  RAPIER,
  G,
  groups,
  flags,
  GRAVITY,
  waveY,
} from "@df/engine/physics.ts";
import { makeHero, skinHero, updateScarf, ATTACKS } from "./hero.ts";
import type { HeroShape } from "./hero.ts";
import { damp, wrapA } from "@df/engine/motion.ts";
import { clamp } from "@df/engine/v3.ts";

const JUMP_V = 7.8,
  _RUN = 6.6,
  ACC_G = 40,
  DEC_G = 24,
  ACC_A = 15,
  R = 0.32,
  HALF = 0.55,
  MASS = 80;
const DASH_T = 0.4,
  DASH_V = 11.5,
  PUSH_F = 900;
const FLOAT_D = 1.3; // floats this deep (feet below the surface): chest in the water, helm out
const _w = new THREE.Vector3();

// a flat quad on the ground with the blob-shadow tile, drawn as B - F (the PS1's subtractive mode)
export function blobShadow(atlas) {
  const t = tileUV("shadow");
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5,
        -0.5, 0, -0.5,
      ],
      3
    )
  );
  g.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)
  );
  g.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      new Array(18).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3
    )
  );
  g.setAttribute(
    "tile",
    new THREE.Float32BufferAttribute(new Array(6).fill(t).flat(), 4)
  );
  const m = new THREE.Mesh(
    g,
    mat({
      map: atlas,
      tiled: true,
      mode: "unlit",
      blend: "sub",
      color: "#464646",
      decal: 2,
    })
  );
  m.renderOrder = 1;
  return m;
}

/** What Player reads of the world, structurally (the kit convention from
 * sword.ts: type what you need, the game satisfies it) — the water surface
 * and the sun probe are the player's whole world-knowledge */
interface PlayerWorld {
  waterY: number;
  sunlit: (p: [number, number, number]) => boolean;
}

interface StepInput {
  x: number;
  y: number;
  jump: boolean;
  jumpHeld: boolean;
  dash: boolean;
  attack: boolean;
  diveHeld: boolean;
}
interface StepCtx {
  dt: number;
  ctrl: StepInput;
  wishX: number;
  wishZ: number;
  mag: number;
  horizSpeed0: number;
  surf: number;
  depth: number;
}
interface BodyMove {
  wasGrounded: boolean;
  fallV: number;
  groundPt: { x: number; y: number; z: number } | null;
  sideHit: boolean;
  horizSpeed: number;
  pushed: Set<unknown>;
  dt: number;
  mag: number;
}

// what the knight reports to the game through its event queue: each record
// carries one of the event fields, plus the modifiers that describe it
// (kind/power for hits, heavy/big for feels). game/main.ts dispatches these.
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
  attack: {
    step: number;
    t: number;
    queued?: boolean;
    chain?: boolean;
    hit?: boolean | Set<unknown>;
    swung?: boolean;
    lunged?: boolean;
    slam?: boolean;
  } | null;
  bank: number;
  body: import("@dimforge/rapier3d-compat").RigidBody;
  canClimb: boolean;
  carry: THREE.Vector3;
  controller: import("@dimforge/rapier3d-compat").KinematicCharacterController;
  climbOK: boolean;
  climbProbe: number;
  collider: import("@dimforge/rapier3d-compat").Collider;
  coyote: number;
  dashCD: number;
  dashT: number;
  dive: boolean;
  downedT: number;
  drawnT: number;
  events: PlayerEvent[];
  facing: number;
  fallFrom: number;
  filter: number;
  foeHit: (...args: unknown[]) => boolean;
  enemies:
    | (() => Array<
        Record<string, unknown> & {
          pos: THREE.Vector3;
          rad?: number;
          kind?: string;
          K?: { r?: number; rad?: number };
        }
      >)
    | null;
  groundBody: import("@dimforge/rapier3d-compat").RigidBody | null;
  grounded: boolean;
  groundY: number;
  hero: ReturnType<typeof makeHero>;
  hp: number;
  hurtT: number;
  invulnT: number;
  jumpBuf: number;
  jumping: boolean;
  landT: number;
  lastIn: [number, number, number] | null;
  lookAt: THREE.Vector3 | null;
  mantle: {
    t: number;
    from: THREE.Vector3;
    to: THREE.Vector3;
    dur: number;
  } | null;
  maxHp: number;
  phys: import("@df/engine/physics.ts").Physics;
  pos: THREE.Vector3;
  prevFacing: number;
  prevSpeed: number;
  pushing: boolean;
  root: THREE.Object3D;
  safePos: THREE.Vector3;
  safeT: number;
  shape: HeroShape;
  sfx: { [k: string]: ((...a: unknown[]) => void) | undefined } | null;
  shadow: THREE.Mesh;
  sheathe: boolean;
  skid: number;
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

  constructor(scene, W, phys, atlas, spawn, yaw, sfx, shape) {
    this.w = W;
    this.shape = shape;
    this.phys = phys;
    this.sfx = sfx;
    this.pos = spawn.clone();
    this.vel = new THREE.Vector3();
    this.facing = yaw;
    this.grounded = true;
    this.coyote = 0;
    this.jumpBuf = 0;
    this.landT = 0;
    this.jumping = false;
    this.dashT = -1;
    this.dashCD = 0;
    this.airDash = true;
    this.pushing = false;
    this.safePos = spawn.clone();
    this.safeT = 0;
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
    const { world } = phys;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        spawn.x,
        spawn.y + HALF + R,
        spawn.z
      )
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(HALF, R)
        .setCollisionGroups(groups(G.CHAR, 0xff_ff))
        .setFriction(0),
      this.body
    );
    const cc = world.createCharacterController(0.02);
    cc.setUp({ x: 0, y: 1, z: 0 });
    cc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    cc.setMinSlopeSlideAngle((56 * Math.PI) / 180);
    cc.enableAutostep(0.45, 0.12, true);
    cc.enableSnapToGround(0.35);
    cc.setApplyImpulsesToDynamicBodies(false); // pushing is done by hand below, with a strength limit
    cc.setSlideEnabled(true);
    this.controller = cc;
    this.filter = groups(G.CHAR, 0xff_ff);
    this.hero = makeHero(scene, this.shape, { sunK: this.sunUniform });
    this.root = this.hero.root;
    this.shadow = blobShadow(atlas);
    scene.add(this.shadow);
  }

  respawn(p, yaw?) {
    this.pos.copy(p);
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
    this.controller?.enableSnapToGround(0.35);
    this.hurtT = 0;
    this.downedT = 0;
    this.attack = null;
    this.body.setTranslation({ x: p.x, y: p.y + HALF + R, z: p.z }, true);
    this.body.setNextKinematicTranslation({
      x: p.x,
      y: p.y + HALF + R,
      z: p.z,
    });
    for (const tl of this.hero.tails) {
      tl.init = false;
    }
  }
  ray(o, d, len) {
    return this.phys.world.castRay(
      new RAPIER.Ray(o, d),
      len,
      true,
      undefined,
      groups(G.CHAR, flags(G.STATIC, G.PROP, G.PLANK)),
      this.collider
    );
  }

  // climb onto a ledge in front: find its top with a ray from above, take it if it's within reach
  tryMantle(lo, hi, minTop = -99, check = false) {
    const fx = Math.sin(this.facing),
      fz = Math.cos(this.facing);
    for (const reach of [0.5, 0.75]) {
      const o = {
        x: this.pos.x + fx * reach,
        y: this.pos.y + hi + 0.4,
        z: this.pos.z + fz * reach,
      };
      const hit = this.ray(o, { x: 0, y: -1, z: 0 }, hi - lo + 0.4);
      if (!hit) {
        continue;
      }
      const top = o.y - hit.timeOfImpact;
      if (top < this.pos.y + lo || top > this.pos.y + hi || top < minTop) {
        continue;
      }
      if (
        this.ray({ x: o.x, y: top + 0.05, z: o.z }, { x: 0, y: 1, z: 0 }, 1.8)
      ) {
        continue; // no room to stand
      }
      if (check) {
        return true;
      }
      this.mantle = {
        t: 0,
        from: this.pos.clone(),
        to: new THREE.Vector3(o.x + fx * 0.15, top + 0.02, o.z + fz * 0.15),
        dur: 0.42 + (top - this.pos.y) * 0.15,
      };
      this.vel.set(0, 0, 0);
      this.dashT = -1;
      this.sfx?.climb();
      return true;
    }
    return false;
  }

  // ---------- getting hurt ----------
  // a blow from `from`: knocked back and up, a moment's grace (and none at all while rolling: the roll dodges);
  // at no health left he goes down
  hurt(dmg, from, knock = 6, up = 4) {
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
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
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
  startAttack(step, wx, wz, mag) {
    const _A = ATTACKS[step];
    if (mag > 0.2) {
      this.facing = Math.atan2(wx, wz);
    } else {
      const aim: { best: number | null; bd: number } = { best: null, bd: 3.2 };
      this.aimAtFoes(aim);
      this.aimAtProps(aim);
      if (aim.best !== null) {
        this.facing = aim.best;
      }
    }
    this.attack = {
      step,
      t: 0,
      hit: new Set(),
      queued: false,
      lunged: false,
      swung: false,
    };
    this.drawnT = 3.0;
    this.sheathe = true;
    if (step === 3) {
      this.vel.y = Math.max(this.vel.y, 2.5);
    }
  }
  aimAtFoes(aim) {
    for (const f of this.enemies?.() ?? []) {
      // enemies first: turn to the nearest one in front
      const dx = f.pos.x - this.pos.x,
        dz = f.pos.z - this.pos.z,
        d = Math.hypot(dx, dz) - 0.5;
      const dd = d + (f.tree ? 1.2 : 0); // the dead before trees
      if (
        dd < aim.bd + 1 &&
        Math.abs(f.pos.y - this.pos.y) < 2.6 &&
        Math.abs(wrapA(Math.atan2(dx, dz) - this.facing)) < 1.7
      ) {
        aim.bd = dd - 1;
        aim.best = Math.atan2(dx, dz);
      }
    }
  }
  aimAtProps(aim) {
    for (const p of this.phys.props) {
      if (
        !p.mesh ||
        p.kind === "door" ||
        p.kind === "plank" ||
        p.kind === "boat"
      ) {
        continue;
      }
      const tr = p.body.translation(),
        dx = tr.x - this.pos.x,
        dz = tr.z - this.pos.z,
        d = Math.hypot(dx, dz);
      if (
        d < aim.bd &&
        Math.abs(tr.y - this.pos.y - 0.6) < 1.6 &&
        Math.abs(wrapA(Math.atan2(dx, dz) - this.facing)) < 1.4
      ) {
        aim.bd = d;
        aim.best = Math.atan2(dx, dz);
      }
    }
  }
  updateAttack(dt) {
    const a = this.attack,
      A = ATTACKS[a.step];
    a.t += dt;
    const f = a.t / A.dur;
    if (!a.swung && f > A.win[0] - 0.08) {
      a.swung = true;
      this.sfx?.swing(a.step);
    }
    // a step into the swing
    if (!a.lunged && f > A.win[0] - 0.05 && this.grounded) {
      a.lunged = true;
      const v = a.step === 2 ? 5.2 : 3.6;
      this.vel.x += Math.sin(this.facing) * v;
      this.vel.z += Math.cos(this.facing) * v;
    }
    if (a.step === 3) {
      this.vel.y = Math.max(this.vel.y, -2.5); // the spin slash hangs a moment in the air
    }
    if (f >= A.win[0] && f <= A.win[1]) {
      this.swordHits(a, A, f);
    }
    if (a.step === 2 && !a.slam && f > 0.56) {
      a.slam = true;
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
    if (a.t >= A.dur) {
      if (a.queued && this.grounded) {
        this.startAttack(
          a.step + 1,
          ...(this.lastIn ?? ([0, 0, 0] as [number, number, number]))
        );
        this.attack.chain = true;
      } // flows on from the last pose
      else {
        this.attack = null;
      }
    }
  }
  // what the blade meets: props in the arc in front get knocked (and break if they're breakable); a wall rings
  swordHits(a, A, f) {
    const fx = Math.sin(this.facing),
      fz = Math.cos(this.facing);
    for (const p of this.phys.props) {
      this.swordHitProp(a, A, p, fx, fz);
    }
    // enemies: each once per swing, inside the same arc (a little more reach for their bodies)
    for (const fo of this.enemies?.() ?? []) {
      this.swordHitFoe(a, A, fo, fx, fz);
    }
    // the blade rings off a wall right in front
    if (!a.rang && f > (A.win[0] + A.win[1]) / 2) {
      a.rang = true;
      const o = { x: this.pos.x, y: this.pos.y + 1.2, z: this.pos.z },
        h = this.ray(o, { x: fx, y: 0, z: fz }, 1.7);
      if (h && !this.phys.byCollider.get(h.collider.handle)) {
        this.events.push({
          clang: new THREE.Vector3(
            o.x + fx * h.timeOfImpact,
            o.y,
            o.z + fz * h.timeOfImpact
          ),
        });
      }
    }
  }
  swordHitProp(a, A, p, fx, fz) {
    if (a.hit.has(p) || !p.mesh || p.kind === "plank") {
      return;
    }
    const tr = p.body.translation(),
      dx = tr.x - this.pos.x,
      dz = tr.z - this.pos.z,
      dy = tr.y - this.pos.y,
      d = Math.hypot(dx, dz);
    if (d > A.reach || dy < -0.6 || dy > 2.4) {
      return;
    }
    if (d > 0.3 && (dx * fx + dz * fz) / d < Math.cos(A.arc)) {
      return;
    }
    a.hit.add(p);
    const ox = d > 0.05 ? dx / d : fx,
      oz = d > 0.05 ? dz / d : fz,
      mass = p.body.mass();
    const dmg = a.step === 2 ? 2 : 1;
    p.hp -= dmg;
    const pt = new THREE.Vector3(
      tr.x - ox * 0.25,
      tr.y + 0.1,
      tr.z - oz * 0.25
    );
    if (p.hp <= 0 && p.shard) {
      this.phys.breakProp(p, { x: ox, z: oz });
      this.events.push({
        hit: pt,
        kind: p.kind,
        broke: true,
        power: A.power,
      });
      return;
    }
    const dv = 7 * A.power,
      J = Math.min(mass * dv, 900 * A.power);
    p.body.wakeUp();
    p.body.applyImpulse(
      { x: ox * J, y: J * (a.step === 2 ? 0.25 : 0.45), z: oz * J },
      true
    );
    p.body.applyTorqueImpulse(
      {
        x: (Math.random() - 0.5) * J * 0.3,
        y: (Math.random() - 0.5) * J * 0.3,
        z: (Math.random() - 0.5) * J * 0.3,
      },
      true
    );
    this.events.push({ hit: pt, kind: p.kind, broke: false, power: A.power });
  }
  swordHitFoe(a, A, fo, fx, fz) {
    if (a.hit.has(fo)) {
      return;
    }
    const c =
      fo.kind === "bat"
        ? fo.pos
        : { x: fo.pos.x, y: fo.pos.y + 0.9, z: fo.pos.z };
    const dx = c.x - this.pos.x,
      dz = c.z - this.pos.z,
      dy = c.y - this.pos.y,
      d = Math.hypot(dx, dz),
      rad = fo.K.rad ?? 0.5;
    if (d - rad > A.reach || dy < -0.8 || dy > 3.0) {
      return;
    }
    if (d > rad + 0.2 && (dx * fx + dz * fz) / d < Math.cos(A.arc)) {
      return;
    }
    a.hit.add(fo);
    const ox = d > 0.05 ? dx / d : fx,
      oz = d > 0.05 ? dz / d : fz;
    const broke = this.foeHit(
      fo,
      { x: ox, z: oz },
      A.power,
      a.step === 2 ? 2 : 1,
      a.step
    );
    this.events.push({
      hit: new THREE.Vector3(
        c.x - ox * 0.3,
        fo.kind === "bat" ? c.y : this.pos.y + 1.1,
        c.z - oz * 0.3
      ),
      kind: fo.kind,
      broke,
      power: A.power,
      foe: true,
    });
  }

  // inp: { x, y } move (camera relative), jump (pressed this step), jumpHeld, dash (pressed), diveHeld
  update(dt, inp, camYaw, t) {
    this.t = t;
    this.invulnT = Math.max(0, this.invulnT - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    if (this.downedT > 0) {
      this.downedT -= dt;
    }
    const ctrl =
      this.hurtT > 0 || this.downedT > 0
        ? { ...inp, x: 0, y: 0, jump: false, dash: false, attack: false }
        : inp; // reeling, or down
    const fx = -Math.sin(camYaw),
      fz = -Math.cos(camYaw);
    let wx = fx * ctrl.y - fz * ctrl.x,
      wz = fz * ctrl.y + fx * ctrl.x;
    const mag = Math.min(1, Math.hypot(wx, wz));
    if (mag > 1e-3) {
      const l = Math.hypot(wx, wz);
      wx /= l;
      wz /= l;
    }
    this.events.length = 0;

    // climbing onto a ledge: a short scripted move (up, then over), then back to normal
    if (this.mantle) {
      this.mantleStep(dt);
      return null;
    }

    const surf = waveY(this.pos.x, this.pos.z, t, this.w.waterY),
      depth = surf - this.pos.y;
    this.waterState(depth);

    const hs0 = Math.hypot(this.vel.x, this.vel.z);
    const u: StepCtx = {
      dt,
      ctrl,
      wishX: wx,
      wishZ: wz,
      mag,
      horizSpeed0: hs0,
      surf,
      depth,
    };
    if (this.swim) {
      this.swimStep(u);
    } else {
      this.walkStep(u);
    }

    if (this.attack) {
      this.updateAttack(dt);
    }
    this.drawnT = Math.max(0, this.drawnT - dt);
    if (this.drawnT === 0 && this.sheathe) {
      this.sheathe = false;
      this.sfx?.sheathe();
    }

    // move with the character controller
    const mv = this.moveBody(u);
    const { wasGrounded, fallV, horizSpeed: hs } = mv;
    this.findGroundBody(mv);
    this.climbStep(u, mv.sideHit);
    this.landStep(wasGrounded, fallV);
    this.rideGround(dt, mv.groundPt);
    // swimming nudges floating things about too
    if (this.swim && hs > 0.5) {
      this.nudgeFloaters(hs);
    }

    this.safeT -= dt;
    if (
      this.grounded &&
      !this.groundBody &&
      !this.swim &&
      depth < 0 &&
      this.safeT <= 0
    ) {
      this.safePos.copy(this.pos);
      this.safeT = 0.3;
    }
    if (this.pos.y < -30) {
      this.respawn(this.safePos);
    }
    this.gait(u, hs);
    return null;
  }
  mantleStep(dt) {
    const M = this.mantle;
    M.t += dt / M.dur;
    const k = Math.min(1, M.t),
      up = Math.min(1, k / 0.6),
      over = Math.max(0, (k - 0.55) / 0.45),
      e = (x) => x * x * (3 - 2 * x);
    this.pos.set(
      M.from.x + (M.to.x - M.from.x) * e(over),
      M.from.y + (M.to.y - M.from.y) * e(up),
      M.from.z + (M.to.z - M.from.z) * e(over)
    );
    this.body.setNextKinematicTranslation({
      x: this.pos.x,
      y: this.pos.y + HALF + R,
      z: this.pos.z,
    });
    if (k >= 1) {
      this.mantle = null;
      this.swim = false;
      this.dive = false;
      this.grounded = true;
      this.landT = 0.5;
      this.fallFrom = this.pos.y;
      this.controller.enableSnapToGround(0.35);
      this.climbOK = false;
    }
  }
  // into the water, or back out of it
  waterState(depth) {
    if (!this.swim && depth > 1.2 && !(this.grounded && depth < 1.3)) {
      this.swim = true;
      this.dashT = -1;
      this.attack = null;
      this.drawnT = 0;
      this.controller.disableSnapToGround();
      if (this.vel.y < -3) {
        this.events.push({ splash: this.pos.clone(), big: this.vel.y < -7 });
        this.sfx?.splash();
        this.surprise = 0.5;
      }
      this.vel.y *= 0.3;
    } else if (this.swim && depth < 1.1 && this.grounded && this.vel.y < 0.5) {
      this.swim = false;
      this.controller.enableSnapToGround(0.35);
    }
  }
  swimStep(u: StepCtx) {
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
    this.stroke += dt * (mag > 0.1 ? 7.5 : 4.5);
    const surge = 0.55 + 0.9 * Math.max(0, Math.sin(this.stroke));
    const thrust = mag * 6.2 * surge;
    this.vel.x += wx * thrust * dt;
    this.vel.z += wz * thrust * dt;
    const drag = Math.exp(-1.9 * dt);
    this.vel.x *= drag;
    this.vel.z *= drag;
    if (mag > 0.1) {
      this.facing += wrapA(Math.atan2(wx, wz) - this.facing) * damp(6, dt);
    }
    // buoyancy: how much of him is under water sets the lift (he rides higher, flatter, once he's swimming
    // along); dive pushes down; the water damps it all
    const eq = FLOAT_D - 0.33 * clamp(hs0 / 2.5, 0, 1),
      sub = clamp(depth / eq, 0, 1.6);
    let ay = GRAVITY * (sub - 1);
    if (ctrl.diveHeld) {
      ay -= 15;
    }
    if (ctrl.jump && !this.dive && depth < 1.6 && !this.canClimb) {
      this.vel.y = 5.2;
      this.sfx?.splash(0.4);
      this.events.push({ splash: this.pos.clone(), big: false });
    }
    this.vel.y += ay * dt;
    this.vel.y *= Math.exp(-2.4 * dt);
    this.vel.y = clamp(this.vel.y, -5, 6);
    this.dive = surf - (this.pos.y + 1.62) > 0.06;
    this.seaCurrent(dt);
    if (this.dive) {
      this.underT += dt;
      if (Math.random() < dt * 4) {
        this.events.push({
          bubble: this.pos.clone().add(new THREE.Vector3(0, 1.6, 0)),
        });
      }
    } else {
      this.underT = 0;
    }
  }
  // far out at sea: a gentle current back toward the island
  seaCurrent(dt) {
    const dx = this.pos.x,
      dz = this.pos.z - 12,
      dist = Math.hypot(dx, dz);
    if (dist > 52) {
      this.vel.x -= (dx / dist) * (dist - 52) * 0.8 * dt;
      this.vel.z -= (dz / dist) * (dist - 52) * 0.8 * dt;
    }
  }
  walkStep(u: StepCtx) {
    const { dt, ctrl, wishX: wx, wishZ: wz, mag } = u;
    this.startDash(ctrl, wx, wz, mag, dt);
    this.swordInput(ctrl, wx, wz, mag);
    if (this.dashT >= 0) {
      this.dashing(u);
    } else {
      this.runAccel(u);
    }
    this.skid = Math.max(0, this.skid - dt);
    this.jumpStep(ctrl, dt);
    this.vel.y = Math.max(
      -30,
      this.vel.y - GRAVITY * dt * (this.dashT >= 0 && this.vel.y < 0 ? 0.4 : 1)
    );
  }
  // dash roll: a burst along the way you face; once more in the air before you land
  startDash(ctrl, wx, wz, mag, dt) {
    this.dashCD -= dt;
    if (
      ctrl.dash &&
      this.dashT < 0 &&
      this.dashCD <= 0 &&
      (this.grounded || this.airDash)
    ) {
      if (mag > 0.1) {
        this.facing = Math.atan2(wx, wz);
      }
      this.dashT = 0;
      this.dashCD = 0.6;
      if (!this.grounded) {
        this.airDash = false;
        this.vel.y = Math.max(this.vel.y, 3.5);
      }
      this.vel.x = Math.sin(this.facing) * DASH_V;
      this.vel.z = Math.cos(this.facing) * DASH_V;
      this.sfx?.dash();
    }
  }
  swordInput(ctrl, wx, wz, mag) {
    // the sword: click to swing; click again in the back half of a swing to chain the next (three on the ground);
    // in the air it's one spinning slash
    this.lastIn = [wx, wz, mag];
    if (ctrl.attack && !this.mantle && this.dashT < 0) {
      if (!this.attack) {
        this.startAttack(this.grounded ? 0 : 3, wx, wz, mag);
      } else if (this.attack.step < 2 && this.attack.t > 0.06) {
        this.attack.queued = true; // buffered: a click any time in a swing chains the next
      }
    }
  }
  dashing(u: StepCtx) {
    const { dt, wishX: wx, wishZ: wz, mag } = u;
    this.dashT += dt / DASH_T;
    if (mag > 0.1) {
      this.facing += wrapA(Math.atan2(wx, wz) - this.facing) * damp(3, dt);
    }
    const sp = DASH_V * (1 - 0.35 * this.dashT);
    this.vel.x = Math.sin(this.facing) * sp;
    this.vel.z = Math.cos(this.facing) * sp;
    if (this.dashT >= 1) {
      this.dashT = -1;
    }
  }
  runAccel(u: StepCtx) {
    const { dt, wishX: wx, wishZ: wz, mag, horizSpeed0: hs0, depth } = u;
    const wading = depth > 0.2 && this.grounded;
    const top =
      6.6 *
      mag *
      (wading ? 0.55 : 1) *
      (this.attack && this.grounded ? 0.18 : 1); // you plant your feet to swing
    // skid: let go or turn hard at a run and the feet slide before you stop
    const reverse =
      mag > 0.3 &&
      hs0 > 4.5 &&
      (this.vel.x * wx + this.vel.z * wz) / hs0 < -0.4;
    if (
      this.grounded &&
      hs0 > 4.8 &&
      (mag < 0.1 || reverse) &&
      this.skid <= 0
    ) {
      this.skid = 0.3;
      this.sfx?.skid();
      this.events.push({ dust: this.pos.clone() });
    }
    let rate = ACC_A;
    if (this.grounded) {
      rate = mag < 0.1 || this.skid > 0 ? DEC_G : ACC_G;
    }
    const acc = rate * dt;
    const dvx = wx * top - this.vel.x,
      dvz = wz * top - this.vel.z,
      dl = Math.hypot(dvx, dvz);
    if (dl > 0) {
      const k = Math.min(1, acc / dl);
      this.vel.x += dvx * k;
      this.vel.z += dvz * k;
    }
    if (mag > 0.1 && this.skid <= 0 && !this.attack) {
      this.facing += wrapA(Math.atan2(wx, wz) - this.facing) * damp(14, dt);
    }
  }
  // jump buffer, coyote time, variable jump height
  jumpStep(ctrl, dt) {
    this.jumpBuf = ctrl.jump ? 0.14 : Math.max(0, this.jumpBuf - dt);
    this.coyote = this.grounded ? 0.1 : Math.max(0, this.coyote - dt);
    if (this.jumpBuf > 0 && (this.grounded || this.coyote > 0)) {
      this.vel.y = JUMP_V;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuf = 0;
      this.jumping = true;
      this.skid = 0;
      if (this.groundBody) {
        const v = this.groundBody.linvel();
        this.vel.x += v.x * 0.5;
        this.vel.z += v.z * 0.5;
      }
      this.sfx?.jump();
    }
    if (this.jumping && !ctrl.jumpHeld && this.vel.y > 2.5) {
      this.vel.y = 2.5;
      this.jumping = false;
    }
  }
  // run the character controller, then deal with what it touched
  moveBody(u: StepCtx): BodyMove {
    const { dt, mag } = u;
    const want = {
      x: this.vel.x * dt + this.carry.x,
      y: this.vel.y * dt + this.carry.y,
      z: this.vel.z * dt + this.carry.z,
    };
    this.controller.computeColliderMovement(
      this.collider,
      want,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      this.filter
    );
    const m = this.controller.computedMovement();
    const mv: BodyMove = {
      wasGrounded: this.grounded,
      fallV: this.vel.y,
      groundPt: null,
      sideHit: false,
      horizSpeed: Math.hypot(this.vel.x, this.vel.z),
      pushed: new Set(),
      dt,
      mag,
    };
    this.grounded = this.controller.computedGrounded();
    this.groundBody = null;
    this.pushing = false;
    // what we touched: sort contacts by where they are on the body (feet, head, sides)
    for (let i = 0; i < this.controller.numComputedCollisions(); i += 1) {
      this.contact(this.controller.computedCollision(i), mv);
    }
    if (this.vel.y > 0 && m.y < want.y - 1e-3 && !this.grounded && !this.swim) {
      this.vel.y = 0;
    }
    this.pos.x += m.x;
    this.pos.y += m.y;
    this.pos.z += m.z;
    this.body.setNextKinematicTranslation({
      x: this.pos.x,
      y: this.pos.y + HALF + R,
      z: this.pos.z,
    });
    return mv;
  }
  contact(c, mv: BodyMove) {
    if (!c?.collider) {
      return;
    }
    const w = _w.set(c.witness2.x, c.witness2.y, c.witness2.z);
    const b = c.collider.parent(),
      up = w.y - this.pos.y;
    const prop = this.phys.byCollider.get(c.collider.handle);
    const dyn = b?.isDynamic();
    if (up < 0.18) {
      if (dyn) {
        this.groundBody = b;
        mv.groundPt = { x: w.x, y: w.y, z: w.z };
      }
      if (prop?.kind === "pot" && mv.fallV < -6) {
        this.phys.breakPot(prop); // stomp
      }
    } else if (up > 2 * (HALF + R) - 0.2) {
      if (this.vel.y > 0) {
        this.vel.y = 0; // bump your head
      }
    } else {
      this.sideContact(w, b, prop, dyn, mv);
    }
  }
  sideContact(w, b, prop, dyn, mv: BodyMove) {
    let dx = w.x - this.pos.x,
      dz = w.z - this.pos.z;
    const L = Math.hypot(dx, dz) || 1;
    dx /= L;
    dz /= L;
    if (Math.sin(this.facing) * dx + Math.cos(this.facing) * dz > 0.5) {
      mv.sideHit = true;
    }
    if (!dyn || mv.pushed.has(b)) {
      return;
    }
    // push: give the body our speed along the contact, as hard as a kid can push (the roll hits much harder)
    const into = this.vel.x * dx + this.vel.z * dz;
    if (into < 0.2) {
      return;
    }
    mv.pushed.add(b);
    this.pushing = this.grounded && mv.mag > 0.3 && this.dashT < 0;
    if (prop?.kind === "pot" && (this.dashT >= 0 || mv.horizSpeed > 5.2)) {
      this.phys.breakPot(prop);
      return;
    }
    const bv = b.velocityAtPoint(w),
      rel = into - (bv.x * dx + bv.z * dz);
    if (rel <= 0) {
      return;
    }
    const mr = (b.mass() * MASS) / (b.mass() + MASS);
    let J = Math.min(mr * rel, PUSH_F * mv.dt),
      Jy = 0;
    if (this.dashT >= 0) {
      J = Math.max(J, Math.min(b.mass(), 60) * 6);
      Jy = J * 0.35;
      this.sfx?.thud(0.7, "hit");
      this.dashT = Math.max(this.dashT, 0.75);
    }
    b.applyImpulseAtPoint(
      { x: dx * J, y: Jy, z: dz * J },
      { x: w.x, y: Math.min(w.y, this.pos.y + 0.9), z: w.z },
      true
    );
  }
  // what's underfoot (snapping to the ground doesn't report a contact, so look)
  findGroundBody(mv: BodyMove) {
    if (!this.grounded || this.groundBody) {
      return;
    }
    for (const [ox, oz] of [
      [0, 0],
      [0.15, 0],
      [-0.15, 0],
      [0, 0.15],
      [0, -0.15],
    ]) {
      const o = {
        x: this.pos.x + ox,
        y: this.pos.y + 0.25,
        z: this.pos.z + oz,
      };
      const hit = this.ray(o, { x: 0, y: -1, z: 0 }, 0.6);
      const b = hit?.collider.parent();
      if (b?.isDynamic()) {
        this.groundBody = b;
        mv.groundPt = { x: o.x, y: o.y - hit.timeOfImpact, z: o.z };
        return;
      }
      if (hit) {
        return;
      }
    }
  }
  // climb out of the water onto something, or pull up onto a ledge you just missed
  // (in the water: a ledge in reach shows a prompt, and jump climbs it)
  climbStep(u: StepCtx, sideHit) {
    const { dt, ctrl, mag, surf } = u;
    this.canClimb = false;
    if (this.swim && !this.dive) {
      this.climbProbe = (this.climbProbe || 0) - dt;
      if (this.climbProbe <= 0) {
        this.climbProbe = 0.12;
        this.climbOK = this.tryMantle(0.6, 2.65, surf + 0.15, true);
      }
      this.canClimb = this.climbOK;
      if (this.canClimb && ctrl.jump) {
        this.tryMantle(0.6, 2.65, surf + 0.15);
      }
    } else if (
      !(this.swim || this.grounded) &&
      this.vel.y < 1.5 &&
      mag > 0.3 &&
      sideHit &&
      this.dashT < 0
    ) {
      this.tryMantle(0.8, 1.75);
    }
  }
  // touching down (or leaving the ground): the landing squash, dust, how far you fell
  landStep(wasGrounded, fallV) {
    if (this.grounded && !this.swim) {
      if (this.vel.y < 0) {
        this.vel.y = 0;
      }
      if (!wasGrounded) {
        const fall = this.fallFrom - this.pos.y;
        this.landT = Math.min(1, 0.35 + Math.max(0, fall) * 0.18);
        this.sfx?.land(Math.min(1, Math.max(0.2, -fallV / 14)));
        if (fall > 2.5) {
          this.events.push({ dust: this.pos.clone() });
        }
      }
      this.jumping = false;
      this.airDash = true;
      this.fallFrom = this.pos.y;
    } else {
      if (wasGrounded) {
        this.fallFrom = this.pos.y;
      }
      this.fallFrom = Math.max(this.fallFrom, this.pos.y);
    }
  }
  // standing on something that moves: ride along with it, and press down on it with your weight
  rideGround(dt, groundPt) {
    this.carry.set(0, 0, 0);
    if (this.groundBody && groundPt) {
      const v = this.groundBody.velocityAtPoint(groundPt);
      this.carry.set(v.x * dt, Math.min(0, v.y) * dt, v.z * dt);
      this.groundBody.applyImpulseAtPoint(
        { x: 0, y: -MASS * GRAVITY * dt * 0.8, z: 0 },
        groundPt,
        true
      );
    }
  }
  nudgeFloaters(hs) {
    for (const p of this.phys.props) {
      if (!p.float || p.kind === "boat" || p.kind === "plank") {
        continue;
      }
      const tr = p.body.translation(),
        dx = tr.x - this.pos.x,
        dz = tr.z - this.pos.z,
        d = Math.hypot(dx, dz);
      if (d < 0.9 && Math.abs(tr.y - (this.pos.y + 1.3)) < 0.9) {
        p.body.applyImpulse(
          { x: (dx / d) * hs * 0.6, y: 0, z: (dz / d) * hs * 0.6 },
          true
        );
      }
    }
  }
  // footsteps, and how the body leans and banks
  gait(u: StepCtx, hs) {
    const { dt, mag, depth } = u;
    if (this.grounded && !this.swim && hs > 0.8 && this.dashT < 0) {
      const rw = clamp((hs - 2.4) / 2.2, 0, 1);
      this.stepT -= (dt * hs) / (0.6 + 0.575 * rw); // one per footfall
      if (this.stepT <= 0) {
        this.stepT = 1;
        let stepKind = "soft";
        if (depth > 0.15) {
          stepKind = "water";
        } else if (this.groundBody) {
          stepKind = "wood";
        }
        this.sfx?.step(stepKind);
      }
    }
    if (this.swim && mag > 0.1 && !this.dive) {
      const s = Math.sin(this.stroke);
      if (s > 0.97 && !this.strokeSnd) {
        this.sfx?.stroke();
        this.strokeSnd = true;
      }
      if (s < 0.5) {
        this.strokeSnd = false;
      }
    }
    const turn = wrapA(this.facing - this.prevFacing) / Math.max(dt, 1e-3);
    this.prevFacing = this.facing;
    this.bank +=
      (clamp(-turn * hs * 0.03, -0.35, 0.35) * (this.grounded ? 1 : 0.4) -
        this.bank) *
      damp(8, dt);
    this.accel +=
      (clamp(((hs - this.prevSpeed) / Math.max(dt, 1e-3)) * 0.012, -0.12, 0.2) -
        this.accel) *
      damp(6, dt);
    this.prevSpeed = hs;
    this.landT = Math.max(0, this.landT - dt * 5);
    this.surprise = Math.max(0, this.surprise - dt);
  }

  // the picture: pose and skin the knight, the scarf, the shade, the blob shadow
  animate(dt, t) {
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.facing;
    let lookYaw: number | null = null,
      lookPitch = 0;
    if (this.lookAt) {
      const dx = this.lookAt.x - this.pos.x,
        dz = this.lookAt.z - this.pos.z,
        d = Math.hypot(dx, dz);
      lookYaw = wrapA(Math.atan2(dx, dz) - this.facing);
      lookPitch = -clamp(
        Math.atan2(this.lookAt.y - (this.pos.y + 1.6), d) * 0.6,
        -0.4,
        0.5
      );
      if (Math.abs(lookYaw) > 1.9) {
        lookYaw = null;
      }
    }
    const surf = waveY(this.pos.x, this.pos.z, t, this.w.waterY);
    this.hero.anim.update(dt, {
      speed: hs,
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
    const gy = hit ? this.pos.y + 0.6 - hit.timeOfImpact : -99;
    this.groundY = gy;
    const hgt = Math.max(0, this.pos.y - gy),
      sc = Math.max(0.4, 1.3 - hgt * 0.13);
    this.shadow.position.set(this.pos.x, gy + 0.03, this.pos.z);
    this.shadow.scale.set(sc, 1, sc);
    this.shadow.visible = hit !== null && hgt < 8 && gy > surf - 0.05;
    updateScarf(this.hero, dt, t, Math.max(gy, -5), this.swim);
  }
}
