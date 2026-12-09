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
import type { Prop } from "@df/sim/physics.ts";
import { turnAt } from "@df/core/motion/locomotion.ts";
import { decay } from "@df/core/anim/feel.ts";
import * as THREE from "three";
import type { PoseMap } from "@df/core/anim/pose.ts";
import type { Rng } from "@df/core/math/random.ts";
import type { KinematicCharacterController } from "@dimforge/rapier3d-compat";
import { clamp, damp, ease, wrapA } from "@df/core/math/scalar.ts";
import type { Physics } from "@df/sim/physics.ts";
import { flags, GRAVITY, GROUP, groups, RAPIER } from "@df/sim/rapier.ts";
import { mat } from "@df/render/material/material.ts";
import { rng } from "@df/core/math/random.ts";
import type { World } from "@df/sim/world.ts";
import { blobShadow } from "@df/runtime/fx/shadow.ts";
import { kinematicCapsule, walkController } from "@df/sim/mover.ts";
import { FOE_WALK, KIND, LEASH } from "../../content/foe-kinds.ts";
import type { Sfx } from "../../presentation/sfx.ts";
import type { Player } from "../player/player.ts";
import { geo, WING_TRIS } from "./geo.ts";
import { page } from "./paint.ts";
import { batWings, manBodyPose, manStatePose, manWalkPose } from "./pose.ts";
import type {
  Axis,
  BatFoe,
  BatIntent,
  Bone,
  EnemyEvent,
  Foe,
  FoeKind,
  FoeState,
  Rig,
  SpawnOpts,
  WalkerFoe,
  WalkerIntent,
} from "./types.ts";
import { arriveVel, yawRate } from "@df/core/motion/steer.ts";
import { enter } from "@df/core/time/timed.ts";
import { sweep } from "@df/core/fx/sweep.ts";

type RigKit = ReturnType<Enemies["rig"]>;
// a walker's arms and legs: shoulder, elbow, wrist off the chest and hip, knee, ankle off the hips, left then right
interface LimbSpec {
  shoulder: [x: number, y: number];
  upper: THREE.BufferGeometry;
  elbow: number;
  fore: THREE.BufferGeometry;
  wrist: number;
  hand: THREE.BufferGeometry;
  hip: [x: number, y: number];
  thigh: THREE.BufferGeometry;
  knee: number;
  shin: THREE.BufferGeometry;
  ankle: number;
  foot: THREE.BufferGeometry;
}
function limbs(
  { joint, part }: Pick<RigKit, "joint" | "part">,
  solidMat: THREE.Material,
  spec: LimbSpec
) {
  for (const [tag, side] of [
    ["L", 1],
    ["R", -1],
  ] as [string, number][]) {
    joint(`sh${tag}`, "chest", side * spec.shoulder[0], spec.shoulder[1], 0);
    part(`sh${tag}`, spec.upper, solidMat);
    joint(`el${tag}`, `sh${tag}`, 0, spec.elbow, 0);
    part(`el${tag}`, spec.fore, solidMat);
    joint(`wr${tag}`, `el${tag}`, 0, spec.wrist, 0);
    part(`wr${tag}`, spec.hand, solidMat);
    joint(`th${tag}`, "hips", side * spec.hip[0], spec.hip[1], 0);
    part(`th${tag}`, spec.thigh, solidMat);
    joint(`kn${tag}`, `th${tag}`, 0, spec.knee, 0);
    part(`kn${tag}`, spec.shin, solidMat);
    joint(`ft${tag}`, `kn${tag}`, 0, spec.ankle, 0);
    part(`ft${tag}`, spec.foot, solidMat);
  }
}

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
      model = this.thrall(foe, rand);
    } else if (foe.kind === "brute") {
      model = this.brute(foe, rand);
    } else {
      model = this.bat(foe, rand);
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

  // ---- models: joints are Groups; each part is a Mesh on its joint ----
  rig() {
    void this.list;
    const root = new THREE.Group(),
      body = new THREE.Group();
    root.add(body);
    const joints: Record<string, THREE.Object3D> = { body },
      parts: THREE.Object3D[] = [];
    const joint = (
      name: string,
      parent: string,
      x: number,
      y: number,
      z: number
    ) => {
      const node = new THREE.Group();
      node.position.set(x, y, z);
      joints[parent].add(node);
      joints[name] = node;
      return node;
    };
    const part = (
      jointName: string,
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      x = 0,
      y = 0,
      z = 0
    ) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      joints[jointName].add(mesh);
      parts.push(mesh);
      return mesh;
    };
    return { root, J: joints, parts, joint, part };
  }
  thrall(foe: WalkerFoe, rand: Rng): Rig {
    const geos = geo(),
      solidMat = foe.mat,
      thinMat = foe.thin,
      { eyeMat } = foe,
      { root, J: joints, parts, joint, part } = this.rig();
    joint("hips", "body", 0, 0.92, 0);
    part("hips", geos.pelvis, solidMat);
    part("hips", geos.rag, thinMat);
    joint("spine", "hips", 0, 0.05, -0.01);
    part("spine", geos.spine, solidMat);
    joint("chest", "spine", 0, 0.2, 0);
    part("chest", geos.ribs, thinMat);
    part("chest", geos.collar, solidMat);
    joint("neck", "chest", 0, 0.36, 0.01);
    part("neck", geos.neck, solidMat);
    joint("head", "neck", 0, 0.07, 0.01);
    joints.head.scale.setScalar(1.22);
    part("head", geos.cranium, solidMat);
    part("head", geos.face, solidMat);
    for (const side of [-1, 1]) {
      part("head", geos.eye, eyeMat, side * 0.034, 0.112, 0.128);
    }
    if (foe.o.shroud ?? rand() < 0.6) {
      joint("cape", "chest", 0, 0.35, -0.08);
      part("cape", geos.shroud, thinMat);
    }
    if (foe.o.helm ?? rand() < 0.45) {
      part("head", geos.helm, solidMat);
    }
    joint("jaw", "head", 0, 0.03, 0.02);
    part("jaw", geos.jaw, solidMat);
    limbs({ joint, part }, solidMat, {
      shoulder: [0.21, 0.33],
      upper: geos.upper,
      elbow: -0.3,
      fore: geos.fore,
      wrist: -0.28,
      hand: geos.hand,
      hip: [0.1, -0.03],
      thigh: geos.thigh,
      knee: -0.42,
      shin: geos.shin,
      ankle: -0.43,
      foot: geos.foot,
    });
    joint("blade", "wrR", 0, -0.08, 0.01);
    joints.blade.rotation.x = 1.15;
    part("blade", geos.sword, solidMat); // held point-forward, a little down
    if (foe.o.shield ?? rand() < 0.4) {
      part("wrL", geos.buckler, solidMat, 0.06, -0.08, 0.02);
    }
    return { root, J: joints, parts };
  }
  brute(foe: WalkerFoe, _r: Rng): Rig {
    const geos = geo(),
      solidMat = foe.mat,
      thinMat = foe.thin,
      { eyeMat } = foe,
      { root, J: joints, parts, joint, part } = this.rig();
    joint("hips", "body", 0, 1.24, 0);
    part("hips", geos.bPelvis, solidMat);
    part("hips", geos.bLoin, thinMat);
    joint("spine", "hips", 0, 0.12, 0);
    part("spine", geos.bBelly, solidMat);
    joint("chest", "spine", 0, 0.24, 0.02);
    part("chest", geos.bTorso, solidMat);
    for (const side of [-1, 1]) {
      const pauldron = part(
        "chest",
        geos.bPaul,
        solidMat,
        side * 0.46,
        0.64,
        0
      );
      pauldron.rotation.z = -side * 0.35;
    }
    joint("neck", "chest", 0, 0.68, 0.16);
    joint("head", "neck", 0, 0.02, 0.02);
    part("head", geos.bHead, solidMat);
    part("head", geos.bSlit, eyeMat, 0, 0.16, 0.162);
    for (const side of [-1, 1]) {
      const horn = part("head", geos.bHorn, solidMat, side * 0.14, 0.2, 0);
      horn.rotation.set(-0.3, 0, -side * 0.9);
    }
    joint("jaw", "head", 0, 0, 0);
    limbs({ joint, part }, solidMat, {
      shoulder: [0.5, 0.58],
      upper: geos.bUpper,
      elbow: -0.5,
      fore: geos.bFore,
      wrist: -0.48,
      hand: geos.bHand,
      hip: [0.2, -0.08],
      thigh: geos.bThigh,
      knee: -0.52,
      shin: geos.bShin,
      ankle: -0.55,
      foot: geos.bFoot,
    });
    joint("blade", "wrR", 0, -0.1, 0.02);
    joints.blade.rotation.x = 0.55;
    part("blade", geos.maul, solidMat);
    return { root, J: joints, parts };
  }
  bat(foe: BatFoe, _r: Rng): Rig {
    const geos = geo(),
      solidMat = foe.mat,
      thinMat = foe.thin,
      { eyeMat } = foe,
      { root, J: joints, parts, joint, part } = this.rig();
    joints.body.scale.setScalar(1.3);
    joint("torso", "body", 0, 0, 0);
    part("torso", geos.batBody, solidMat);
    joint("head", "torso", 0, 0.035, 0.2);
    part("head", geos.batHead, solidMat);
    part("head", geos.batSnout, solidMat);
    part("head", geos.batEars, thinMat);
    for (const side of [-1, 1]) {
      part("head", geos.batEye, eyeMat, side * 0.04, 0.03, 0.078);
    }
    joint("jaw", "head", 0, -0.02, 0.06);
    part("jaw", geos.batJaw, solidMat);
    for (const [tag, side] of [
      ["L", 1],
      ["R", -1],
    ] as [string, number][]) {
      joint(`leg${tag}`, "torso", side * 0.045, -0.06, -0.15);
      part(`leg${tag}`, geos.batLeg, solidMat);
    }
    joint("tail", "torso", 0, -0.03, -0.2);
    part("tail", geos.batTail, thinMat);
    // the wings: rebuilt every frame from the frame of bones (see wing())
    foe.wings = [1, -1].map((side) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 9), 3)
      );
      geometry.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 6), 2)
      );
      geometry.setAttribute(
        "normal",
        new THREE.Float32BufferAttribute(new Float32Array(WING_TRIS * 9), 3)
      );
      const wingMesh = part("torso", geometry, thinMat);
      wingMesh.frustumCulled = false;
      return { sd: side, g: geometry };
    });
    foe.wp = { a: 0.4, ao: 0.4, fold: 0.2, sweep: 0 };
    return { root, J: joints, parts };
  }

  // ---- what the knight's sword can hit ----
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
      this.pose(foe, dt, t);
      return;
    }
    foe.st += dt;
    foe.cd -= dt;
    foe.flash = decay(foe.flash, 6, dt);
    if (foe.kind === "bat") {
      this.thinkBat(foe, dt, t, able);
    } else {
      this.think(foe, dt, t, able);
    }
    this.pose(foe, dt, t);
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

  // ---- thralls and brutes ----
  think(foe: WalkerFoe, dt: number, _t: number, able: boolean) {
    const { K: stats } = foe,
      { player } = this,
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
    this.thinkState(foe, intent);
    const { turn } = intent;
    let { want } = intent;
    if (intent.face !== null) {
      foe.yaw = turnAt(foe.yaw, intent.face, turn, dt);
    }
    // walk: ease toward the wanted speed along the facing; knock-back dies away; keep off ledges and deep water
    const faceX = Math.sin(foe.yaw),
      faceZ = Math.cos(foe.yaw);
    if (want > 0 && !this.safe(foe, faceX, faceZ)) {
      want = 0;
    }
    const wantVX = faceX * want,
      wantVZ = faceZ * want,
      blend = damp(foe.state === "strike" ? 12 : 7, dt);
    foe.vel.x += (wantVX - foe.vel.x) * blend;
    foe.vel.z += (wantVZ - foe.vel.z) * blend;
    if (foe.state === "rise" || foe.state === "buried") {
      foe.vel.set(0, 0, 0);
      this.place(foe);
      return;
    }
    this.moveThrall(foe, dt);
  }
  // gravity, collision, and the kinematic body follow
  moveThrall(foe: WalkerFoe, dt: number) {
    if (!(foe.col && foe.body)) {
      throw new Error(
        "a thrall or brute always has its capsule while it moves"
      );
    }
    const { K: stats } = foe;
    foe.vel.y = foe.grounded ? -1 : Math.max(-25, foe.vel.y - GRAVITY * dt);
    const move = { x: foe.vel.x * dt, y: foe.vel.y * dt, z: foe.vel.z * dt };
    this.controller.computeColliderMovement(
      foe.col,
      move,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      this.filter
    );
    const moved = this.controller.computedMovement();
    foe.grounded = this.controller.computedGrounded();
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
    this.place(foe);
  }
  // one state's thinking: sets the wanted speed, facing and turn rate in c, and moves between states
  thinkState(foe: WalkerFoe, intent: WalkerIntent) {
    switch (foe.state) {
      case "buried":
        return this.thinkBuried(foe, intent);
      case "rise":
        intent.face = intent.toP;
        intent.turn = 2;
        if (foe.st > 1.5) {
          this.set(foe, "chase");
        }
        return;
      case "idle":
        return this.thinkIdle(foe, intent);
      case "alert":
        intent.face = intent.toP;
        if (foe.st > 0.5) {
          this.set(foe, "chase");
        }
        return;
      case "chase":
        return this.thinkChase(foe, intent);
      case "windup":
        intent.face = intent.toP;
        intent.turn = foe.kind === "brute" ? 1.2 : 2.5;
        if (foe.st > foe.K.wind) {
          this.set(foe, "strike");
        }
        return;
      case "strike":
        return this.thinkStrike(foe, intent);
      case "recover":
        if (foe.st > foe.K.rec) {
          foe.cd = 0.5 + foe.r() * 0.9;
          this.set(foe, "chase");
        }
        return;
      case "stagger":
        if (foe.st > foe.K.stag) {
          foe.cd = Math.max(foe.cd, 0.35);
          this.set(foe, "chase");
        }
        return;
      case "return":
        return this.thinkReturn(foe, intent);
      default:
    }
  }
  thinkBuried(foe: WalkerFoe, intent: WalkerIntent) {
    if (intent.able && intent.dist < 8.5 && Math.abs(intent.dy) < 3) {
      this.set(foe, "rise");
      if (!foe.col) {
        throw new Error("a buried thrall always has its capsule");
      }
      foe.col.setEnabled(true);
      foe.yaw = intent.toP;
    }
  }
  thinkIdle(foe: WalkerFoe, intent: WalkerIntent) {
    const { K: stats } = foe;
    if (intent.sees) {
      this.set(foe, "alert");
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
  thinkChase(foe: WalkerFoe, intent: WalkerIntent) {
    const { K: stats } = foe;
    if (
      !intent.able ||
      intent.dist > stats.sight * 1.7 ||
      intent.homeD > LEASH
    ) {
      this.set(foe, "return");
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
      this.set(foe, "windup");
    }
  }
  thinkStrike(foe: WalkerFoe, intent: WalkerIntent) {
    const { K: stats } = foe;
    intent.want = foe.st < stats.strike ? stats.lunge : 0;
    if (!foe.struck && foe.st > stats.strike * 0.5) {
      foe.struck = true;
      this.strike(foe);
    }
    if (foe.st > stats.strike) {
      this.set(foe, "recover");
    }
  }
  thinkReturn(foe: WalkerFoe, intent: WalkerIntent) {
    const { K: stats } = foe;
    const toHomeX = foe.home.x - foe.pos.x,
      toHomeZ = foe.home.z - foe.pos.z;
    intent.want = stats.walk * 1.6;
    intent.face = Math.atan2(toHomeX, toHomeZ);
    if (intent.homeD < 1.2) {
      foe.hp = stats.hp;
      this.set(foe, "idle");
    } else if (
      intent.sees &&
      intent.homeD < LEASH * 0.6 &&
      intent.dist < stats.sight * 0.8
    ) {
      this.set(foe, "alert");
    }
  }
  // the blow lands: a cut in front (thralls), a slam that hits all round where the maul comes down (brutes)
  strike(foe: WalkerFoe) {
    const { K: stats } = foe,
      { player } = this,
      faceX = Math.sin(foe.yaw),
      faceZ = Math.cos(foe.yaw);
    if (foe.kind === "brute") {
      this.slam(foe, faceX, faceZ);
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
  slam(foe: WalkerFoe, faceX: number, faceZ: number) {
    const { K: stats } = foe,
      { player } = this;
    const impact = new THREE.Vector3(
      foe.pos.x + faceX * 2.0,
      foe.pos.y,
      foe.pos.z + faceZ * 2.0
    );
    this.events.push({ slam: impact.clone() });
    if (
      Math.hypot(player.pos.x - impact.x, player.pos.z - impact.z) < 2.6 &&
      Math.abs(player.pos.y - impact.y) < 1.6
    ) {
      player.hurt(stats.dmg, impact, stats.knock, 7);
    }
    for (const prop of this.phys.props) {
      slamProp(prop, impact);
    }
  }

  // ---- bats: hover at home, circle the knight, swoop ----
  thinkBat(foe: BatFoe, dt: number, t: number, able: boolean) {
    const { K: stats } = foe,
      { player } = this,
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
    this.batState(foe, intent, dt, t);
    this.batMove(foe, intent, dt);
  }
  // one bat state's thinking: sets the target point, speed and facing in c, and moves between states
  batState(foe: BatFoe, intent: BatIntent, dt: number, t: number) {
    switch (foe.state) {
      case "hover":
        this.batHover(foe, intent, t);
        return;
      case "alert":
        intent.target = foe.pos.clone().setY(foe.pos.y + 0.3);
        intent.face = this.batToPlayer(foe);
        if (foe.st > 0.4) {
          this.set(foe, "circle");
          foe.circT = 1.3 + foe.r() * 1.5;
        }
        return;
      case "circle":
        this.batCircle(foe, intent, dt, t);
        return;
      case "swoop":
        this.batSwoop(foe, intent);
        return;
      case "climb":
        intent.target = new THREE.Vector3(
          foe.pos.x - Math.sin(foe.yaw) * 3,
          this.player.pos.y + 4.5,
          foe.pos.z - Math.cos(foe.yaw) * 3
        );
        intent.sp = 6;
        if (foe.st > 0.8) {
          this.set(foe, "circle");
          foe.circT = 1.2 + foe.r() * 1.8;
        }
        return;
      case "stagger":
        intent.target = foe.pos.clone();
        intent.sp = 1;
        if (foe.st > 0.3) {
          this.set(foe, "circle");
        }
        return;
      case "return":
        intent.target = foe.home;
        intent.sp = 4.5;
        if (intent.homeD < 1.5) {
          this.set(foe, "hover");
        } else if (intent.sees && intent.homeD < LEASH * 0.6) {
          this.set(foe, "alert");
        }
        return;
      default:
    }
  }
  batToPlayer(foe: Foe) {
    const playerPos = this.player.pos;
    return Math.atan2(playerPos.x - foe.pos.x, playerPos.z - foe.pos.z);
  }
  batHover(foe: BatFoe, intent: BatIntent, t: number) {
    intent.target = new THREE.Vector3(
      foe.home.x + Math.cos(t * 0.6 + foe.seed) * 2.2,
      foe.home.y + Math.sin(t * 1.3 + foe.seed) * 0.5,
      foe.home.z + Math.sin(t * 0.6 + foe.seed) * 2.2
    );
    intent.sp = 2.5;
    if (intent.sees) {
      this.set(foe, "alert");
    }
  }
  batCircle(foe: BatFoe, intent: BatIntent, dt: number, t: number) {
    const playerPos = this.player.pos;
    if (!intent.able || intent.homeD > LEASH) {
      this.set(foe, "return");
      return;
    }
    foe.orbit += dt * 1.8;
    intent.target = new THREE.Vector3(
      playerPos.x + Math.cos(foe.orbit) * 3.6,
      playerPos.y + 2.6 + Math.sin(t * 2 + foe.seed) * 0.3,
      playerPos.z + Math.sin(foe.orbit) * 3.6
    );
    intent.sp = 7;
    intent.face = this.batToPlayer(foe);
    if (foe.st > foe.circT) {
      this.set(foe, "swoop");
    }
  }
  batSwoop(foe: BatFoe, intent: BatIntent) {
    intent.target = intent.chest;
    intent.sp = 10.5;
    intent.face = this.batToPlayer(foe);
    if (!foe.struck && intent.d3 < 0.95) {
      foe.struck = true;
      this.player.hurt(1, foe.pos, 5, 3);
      this.set(foe, "climb");
    } else if (foe.st > 1.1) {
      this.set(foe, "climb");
    }
  }
  // steer toward the target, keep above the ground, and face along the flight
  batMove(foe: BatFoe, intent: BatIntent, dt: number) {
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
    const floor = this.world.H(foe.pos.x, foe.pos.z) + 0.7;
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

  // ---- poses ----
  pose(foe: Foe, dt: number, t: number) {
    const goal =
      foe.kind === "bat" ? this.batPose(foe, dt, t) : this.manPose(foe, dt, t);
    const poseRates: Partial<Record<FoeState, number>> = {
      strike: 30,
      windup: 9,
      stagger: 22,
      rise: 6,
      recover: 7,
    };
    const fast = poseRates[foe.state] ?? 12,
      blend = damp(fast, dt);
    for (const key of new Set([
      ...Object.keys(goal),
      ...Object.keys(foe.cur),
    ])) {
      const v = goal[key] ?? 0;
      foe.cur[key] = (foe.cur[key] ?? 0) + (v - (foe.cur[key] ?? 0)) * blend;
      const [jointName, axis] = key.split(".") as [string, Axis],
        joint = foe.J[jointName];
      if (!joint) {
        continue;
      }
      if (jointName === "body" && axis === "y") {
        joint.position.y = foe.cur[key];
      } else {
        joint.rotation[axis] = foe.cur[key];
      }
    }
    const eye = foe.eyeMat.uniforms.uColor.value,
      glow =
        foe.state === "windup" || foe.state === "swoop"
          ? 1.6 + Math.sin(t * 40) * 0.4
          : 1;
    eye.set(foe.eyeCol.r * glow, foe.eyeCol.g * glow, foe.eyeCol.b * glow);
  }
  manPose(foe: WalkerFoe, dt: number, t: number) {
    void this.list;
    const pose: PoseMap = {},
      brute = foe.kind === "brute",
      { K } = foe,
      { state } = foe;
    const stride = clamp(foe.speed / K.run, 0, 1.2);
    foe.phase += dt * foe.speed * (brute ? 2.0 : 3.0);
    manWalkPose(foe, pose, brute, stride);
    const chase = state === "chase" ? 1 : 0;
    manBodyPose(foe, pose, t, brute, stride, chase, state);
    if (!brute && chase) {
      pose["shL.x"] -= 0.75;
      pose["elL.x"] = -0.2;
    } // the free hand reaches for you
    pose["cape.x"] = 0.1 + 0.4 * stride + Math.sin(t * 2.3 + foe.seed) * 0.05; // the shroud streams back as it moves
    manStatePose(foe, pose, brute, state);
    return pose;
  }
  batPose(foe: BatFoe, dt: number, t: number) {
    const pose: PoseMap = {},
      { state } = foe,
      swoop = state === "swoop",
      climb = state === "climb",
      calm = state === "hover" || state === "return";
    const { uu: beat, down } = batWings(foe, dt, swoop, climb, calm);
    // the body rides each beat; it pitches into a dive, back for a climb, and banks into turns
    const lift = down ? ease(beat / 0.4) : 1 - ease((beat - 0.4) / 0.6);
    pose["body.y"] = swoop ? 0 : (lift - 0.5) * 0.09;
    const turn = yawRate(foe.yaw, foe.prevYaw ?? foe.yaw, dt);
    foe.prevYaw = foe.yaw;
    if (swoop) {
      pose["torso.x"] = 0.55;
    } else if (climb) {
      pose["torso.x"] = -0.55;
    } else {
      pose["torso.x"] = -0.12 + (lift - 0.5) * 0.12;
    }
    pose["torso.z"] = clamp(-turn * 0.16, -0.75, 0.75);
    this.batHeadPose(foe, pose, t, state, swoop, calm);
    const legX = 0.5 + (swoop ? 0.6 : 0.15 * Math.sin(foe.phase + 1));
    pose["legL.x"] = legX;
    pose["legR.x"] = legX;
    pose["tail.x"] = -0.2 + (lift - 0.5) * 0.3;
    if (state === "stagger") {
      pose["torso.z"] = 1.1;
      pose["head.x"] = 0.5;
    }
    return pose;
  }
  // the head keeps level and watches the knight; the jaw opens to screech and to bite
  batHeadPose(
    foe: BatFoe,
    pose: PoseMap,
    t: number,
    state: FoeState,
    swoop: boolean,
    calm: boolean
  ) {
    const playerPos = this.player.pos,
      look = wrapA(
        Math.atan2(playerPos.x - foe.pos.x, playerPos.z - foe.pos.z) - foe.yaw
      );
    pose["head.x"] = -pose["torso.x"] * 0.65 + (state === "alert" ? -0.3 : 0);
    pose["head.y"] = calm
      ? Math.sin(t * 0.9 + foe.seed) * 0.4
      : clamp(look, -0.9, 0.9);
    if (state === "alert") {
      pose["jaw.x"] = 0.7;
    } else if (swoop) {
      pose["jaw.x"] = 0.55;
    } else {
      pose["jaw.x"] = 0.08 + 0.08 * Math.max(0, Math.sin(t * 13 + foe.seed));
    }
  }
}

function slamProp(prop: Prop, center: THREE.Vector3) {
  if (
    !prop.mesh ||
    prop.kind === "door" ||
    prop.kind === "plank" ||
    prop.kind === "boat"
  ) {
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
