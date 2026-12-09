// Physics: Rapier rigid bodies over the level. The level's boxes, cylinders and height field become fixed
// colliders (static.ts); props are dynamic bodies with friction and restitution that float (water.ts), break
// into shards when hit hard (shatter.ts, on contact-force events) and thud on heavy knocks. Each prop carries
// a view — any three Object3D — that the step keeps on its body; what the views look like, and the props'
// shapes, are the props layer's (kit/props.ts) and the game's.

import type * as RapierNS from "@dimforge/rapier3d-compat";
import type * as THREE from "three";
import { GRAVITY, GROUP, groups, RAPIER } from "./rapier.ts";
import type { ShardSpec } from "./shatter.ts";
import { shatter } from "./shatter.ts";
import type { PhysicsWorld } from "./static.ts";
import { buildStatic } from "./static.ts";
import type { FloatSpec } from "./water.ts";
import { buoy } from "./water.ts";
import { sweep } from "@df/core/fx/sweep.ts";

export interface PropOpts {
  float?: FloatSpec | null;
  lin?: number;
  ang?: number;
  breakF?: number;
  thudF?: number;
  extra?: unknown;
  hp?: number;
  shard?: ShardSpec | null;
  /** the light the prop's view takes from the sun, eased toward lit or shaded as it moves */
  sunK?: { value: number } | null;
  mass?: number;
  friction?: number;
  restitution?: number;
  density?: number;
  member?: number;
  filter?: number;
  events?: number;
  rotY?: number;
  ccd?: boolean;
  tile?: string;
}

export interface Prop {
  kind: string;
  body: RapierNS.RigidBody;
  mesh: THREE.Object3D;
  cols: RapierNS.Collider[];
  sunK?: { value: number } | null;
  sunT?: number | null;
  float: FloatSpec | null;
  lin: number;
  ang: number;
  wet: boolean;
  lastThud: number;
  breakF: number;
  thudF: number;
  extra: unknown;
  hp: number;
  shard: ShardSpec | null;
  joint?: RapierNS.ImpulseJoint;
}

export interface Shard {
  body: RapierNS.RigidBody;
  mesh: THREE.Object3D | null;
  life: number;
  col?: RapierNS.Collider;
}

export interface PhysicsSfx {
  splinter: () => void;
  squelch: () => void;
  thud: (volume: number, kind?: string) => void;
  crash: () => void;
  plop: (volume: number) => void;
}

export class Physics {
  levelWorld: PhysicsWorld;
  byCollider: Map<number, Prop>;
  events: RapierNS.EventQueue;
  fixed: RapierNS.RigidBody;
  frame: number;
  /** drawn after each sync: ropes and chains that follow their bodies */
  lines: Array<() => void>;
  onBreak?: (pos: RapierNS.Vector, kind: string) => void;
  onSplash?: (pos: RapierNS.Vector) => void;
  props: Prop[];
  /** where the props' and shards' views are added */
  scene: THREE.Object3D;
  sfx: PhysicsSfx | null;
  /** the view of one shard, made as it scatters; absent, shards are bodies only */
  shardView: ((shard: ShardSpec) => THREE.Object3D) | null;
  shards: Shard[];
  t: number;
  world: RapierNS.World;

  constructor(
    levelWorld: PhysicsWorld,
    scene: THREE.Object3D,
    sfx: PhysicsSfx | null
  ) {
    this.levelWorld = levelWorld;
    this.scene = scene;
    this.sfx = sfx;
    this.world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    this.world.timestep = 1 / 60;
    this.events = new RAPIER.EventQueue(true);
    this.props = [];
    this.byCollider = new Map();
    this.shards = [];
    this.shardView = null;
    this.lines = [];
    this.t = 0;
    this.frame = 0;
    this.fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    buildStatic(levelWorld, (desc) => this.staticCol(desc));
  }

  // ---------- the fixed world ----------
  staticCol(desc: RapierNS.ColliderDesc) {
    desc.setFriction(0.85).setCollisionGroups(groups(GROUP.STATIC, 0xff_ff));
    return this.world.createCollider(desc, this.fixed);
  }

  // ---------- props ----------
  addProp(
    kind: string,
    body: RapierNS.RigidBody,
    colliders: RapierNS.Collider[],
    mesh: THREE.Object3D,
    opts: PropOpts = {}
  ) {
    const prop: Prop = {
      kind,
      body,
      mesh,
      cols: colliders,
      sunK: opts.sunK,
      float: opts.float ?? null,
      lin: opts.lin ?? 0.05,
      ang: opts.ang ?? 0.08,
      wet: false,
      lastThud: 0,
      breakF: opts.breakF ?? 0,
      thudF: opts.thudF ?? 1e9,
      extra: opts.extra ?? null,
      hp: opts.hp ?? Number.POSITIVE_INFINITY,
      shard: opts.shard ?? null,
    }; // hp: sword hits it takes before it breaks; shard: what it breaks into
    for (const collider of colliders) {
      this.byCollider.set(collider.handle, prop);
    }
    if (mesh) {
      this.scene.add(mesh);
      this.syncOne(prop);
    }
    this.props.push(prop);
    return prop;
  }
  body(x: number, y: number, z: number, opts: PropOpts = {}) {
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinearDamping(opts.lin ?? 0.05)
      .setAngularDamping(opts.ang ?? 0.08)
      .setCanSleep(true);
    if (opts.rotY) {
      const half = opts.rotY / 2;
      desc.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    }
    if (opts.ccd) {
      desc.setCcdEnabled(true);
    }
    return this.world.createRigidBody(desc);
  }
  col(
    desc: RapierNS.ColliderDesc,
    body: RapierNS.RigidBody | undefined,
    opts: PropOpts = {}
  ) {
    desc
      .setFriction(opts.friction ?? 0.7)
      .setRestitution(opts.restitution ?? 0.1)
      .setDensity(opts.density ?? 100)
      .setCollisionGroups(
        groups(opts.member ?? GROUP.PROP, opts.filter ?? 0xff_ff)
      );
    if (opts.events) {
      desc
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(opts.events);
    }
    return this.world.createCollider(desc, body);
  }
  remove(prop: Prop) {
    for (const collider of prop.cols) {
      this.byCollider.delete(collider.handle);
    }
    this.world.removeRigidBody(prop.body);
    if (prop.mesh) {
      this.scene.remove(prop.mesh);
    }
    this.props.splice(this.props.indexOf(prop), 1);
  }
  breakProp(prop: Prop, push: { x: number; z: number } | null = null) {
    if (!this.props.includes(prop)) {
      return;
    }
    shatter(this, prop, push);
  }
  breakPot(prop: Prop) {
    this.breakProp(prop);
  }

  // ---------- each step ----------
  step(dt: number, time: number) {
    this.t = time;
    this.frame += 1;
    // buoyancy: push up at each sample point under the waves, in proportion to how deep it is; water drag
    for (const prop of this.props) {
      if (prop.float) {
        this.floatProp(prop, dt, time);
      }
    }
    this.world.step(this.events);
    // knocks and breakages
    const breaks = new Set<Prop>();
    this.events.drainContactForceEvents((e) => {
      const force = e.totalForceMagnitude();
      for (const handle of [e.collider1(), e.collider2()]) {
        this.contactForce(this.byCollider.get(handle), force, time, breaks);
      }
    });
    for (const prop of breaks) {
      this.breakProp(prop);
    }
    // things that fell out of the world
    for (let i = this.props.length - 1; i >= 0; i -= 1) {
      const prop = this.props[i];
      if (prop.body.translation().y < -12) {
        this.remove(prop);
      }
    }
    // shards fade
    sweep(this.shards, (shard) => this.fadeShard(shard, dt));
    this.sync();
  }
  // one floating prop: buoyancy at each sample point, then water drag
  floatProp(prop: Prop, dt: number, time: number) {
    const floatSpec = prop.float;
    if (floatSpec === null) {
      throw new Error("floatProp: prop does not float");
    }
    const { body } = prop,
      pos = body.translation(),
      level = this.levelWorld.waterY,
      above = pos.y - level;
    if (above > 2.5 || (body.isSleeping() && above > 0.8)) {
      if (prop.wet) {
        body.setLinearDamping(prop.lin);
        body.setAngularDamping(prop.ang);
        prop.wet = false;
      }
      return;
    }
    const wet = buoy(body, floatSpec, dt, time, level) > 0;
    if (wet !== prop.wet) {
      body.setLinearDamping(wet ? 1.1 : prop.lin);
      body.setAngularDamping(wet ? 1.4 : prop.ang);
      if (wet && body.linvel().y < -2.5) {
        this.sfx?.plop(Math.min(1, -body.linvel().y / 8));
        this.onSplash?.(pos);
      }
      prop.wet = wet;
    }
  }
  // a contact force on one collider's prop: it breaks, or thuds
  contactForce(
    prop: Prop | undefined,
    force: number,
    time: number,
    breaks: Set<Prop>
  ) {
    if (!prop) {
      return;
    }
    if (prop.breakF) {
      if (force > prop.breakF) {
        breaks.add(prop);
      }
    } else if (force > prop.thudF && time - prop.lastThud > 0.25) {
      prop.lastThud = time;
      this.sfx?.thud(Math.min(1, force / (prop.thudF * 5)), prop.kind);
    }
  }
  /** one shard's frame; false once it has faded and left the world */
  fadeShard(shard: Shard, dt: number) {
    shard.life -= dt;
    if (shard.mesh) {
      const pos = shard.body.translation(),
        rotation = shard.body.rotation();
      shard.mesh.position.set(pos.x, pos.y, pos.z);
      shard.mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
      shard.mesh.scale.setScalar(Math.min(1, shard.life));
    }
    if (shard.life <= 0) {
      this.world.removeRigidBody(shard.body);
      if (shard.mesh) {
        this.scene.remove(shard.mesh);
      }
      return false;
    }
    return true;
  }
  syncOne(prop: Prop) {
    void this;
    const pos = prop.body.translation(),
      rotation = prop.body.rotation();
    prop.mesh.position.set(pos.x, pos.y, pos.z);
    prop.mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
  }
  sync() {
    const check = this.frame % 8 === 0;
    for (const prop of this.props) {
      if (!prop.mesh) {
        continue;
      }
      const asleep = prop.body.isSleeping();
      if (!asleep) {
        this.syncOne(prop);
      }
      if (prop.sunK && ((check && !asleep) || prop.sunT === null)) {
        const pos = prop.body.translation();
        prop.sunT = this.levelWorld.sunlit([pos.x, pos.y + 0.35, pos.z])
          ? 1
          : 0.15;
      }
      if (prop.sunK) {
        prop.sunK.value += ((prop.sunT ?? 1) - prop.sunK.value) * 0.2;
      }
    }
    for (const draw of this.lines) {
      draw();
    }
  }
}
