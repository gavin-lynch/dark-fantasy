// The dead of Hollowmere, risen in the long dusk. Rigid segmented bodies like the PS1's (every part its own
// low-poly mesh on a joint, flat shaded, all painted on one small 128 px page), each run by a little state machine:
//  - Grave thralls: skeletons with notched swords (some with a rusty helm and a buckler). They wander near home,
//    spot you, rattle and shamble over, raise the sword (eyes flare: your cue to roll), and cut. Three hits and they
//    fall apart into bones that bounce, settle and sink away. In the graveyard they lie under the turf and claw
//    their way up when you come close.
//  - Gloom bats: hang in the air, circle you, then swoop at you. One hit. Their wings are a real bat's frame (arm,
//    forearm, three fingers) with the membrane stretched between, rebuilt each frame as they beat, fold and sweep.
//  - Barrow brutes: hulking armoured dead with a stone maul. Slow, with a long wind-up and a ground slam that
//    throws you from 2.6 m. Eight hits; only the overhead chop (or every third hit) staggers one.
// Thralls and brutes are kinematic capsules on Rapier's character controller (steps, slopes, walls, props), and
// won't walk off a ledge or into deep water. They only think while you're within 70 m, stay on a leash round
// home, stay destroyed once destroyed (a cleared place stays cleared), and at dawn they all crumble.
import type { HitDir } from "@df/runtime/combat/hit.ts";
import { decay } from "@df/core/anim/feel.ts";
import * as THREE from "three";
import type { KinematicCharacterController } from "@dimforge/rapier3d-compat";
import { clamp, ease } from "@df/core/math/scalar.ts";
import type { Physics } from "@df/sim/physics.ts";
import { flags, GRAVITY, GROUP, groups, RAPIER } from "@df/sim/rapier.ts";
import { mat } from "@df/render/material/material.ts";
import { rng } from "@df/core/math/random.ts";
import type { World } from "@df/sim/world.ts";
import { blobShadow } from "@df/runtime/fx/shadow.ts";
import { kinematicCapsule, walkController } from "@df/sim/mover.ts";
import { FOE_WALK, KIND } from "../../content/foe-kinds.ts";
import type { Sfx } from "../../presentation/sfx.ts";
import type { Player } from "../player/player.ts";
import { page } from "./paint.ts";
import type {
  Bone,
  EnemyEvent,
  Foe,
  FoeKind,
  FoeState,
  Rig,
  SpawnOpts,
} from "./types.ts";
import { enter } from "@df/core/time/timed.ts";
import { sweep } from "@df/core/fx/sweep.ts";
import { thrallModel, bruteModel, batModel } from "./build.ts";
import { think } from "./walker-brain.ts";
import { thinkBat } from "./bat-brain.ts";
import { poseFoe } from "./posing.ts";

export class Enemies {
  world: World;
  atlas: THREE.Texture;
  controller: KinematicCharacterController;
  debris: Bone[];
  ended: boolean;
  events: EnemyEvent[];
  filter: number;
  list: Foe[];
  phys: Physics;
  player: Player;
  rayFilter: number;
  scene: THREE.Scene;
  sfx: Sfx | null;

  constructor(
    scene: THREE.Scene,
    {
      world,
      phys,
      player,
      sfx,
      atlas,
    }: {
      world: World;
      phys: Physics;
      player: Player;
      sfx: Sfx;
      atlas: THREE.Texture;
    }
  ) {
    this.scene = scene;
    this.world = world;
    this.phys = phys;
    this.player = player;
    this.sfx = sfx;
    this.atlas = atlas;
    this.list = [];
    this.debris = [];
    this.events = [];
    this.ended = false;
    this.controller = walkController(phys.world, FOE_WALK);
    this.filter = groups(
      GROUP.ENEMY,
      flags(GROUP.STATIC, GROUP.PROP, GROUP.PLANK, GROUP.CHAR, GROUP.ENEMY)
    );
    this.rayFilter = groups(
      GROUP.ENEMY,
      flags(GROUP.STATIC, GROUP.PROP, GROUP.PLANK)
    );
  }
  // kind, where, options ({ buried, helm, shield, yaw })
  spawn(kind: string, x: number, y: number, z: number, opts: SpawnOpts = {}) {
    // the rest of the foe is filled in by make(), right below
    const foe = {
      kind,
      K: KIND[kind as FoeKind],
      home: new THREE.Vector3(x, y, z),
      o: opts,
      seed: this.list.length * 7.31 + 1,
    } as Foe;
    this.list.push(foe);
    this.make(foe);
    return foe;
  }
  make(foe: Foe) {
    const rand = rng(Math.floor(foe.seed * 1000));
    const { K: stats, o: opts } = foe;
    foe.r = rand;
    foe.alive = true;
    foe.hp = stats.hp;
    foe.pos = foe.home.clone();
    foe.vel = new THREE.Vector3();
    foe.yaw = opts.yaw ?? rand() * 6.28;
    if (opts.buried) {
      foe.state = "buried";
    } else if (foe.kind === "bat") {
      foe.state = "hover";
    } else {
      foe.state = "idle";
    }
    foe.st = rand() * 2;
    foe.cd = 0;
    foe.flash = 0;
    foe.phase = rand() * 6;
    foe.speed = 0;
    foe.hits = 0;
    foe.cur = {};
    foe.wander = null;
    foe.deadT = 0;
    foe.grounded = true;
    foe.orbit = rand() * 6.28;
    foe.mat = mat({ map: page(), mode: "lit", amb: 0.55, alphaTest: 0.5 });
    foe.thin = mat({
      map: page(),
      mode: "lit",
      amb: 0.55,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    foe.eyeMat = mat({ map: page(), mode: "unlit", color: stats.eye });
    foe.eyeCol = new THREE.Color(stats.eye);
    let model: Rig;
    if (foe.kind === "thrall") {
      model = thrallModel(foe, rand);
    } else if (foe.kind === "brute") {
      model = bruteModel(foe, rand);
    } else {
      model = batModel(foe, rand);
    }
    foe.root = model.root;
    foe.J = model.J;
    foe.parts = model.parts;
    this.scene.add(foe.root);
    if (this.atlas) {
      foe.shadow = blobShadow(this.atlas);
      foe.shadow.scale.setScalar(
        (() => {
          if (foe.kind === "brute") {
            return 1.9;
          }
          if (foe.kind === "bat") {
            return 1.1;
          }
          return 1.2;
        })()
      );
      this.scene.add(foe.shadow);
    }
    if (foe.kind !== "bat") {
      const { body, collider } = kinematicCapsule(
        this.phys.world,
        { x: foe.pos.x, y: foe.pos.y + foe.K.half + foe.K.rad, z: foe.pos.z },
        foe.K.half,
        foe.K.rad,
        this.filter,
        0
      );
      foe.body = body;
      foe.col = collider;
      if (foe.state === "buried") {
        foe.col.setEnabled(false);
      }
    }
    this.place(foe);
  }

  targets() {
    return this.list.filter(
      (foe) =>
        foe.alive &&
        foe.state !== "buried" &&
        !(foe.state === "rise" && foe.st < 0.5)
    );
  }
  center(foe: Foe) {
    void this.list;
    return foe.kind === "bat"
      ? foe.pos
      : new THREE.Vector3(foe.pos.x, foe.pos.y + foe.K.h * 0.5, foe.pos.z);
  }
  // a sword hit: dir is the push direction (x, z), dmg 1 or 2; returns whether it was destroyed
  hurt(foe: Foe, dir: HitDir, power: number, dmg: number, step: number) {
    if (!foe.alive) {
      return false;
    }
    foe.hp -= dmg;
    foe.flash = 1;
    foe.hits += 1;
    if (foe.hp <= 0) {
      this.kill(foe, dir, power);
      return true;
    }
    const heavy = foe.kind === "brute";
    foe.vel.x += dir.x * (heavy ? 1.6 : 5.5) * power;
    foe.vel.z += dir.z * (heavy ? 1.6 : 5.5) * power;
    if (!heavy || step === 2 || foe.hits % 3 === 0) {
      this.set(foe, "stagger");
    } else if (
      foe.state === "idle" ||
      foe.state === "return" ||
      foe.state === "alert"
    ) {
      this.set(foe, "chase");
    }
    this.sfx?.rattle(heavy ? 0.6 : 1);
    return false;
  }
  kill(foe: Foe, dir: HitDir, power: number) {
    foe.alive = false;
    foe.deadT = 0;
    this.dropBody(foe);
    foe.root.updateMatrixWorld(true);
    for (const piece of foe.parts) {
      this.scene.attach(piece);
      const upSpeed = foe.kind === "bat" ? 0.5 : 2.5 + Math.random() * 3;
      this.debris.push({
        m: piece,
        v: new THREE.Vector3(
          dir.x * power * (1.5 + Math.random() * 2.5) +
            (Math.random() - 0.5) * 3,
          upSpeed,
          dir.z * power * (1.5 + Math.random() * 2.5) +
            (Math.random() - 0.5) * 3
        ),
        w: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        gy: foe.kind === "bat" ? this.groundAt(foe.pos) : foe.pos.y,
        t: 0,
        f: foe,
      });
    }
    this.scene.remove(foe.root);
    if (foe.shadow) {
      this.scene.remove(foe.shadow);
    }
    this.events.push({ die: this.center(foe).clone(), kind: foe.kind });
    if (Math.random() < (foe.kind === "brute" ? 1 : 0.4)) {
      this.events.push({
        drop: new THREE.Vector3(
          foe.pos.x,
          foe.kind === "bat" ? this.groundAt(foe.pos) : foe.pos.y,
          foe.pos.z
        ),
      });
    }
  }
  /** the foe's capsule leaves the physics world */
  dropBody(foe: Foe) {
    if (foe.col && foe.body) {
      this.phys.world.removeCollider(foe.col, false);
      this.phys.world.removeRigidBody(foe.body);
      foe.col = null;
      foe.body = null;
    }
  }
  groundAt(point: THREE.Vector3) {
    const hit = this.phys.world.castRay(
      new RAPIER.Ray(
        { x: point.x, y: point.y + 0.5, z: point.z },
        { x: 0, y: -1, z: 0 }
      ),
      40,
      true,
      undefined,
      this.rayFilter
    );
    return hit ? point.y + 0.5 - hit.timeOfImpact : point.y - 2;
  }
  set(foe: Foe, newState: FoeState) {
    if (foe.state === newState && newState !== "stagger") {
      return;
    }
    enter(foe, newState);
    foe.struck = false;
    if (newState === "alert") {
      this.sfx?.[
        (() => {
          if (foe.kind === "brute") {
            return "growl";
          }
          if (foe.kind === "bat") {
            return "screech";
          }
          return "hiss";
        })()
      ]?.();
    }
    if (newState === "windup") {
      this.sfx?.[foe.kind === "brute" ? "growl" : "rattle"]?.(
        foe.kind === "brute" ? 1.3 : 0.7
      );
    }
    if (newState === "strike") {
      this.sfx?.foeSwing?.(foe.kind === "brute");
    }
    if (newState === "swoop") {
      this.sfx?.screech?.(0.7);
    }
    if (newState === "rise") {
      this.sfx?.rise?.();
      this.events.push({ rise: foe.home.clone() });
    }
  }
  // every hostile one goes home (after the knight falls)
  calm() {
    for (const foe of this.list) {
      if (foe.alive && foe.state !== "buried") {
        foe.hp = foe.K.hp;
        this.set(foe, foe.kind === "bat" ? "hover" : "return");
      }
    }
  }
  // dawn: the dead crumble, and don't come back
  dawn() {
    this.ended = true;
    for (const foe of this.list) {
      if (foe.alive) {
        if (foe.state === "buried") {
          foe.alive = false;
          this.scene.remove(foe.root);
          this.dropBody(foe);
          continue;
        }
        this.kill(foe, { x: 0, z: 0 }, 0.3);
      }
    }
  }

  // active: false while you talk, on the title screen, in the finale (they stand still; bones still fall)
  update(dt: number, t: number, active = true) {
    const { player } = this,
      playerPos = player.pos;
    const able = active && !(player.downedT > 0) && !player.swim;
    for (const foe of this.list) {
      this.updateOne(foe, dt, t, active, able, playerPos);
    }
    // bones: thrown, bouncing, settling, then sinking away
    sweep(this.debris, (bone) => this.updateBone(bone, dt));
  }
  updateOne(
    foe: Foe,
    dt: number,
    t: number,
    active: boolean,
    able: boolean,
    playerPos: THREE.Vector3
  ) {
    if (!foe.alive) {
      foe.deadT += dt;
      // (destroyed stays destroyed: a place you've cleared stays cleared)
      return;
    }
    const near = foe.pos.distanceTo(playerPos) < 70;
    if (!near && foe.state !== "buried") {
      foe.root.visible = foe.pos.distanceTo(playerPos) < 120;
      return;
    }
    foe.root.visible = true;
    if (!active) {
      poseFoe(this, foe, dt, t);
      return;
    }
    foe.st += dt;
    foe.cd -= dt;
    foe.flash = decay(foe.flash, 6, dt);
    if (foe.kind === "bat") {
      thinkBat(this, foe, dt, t, able);
    } else {
      think(this, foe, dt, t, able);
    }
    poseFoe(this, foe, dt, t);
    this.updateShadow(foe);
    const brightness = 1 + foe.flash * 2.6;
    foe.mat.uniforms.uColor.value.setScalar(brightness);
    foe.thin.uniforms.uColor.value.setScalar(brightness);
  }
  updateShadow(foe: Foe) {
    if (!foe.shadow) {
      return;
    }
    const groundY = foe.kind === "bat" ? this.groundAt(foe.pos) : foe.pos.y,
      height = foe.pos.y - groundY;
    foe.shadow.visible = foe.state !== "buried" && height < 12;
    foe.shadow.position.set(foe.pos.x, groundY + 0.03, foe.pos.z);
    if (foe.kind === "bat") {
      foe.shadow.scale.setScalar(Math.max(0.45, 1.3 - height * 0.12));
    }
  }
  /** one bone's frame; false once it has sunk away */
  updateBone(bone: Bone, dt: number) {
    const { m: mesh } = bone;
    bone.t += dt;
    if (bone.t < 4) {
      this.flyBone(bone, dt);
    } else if (bone.t < 6) {
      mesh.position.y -= dt * 0.35;
    } else {
      this.scene.remove(mesh);
      return false;
    }
    return true;
  }
  flyBone(bone: Bone, dt: number) {
    const { m: mesh } = bone;
    bone.v.y -= GRAVITY * 0.9 * dt;
    mesh.position.addScaledVector(bone.v, dt);
    mesh.rotation.x += bone.w.x * dt;
    mesh.rotation.y += bone.w.y * dt;
    mesh.rotation.z += bone.w.z * dt;
    if (mesh.position.y >= bone.gy + 0.05) {
      return;
    }
    mesh.position.y = bone.gy + 0.05;
    if (bone.v.y < -1.2) {
      bone.v.y *= -0.32;
      bone.v.x *= 0.55;
      bone.v.z *= 0.55;
      bone.w.multiplyScalar(0.5);
      if (Math.random() < 0.3) {
        this.sfx?.clack?.();
      }
    } else {
      bone.v.set(0, 0, 0);
      bone.w.multiplyScalar(0.8);
    }
  }
  place(foe: Foe) {
    void this.list;
    foe.root.position.copy(foe.pos);
    foe.root.rotation.y = foe.yaw;
    if (foe.state === "buried") {
      foe.root.position.y -= 1.95;
    }
    if (foe.state === "rise") {
      foe.root.position.y -= 1.95 * (1 - ease(clamp(foe.st / 1.3, 0, 1)));
    }
  }
  // can it step forward this way? (not off a ledge, not into deep water)
  safe(foe: Foe, dx: number, dz: number) {
    const rayStart = {
      x: foe.pos.x + dx * 0.9,
      y: foe.pos.y + 0.6,
      z: foe.pos.z + dz * 0.9,
    };
    const hit = this.phys.world.castRay(
      new RAPIER.Ray(rayStart, { x: 0, y: -1, z: 0 }),
      2.4,
      true,
      undefined,
      this.rayFilter
    );
    return hit && rayStart.y - hit.timeOfImpact > -0.7;
  }
}
