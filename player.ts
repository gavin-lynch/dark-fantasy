// The player: the knight on Rapier's kinematic character controller. Runs, jumps (buffer, coyote time, variable
// height), dash-rolls, skids, climbs onto ledges, pushes and knocks rigid bodies about, rides on moving ones and
// weighs them down, and swims: in deep water a buoyancy force floats the knight with the head out, strokes push through
// the water against drag, waves lift and drop, and holding dive goes under. Plus the blob shadow and the camera.
// biome-ignore lint/style/noExcessiveClassesPerFile: pre-existing game code; clean up incrementally
import * as THREE from "three";
import { mat } from "./ps1.ts";
import { tileUV } from "./textures.ts";
import { RAPIER, G, groups, GRAVITY, waveY } from "./physics.ts";
import { makeHero, skinHero, updateScarf, ATTACKS } from "./hero.ts";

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
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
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

export class Player {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  accel: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  airDash: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  atk: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  bank: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  body: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  canClimb: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  carry: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  cc: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  climbOK: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  climbProbe: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  col: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  coyote: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  dashCD: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  dashT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  dive: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  down: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  drawnT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  events: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  facing: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  fallFrom: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  filter: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  foeHit: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  foes: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  groundBody: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  grounded: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  groundY: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  hero: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  hp: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  hurtT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  inv: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  jumpBuf: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  jumping: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  land: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  lastIn: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  lookAt: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  mantle: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  maxHp: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  phys: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  pos: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  prevFacing: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  prevSpeed: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  pushing: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  root: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  safe: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  safeT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  sfx: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  shadow: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  sheathe: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  skid: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  stepT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  stroke: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  strokeSnd: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  sunK: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  surprise: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  swim: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  t: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  talking: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  underT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  vel: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  w: any;

  constructor(scene, W, phys, atlas, spawn, yaw, sfx) {
    this.w = W;
    this.phys = phys;
    this.sfx = sfx;
    this.pos = spawn.clone();
    this.vel = new THREE.Vector3();
    this.facing = yaw;
    this.grounded = true;
    this.coyote = 0;
    this.jumpBuf = 0;
    this.land = 0;
    this.jumping = false;
    this.dashT = -1;
    this.dashCD = 0;
    this.airDash = true;
    this.pushing = false;
    this.safe = spawn.clone();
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
    this.sunK = { value: 1 };
    this.t = 0;
    this.atk = null;
    this.drawnT = 0; // the sword: the swing in progress, and how long it stays drawn
    this.maxHp = 8;
    this.hp = 8;
    this.inv = 0;
    this.hurtT = 0;
    this.down = 0; // health; a moment's grace after a hit; knocked down
    this.foes = null;
    this.foeHit = () => false; // () => the enemies the sword can hit, and how a hit lands (enemies.js)
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    const world = phys.world;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        spawn.x,
        spawn.y + HALF + R,
        spawn.z
      )
    );
    this.col = world.createCollider(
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
    this.cc = cc;
    this.filter = groups(G.CHAR, 0xff_ff);
    this.hero = makeHero(scene, { sunK: this.sunK });
    this.root = this.hero.root;
    this.shadow = blobShadow(atlas);
    scene.add(this.shadow);
  }

  respawn(p, yaw?) {
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    if (yaw !== null) {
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
    this.cc?.enableSnapToGround(0.35);
    this.hurtT = 0;
    this.down = 0;
    this.atk = null;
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
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      groups(G.CHAR, G.STATIC | G.PROP | G.PLANK),
      this.col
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
      this.inv > 0 ||
      this.dashT >= 0 ||
      this.down > 0 ||
      this.hp <= 0 ||
      this.mantle
    ) {
      return false;
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.inv = 1.2;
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
    this.atk = null;
    this.events.push({ hurt: this.pos.clone(), dmg, heavy: knock > 9 });
    if (this.hp <= 0) {
      this.down = 2.8;
    }
    return true;
  }

  // ---------- the sword ----------
  // a swing turns you toward what you're pushing the stick at, or else toward the nearest thing worth hitting
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  startAttack(step, wx, wz, mag) {
    const _A = ATTACKS[step];
    if (mag > 0.2) {
      this.facing = Math.atan2(wx, wz);
    } else {
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      let best = null,
        bd = 3.2;
      for (const f of this.foes?.() ?? []) {
        // enemies first: turn to the nearest one in front
        const dx = f.pos.x - this.pos.x,
          dz = f.pos.z - this.pos.z,
          d = Math.hypot(dx, dz) - 0.5;
        const dd = d + (f.tree ? 1.2 : 0); // the dead before trees
        if (
          dd < bd + 1 &&
          Math.abs(f.pos.y - this.pos.y) < 2.6 &&
          Math.abs(wrapA(Math.atan2(dx, dz) - this.facing)) < 1.7
        ) {
          bd = dd - 1;
          best = Math.atan2(dx, dz);
        }
      }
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
          d < bd &&
          Math.abs(tr.y - this.pos.y - 0.6) < 1.6 &&
          Math.abs(wrapA(Math.atan2(dx, dz) - this.facing)) < 1.4
        ) {
          bd = d;
          best = Math.atan2(dx, dz);
        }
      }
      if (best !== null) {
        this.facing = best;
      }
    }
    this.atk = {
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
  updateAttack(dt) {
    const a = this.atk,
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
          // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
          ...((this.lastIn ?? [0, 0, 0]) as [any, any, any])
        );
        this.atk.chain = true;
      } // flows on from the last pose
      else {
        this.atk = null;
      }
    }
  }
  // what the blade meets: props in the arc in front get knocked (and break if they're breakable); a wall rings
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  swordHits(a, A, f) {
    const fx = Math.sin(this.facing),
      fz = Math.cos(this.facing);
    for (const p of this.phys.props) {
      if (a.hit.has(p) || !p.mesh || p.kind === "plank") {
        continue;
      }
      const tr = p.body.translation(),
        dx = tr.x - this.pos.x,
        dz = tr.z - this.pos.z,
        dy = tr.y - this.pos.y,
        d = Math.hypot(dx, dz);
      if (d > A.reach || dy < -0.6 || dy > 2.4) {
        continue;
      }
      if (d > 0.3 && (dx * fx + dz * fz) / d < Math.cos(A.arc)) {
        continue;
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
        continue;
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
    // enemies: each once per swing, inside the same arc (a little more reach for their bodies)
    for (const fo of this.foes?.() ?? []) {
      if (a.hit.has(fo)) {
        continue;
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
        continue;
      }
      if (d > rad + 0.2 && (dx * fx + dz * fz) / d < Math.cos(A.arc)) {
        continue;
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

  // inp: { x, y } move (camera relative), jump (pressed this step), jumpHeld, dash (pressed), diveHeld
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  update(dt, inp, camYaw, t) {
    this.t = t;
    this.inv = Math.max(0, this.inv - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    if (this.down > 0) {
      this.down -= dt;
    }
    if (this.hurtT > 0 || this.down > 0) {
      // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
      inp = { ...inp, x: 0, y: 0, jump: false, dash: false, attack: false }; // reeling, or down
    }
    const fx = -Math.sin(camYaw),
      fz = -Math.cos(camYaw);
    let wx = fx * inp.y - fz * inp.x,
      wz = fz * inp.y + fx * inp.x;
    const mag = Math.min(1, Math.hypot(wx, wz));
    if (mag > 1e-3) {
      const l = Math.hypot(wx, wz);
      wx /= l;
      wz /= l;
    }
    this.events.length = 0;

    // climbing onto a ledge: a short scripted move (up, then over), then back to normal
    if (this.mantle) {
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
        this.land = 0.5;
        this.fallFrom = this.pos.y;
        this.cc.enableSnapToGround(0.35);
        this.climbOK = false;
      }
      return null;
    }

    const surf = waveY(this.pos.x, this.pos.z, t),
      depth = surf - this.pos.y;
    if (!this.swim && depth > 1.2 && !(this.grounded && depth < 1.3)) {
      this.swim = true;
      this.dashT = -1;
      this.atk = null;
      this.drawnT = 0;
      this.cc.disableSnapToGround();
      if (this.vel.y < -3) {
        this.events.push({ splash: this.pos.clone(), big: this.vel.y < -7 });
        this.sfx?.splash();
        this.surprise = 0.5;
      }
      this.vel.y *= 0.3;
    } else if (this.swim && depth < 1.1 && this.grounded && this.vel.y < 0.5) {
      this.swim = false;
      this.cc.enableSnapToGround(0.35);
    }

    const hs0 = Math.hypot(this.vel.x, this.vel.z);
    if (this.swim) {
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
      if (inp.diveHeld) {
        ay -= 15;
      }
      if (inp.jump && !this.dive && depth < 1.6 && !this.canClimb) {
        this.vel.y = 5.2;
        this.sfx?.splash(0.4);
        this.events.push({ splash: this.pos.clone(), big: false });
      }
      this.vel.y += ay * dt;
      this.vel.y *= Math.exp(-2.4 * dt);
      this.vel.y = clamp(this.vel.y, -5, 6);
      this.dive = surf - (this.pos.y + 1.62) > 0.06;
      // far out at sea: a gentle current back toward the island
      const dx = this.pos.x,
        dz = this.pos.z - 12,
        dist = Math.hypot(dx, dz);
      if (dist > 52) {
        this.vel.x -= (dx / dist) * (dist - 52) * 0.8 * dt;
        this.vel.z -= (dz / dist) * (dist - 52) * 0.8 * dt;
      }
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
    } else {
      // dash roll: a burst along the way you face; once more in the air before you land
      this.dashCD -= dt;
      if (
        inp.dash &&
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
      // the sword: click to swing; click again in the back half of a swing to chain the next (three on the ground);
      // in the air it's one spinning slash
      this.lastIn = [wx, wz, mag];
      if (inp.attack && !this.mantle && this.dashT < 0) {
        if (!this.atk) {
          this.startAttack(this.grounded ? 0 : 3, wx, wz, mag);
        } else if (this.atk.step < 2 && this.atk.t > 0.06) {
          this.atk.queued = true; // buffered: a click any time in a swing chains the next
        }
      }
      if (this.dashT >= 0) {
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
      } else {
        const wading = depth > 0.2 && this.grounded;
        const top =
          6.6 *
          mag *
          (wading ? 0.55 : 1) *
          (this.atk && this.grounded ? 0.18 : 1); // you plant your feet to swing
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
        const acc =
          (this.grounded
            ? // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
              mag < 0.1 || this.skid > 0
              ? DEC_G
              : ACC_G
            : ACC_A) * dt;
        const dvx = wx * top - this.vel.x,
          dvz = wz * top - this.vel.z,
          dl = Math.hypot(dvx, dvz);
        if (dl > 0) {
          const k = Math.min(1, acc / dl);
          this.vel.x += dvx * k;
          this.vel.z += dvz * k;
        }
        if (mag > 0.1 && this.skid <= 0 && !this.atk) {
          this.facing += wrapA(Math.atan2(wx, wz) - this.facing) * damp(14, dt);
        }
      }
      this.skid = Math.max(0, this.skid - dt);
      this.jumpBuf = inp.jump ? 0.14 : Math.max(0, this.jumpBuf - dt);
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
      if (this.jumping && !inp.jumpHeld && this.vel.y > 2.5) {
        this.vel.y = 2.5;
        this.jumping = false;
      }
      this.vel.y = Math.max(
        -30,
        this.vel.y -
          GRAVITY * dt * (this.dashT >= 0 && this.vel.y < 0 ? 0.4 : 1)
      );
    }

    if (this.atk) {
      this.updateAttack(dt);
    }
    this.drawnT = Math.max(0, this.drawnT - dt);
    if (this.drawnT === 0 && this.sheathe) {
      this.sheathe = false;
      this.sfx?.sheathe();
    }

    // move with the character controller
    const want = {
      x: this.vel.x * dt + this.carry.x,
      y: this.vel.y * dt + this.carry.y,
      z: this.vel.z * dt + this.carry.z,
    };
    this.cc.computeColliderMovement(
      this.col,
      want,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      this.filter
    );
    const m = this.cc.computedMovement();
    const wasGrounded = this.grounded,
      fallV = this.vel.y;
    this.grounded = this.cc.computedGrounded();
    this.groundBody = null;
    this.pushing = false;
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    let groundPt = null,
      sideHit = false;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    // what we touched: sort contacts by where they are on the body (feet, head, sides)
    const pushed = new Set();
    for (let i = 0; i < this.cc.numComputedCollisions(); i += 1) {
      const c = this.cc.computedCollision(i);
      if (!c?.collider) {
        continue;
      }
      const w = _w.set(c.witness2.x, c.witness2.y, c.witness2.z);
      const b = c.collider.parent(),
        up = w.y - this.pos.y;
      const prop = this.phys.byCollider.get(c.collider.handle);
      const dyn = b?.isDynamic();
      if (up < 0.18) {
        if (dyn) {
          this.groundBody = b;
          groundPt = { x: w.x, y: w.y, z: w.z };
        }
        if (prop?.kind === "pot" && fallV < -6) {
          this.phys.breakPot(prop); // stomp
        }
      } else if (up > 2 * (HALF + R) - 0.2) {
        if (this.vel.y > 0) {
          this.vel.y = 0; // bump your head
        }
      } else {
        let dx = w.x - this.pos.x,
          dz = w.z - this.pos.z;
        const L = Math.hypot(dx, dz) || 1;
        dx /= L;
        dz /= L;
        if (Math.sin(this.facing) * dx + Math.cos(this.facing) * dz > 0.5) {
          sideHit = true;
        }
        if (!dyn || pushed.has(b)) {
          continue;
        }
        // push: give the body our speed along the contact, as hard as a kid can push (the roll hits much harder)
        const into = this.vel.x * dx + this.vel.z * dz;
        if (into < 0.2) {
          continue;
        }
        pushed.add(b);
        this.pushing = this.grounded && mag > 0.3 && this.dashT < 0;
        if (prop?.kind === "pot" && (this.dashT >= 0 || hs > 5.2)) {
          this.phys.breakPot(prop);
          continue;
        }
        const bv = b.velocityAtPoint(w),
          rel = into - (bv.x * dx + bv.z * dz);
        if (rel <= 0) {
          continue;
        }
        const mr = (b.mass() * MASS) / (b.mass() + MASS);
        let J = Math.min(mr * rel, PUSH_F * dt),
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
    // what's underfoot (snapping to the ground doesn't report a contact, so look)
    if (this.grounded && !this.groundBody) {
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
          groundPt = { x: o.x, y: o.y - hit.timeOfImpact, z: o.z };
          break;
        }
        if (hit) {
          break;
        }
      }
    }
    // climb out of the water onto something, or pull up onto a ledge you just missed
    // (in the water: a ledge in reach shows a prompt, and jump climbs it)
    this.canClimb = false;
    if (this.swim && !this.dive) {
      this.climbProbe = (this.climbProbe || 0) - dt;
      if (this.climbProbe <= 0) {
        this.climbProbe = 0.12;
        this.climbOK = this.tryMantle(0.6, 2.65, surf + 0.15, true);
      }
      this.canClimb = this.climbOK;
      if (this.canClimb && inp.jump) {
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

    if (this.grounded && !this.swim) {
      if (this.vel.y < 0) {
        this.vel.y = 0;
      }
      if (!wasGrounded) {
        const fall = this.fallFrom - this.pos.y;
        this.land = Math.min(1, 0.35 + Math.max(0, fall) * 0.18);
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
    // standing on something that moves: ride along with it, and press down on it with your weight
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
    // swimming nudges floating things about too
    if (this.swim && hs > 0.5) {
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

    this.safeT -= dt;
    if (
      this.grounded &&
      !this.groundBody &&
      !this.swim &&
      depth < 0 &&
      this.safeT <= 0
    ) {
      this.safe.copy(this.pos);
      this.safeT = 0.3;
    }
    if (this.pos.y < -30) {
      this.respawn(this.safe);
    }
    // footsteps, and how the body leans and banks
    if (this.grounded && !this.swim && hs > 0.8 && this.dashT < 0) {
      const rw = clamp((hs - 2.4) / 2.2, 0, 1);
      this.stepT -= (dt * hs) / (0.6 + 0.575 * rw); // one per footfall
      if (this.stepT <= 0) {
        this.stepT = 1;
        this.sfx?.step(
          // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          depth > 0.15 ? "water" : this.groundBody ? "wood" : "soft"
        );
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
    this.land = Math.max(0, this.land - dt * 5);
    this.surprise = Math.max(0, this.surprise - dt);
    return null;
  }

  // the picture: pose and skin the knight, the scarf, the shade, the blob shadow
  animate(dt, t) {
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.facing;
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    let lookYaw = null,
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
    const surf = waveY(this.pos.x, this.pos.z, t);
    this.hero.anim.update(dt, {
      speed: hs,
      grounded: this.grounded,
      vy: this.vel.y,
      land: this.land,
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
      down: this.down,
      attack: this.atk
        ? {
            step: this.atk.step,
            f: Math.min(1, this.atk.t / ATTACKS[this.atk.step].dur),
            w:
              (this.atk.chain ? 1 : Math.min(1, this.atk.t / 0.05)) *
              (this.atk.queued
                ? 1
                : Math.min(
                    1,
                    (ATTACKS[this.atk.step].dur - this.atk.t) / 0.12 + 0.15
                  )),
          }
        : null,
    });
    skinHero(this.hero);
    this.root.visible = !(
      this.inv > 0 &&
      this.hurtT <= 0 &&
      this.down <= 0 &&
      Math.floor(this.inv * 14) % 2 === 0
    ); // blink while the grace lasts

    const lit =
      this.w.sunlit([this.pos.x, this.pos.y + 1.5, this.pos.z]) && !this.dive
        ? 1
        : 0.15;
    this.sunK.value += (lit - this.sunK.value) * damp(8, dt);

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

// The camera. Outdoors it trails behind and swings round as you run; in the water it sits lower and further
// back; under water it drops level with you. Indoors (a room weight from 0 to 1, so it blends as you walk in
// through the door) it rises to look down into the room from its best side, narrows its field of view and
// ignores that house's walls (they fade away instead of shoving the camera in). Every setting eases on a
// spring, so changes of framing glide rather than cut.
export class FollowCam {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  cam: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  curDist: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  dist: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  fov: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  height: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  manualT: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  pitch: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  pitchUser: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  room: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  roomW: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  target: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  time: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  w: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  yaw: any;

  constructor(camera, world) {
    this.cam = camera;
    this.w = world;
    this.yaw = 0;
    this.pitch = 0.24;
    this.dist = 4.8;
    this.curDist = 4.8;
    this.height = 1.3;
    this.fov = 56;
    this.target = new THREE.Vector3();
    this.manualT = 9;
    this.room = null;
    this.roomW = 0;
    this.pitchUser = 0;
    this.time = 0;
  }
  snap(player) {
    this.yaw = player.facing + Math.PI;
    this.target.copy(player.pos).add(new THREE.Vector3(0, this.height, 0));
    this.apply();
  }
  update(dt, player, inp) {
    this.time = player.t;
    if (
      Math.abs(inp.camX) +
        Math.abs(inp.camY) +
        Math.abs(inp.mouseX) +
        Math.abs(inp.mouseY) >
      0.01
    ) {
      this.manualT = 0;
    } else {
      this.manualT += dt;
    }
    this.yaw -= inp.camX * 2.4 * dt + inp.mouseX * 0.0042;
    this.pitchUser = clamp(
      this.pitchUser + inp.camY * 1.4 * dt + inp.mouseY * 0.003,
      -0.5,
      0.9
    );
    // the framing we want right now
    const w = this.roomW;
    let pitch = 0.24 + (0.84 - 0.24) * w,
      dist = 4.8 + (5.6 - 4.8) * w,
      height = 1.3 - 0.15 * w,
      fov = 56 - 8 * w;
    if (player.swim) {
      pitch = 0.32;
      dist = 5.2;
      height = 1.0;
    }
    if (player.dive) {
      pitch = 0.12;
      dist = 4.4;
      height = 1.3;
    }
    const k = damp(3.2, dt);
    this.pitch +=
      (clamp(pitch + this.pitchUser * (1 - w * 0.6), -0.15, 1.3) - this.pitch) *
      k;
    this.dist += (dist - this.dist) * k;
    this.height += (height - this.height) * k;
    if (Math.abs(fov - this.fov) > 0.01) {
      this.fov += (fov - this.fov) * k;
      this.cam.fov = this.fov;
      this.cam.updateProjectionMatrix();
    }
    // yaw: indoors, drift toward the room's best viewing side; outdoors, swing in behind when running
    const hs = Math.hypot(player.vel.x, player.vel.z);
    if (w > 0.05 && this.room && this.manualT > 0.6) {
      const d = wrapA(this.room.yaw - this.yaw);
      this.yaw += d * damp(2.2, dt) * w;
    } else if (this.manualT > 1.0 && hs > 0.5 && player.dashT < 0) {
      const behind = player.facing + Math.PI,
        d = wrapA(behind - this.yaw);
      this.yaw +=
        d *
        damp(player.swim ? 0.8 : 1.1, dt) *
        Math.min(1, Math.abs(Math.sin(d)) + 0.25) *
        (Math.cos(d) < -0.5 ? 0.25 : 1);
    }
    // follow: tight sideways, loose vertically in the air (so jumps don't shake the view)
    const want = player.pos.clone().add(new THREE.Vector3(0, this.height, 0));
    this.target.x += (want.x - this.target.x) * damp(10, dt);
    this.target.z += (want.z - this.target.z) * damp(10, dt);
    this.target.y +=
      (want.y - this.target.y) *
      damp(player.grounded || player.swim ? 7 : 2.2, dt);
    if (want.y < this.target.y - 2.5) {
      this.target.y = want.y + 2.5;
    }
    this.apply(dt);
  }
  apply(dt = 1) {
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    const free = this.w.clearance(
      this.target,
      this.target.clone().addScaledVector(dir, this.dist),
      0.3,
      this.roomW > 0.3 ? this.room?.hi : null
    );
    const d = Math.max(1.5, Math.min(this.dist, free));
    this.curDist =
      d < this.curDist ? d : this.curDist + (d - this.curDist) * damp(2.5, dt);
    this.cam.position.copy(this.target).addScaledVector(dir, this.curDist);
    // never sit right on the water surface (it would cut the picture in two)
    const s = waveY(this.cam.position.x, this.cam.position.z, this.time);
    if (Math.abs(this.cam.position.y - s) < 0.2) {
      this.cam.position.y = s + (this.cam.position.y >= s ? 0.2 : -0.2);
    }
    this.cam.lookAt(this.target.x, this.target.y + 0.1, this.target.z);
  }
}
