// Physics: Rapier (a Rust rigid-body engine compiled to WebAssembly) running under the PS1 picture.
// The level's boxes, cylinders and height field become fixed colliders; crates, barrels, pots, balls, loaves,
// the boat, the rope bridge and the hanging signs are real rigid bodies with joints, friction and restitution.
// Things float (buoyancy sampled at points against the same waves the water shader draws), pots shatter into
// shards when hit hard (contact-force events), and heavy knocks make a thud.

import * as RapierNS from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { Builder } from "@df/render/mesh/builder.ts";
import type { MatOpts } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import type { World } from "./world.ts";

export const RAPIER = RapierNS;
export const GROUP = {
  STATIC: 1,
  PROP: 2,
  PLANK: 4,
  CHAR: 8,
  SHARD: 16,
  ENEMY: 32,
};
export const groups = (member: number, filter: number) =>
  (member % 65_536) * 65_536 + (filter % 65_536);
/** OR of distinct power-of-two group flags (same as bitwise OR when the
 * bits don't overlap) — plain addition, the lint's bitwise ban. */
export function flags(...bits: number[]): number {
  let sum = 0;
  for (const bit of bits) {
    sum += bit;
  }
  return sum;
}
export async function initPhysics() {
  await RAPIER.init();
}
export const GRAVITY = 20;

// the same waves the water's vertex shader makes; level is the water's rest
// height, which the game decides (the mere's WATER_Y)
export function waveY(x: number, z: number, t: number, level = 0) {
  return (
    level +
    (Math.sin(t * 1.3 + x * 0.55 + z * 0.35) +
      Math.sin(t * 0.9 - x * 0.23 + z * 0.71) * 0.6) *
      0.06
  );
}

const _scratchQuat = new THREE.Quaternion(),
  _scratchVec = new THREE.Vector3();
const rot = (quat: RapierNS.Rotation, point: number[]) =>
  _scratchVec
    .set(point[0], point[1], point[2])
    .applyQuaternion(_scratchQuat.set(quat.x, quat.y, quat.z, quat.w));

/** a turned box the level registers for colliders only: centre, half extents, yaw */
export interface OrientedBox {
  c: [number, number, number];
  h: [number, number, number];
  yaw: number;
}

/** what the physics reads off the level's World */
export type PhysicsWorld = Pick<
  World,
  | "n"
  | "originX"
  | "originZ"
  | "cell"
  | "hAt"
  | "sunlit"
  | "boxes"
  | "cylinders"
> & { orientedBoxes: OrientedBox[] };

/** buoyancy sample points (body-local), lift strength and the depth for full lift */
interface FloatSpec {
  pts: number[][];
  k: number;
  h: number;
}

/** what a broken prop scatters into: tile, count, half extents of one shard */
interface ShardSpec {
  tile: string;
  n: number;
  size: number[];
  burst?: boolean;
}

/** a door the level hands over: centre, width/height, the direction along it, its sill and fade group */
export interface DoorSpec {
  center: number[];
  w: number;
  h: number;
  u: number[];
  y0: number;
  fade?: number;
}

/** one mooring rope: the dock post (world), the boat's cleat (body-local), the rope length */
export type MooringLine = [
  post: THREE.Vector3Tuple,
  local: THREE.Vector3Tuple,
  ropeLen: number,
];

interface PropOpts {
  float?: FloatSpec | null;
  lin?: number;
  ang?: number;
  breakF?: number;
  thudF?: number;
  extra?: unknown;
  hp?: number;
  shard?: ShardSpec | null;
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

interface Prop {
  kind: string;
  body: RapierNS.RigidBody;
  mesh: THREE.Mesh;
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

interface Shard {
  body: RapierNS.RigidBody;
  mesh: THREE.Mesh;
  life: number;
  col?: RapierNS.Collider;
}

interface PhysicsSfx {
  splinter: () => void;
  squelch: () => void;
  thud: (volume: number, kind?: string) => void;
  crash: () => void;
  plop: (volume: number) => void;
}

export class Physics {
  levelWorld: PhysicsWorld;
  atlas: THREE.Texture;
  byCollider: Map<number, Prop>;
  events: RapierNS.EventQueue;
  fixed: RapierNS.RigidBody;
  frame: number;
  lines: Array<() => void>;
  onBreak?: (pos: RapierNS.Vector, kind: string) => void;
  onSplash?: (pos: RapierNS.Vector) => void;
  props: Prop[];
  scene: THREE.Scene;
  sfx: PhysicsSfx | null;
  shardGeos: Record<string, THREE.BufferGeometry>;
  shardMat: THREE.Material | null;
  shards: Shard[];
  t: number;
  world: RapierNS.World;

  constructor(
    levelWorld: PhysicsWorld,
    scene: THREE.Scene,
    atlas: THREE.Texture,
    sfx: PhysicsSfx | null
  ) {
    this.levelWorld = levelWorld;
    this.scene = scene;
    this.atlas = atlas;
    this.sfx = sfx;
    this.world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    this.world.timestep = 1 / 60;
    this.events = new RAPIER.EventQueue(true);
    this.props = [];
    this.byCollider = new Map();
    this.shards = [];
    this.lines = [];
    this.t = 0;
    this.frame = 0;
    this.shardGeos = {};
    this.shardMat = null;
    this.fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.buildStatic();
  }

  // ---------- the fixed world ----------
  staticCol(desc: RapierNS.ColliderDesc) {
    desc.setFriction(0.85).setCollisionGroups(groups(GROUP.STATIC, 0xff_ff));
    return this.world.createCollider(desc, this.fixed);
  }
  buildStatic() {
    const { levelWorld: level } = this;
    const gridSize = level.n,
      verts = new Float32Array((gridSize + 1) * (gridSize + 1) * 3),
      idx: number[] = [];
    for (let j = 0; j <= gridSize; j += 1) {
      for (let i = 0; i <= gridSize; i += 1) {
        const k = (j * (gridSize + 1) + i) * 3;
        verts[k] = level.originX + i * level.cell;
        verts[k + 1] = level.hAt(i, j);
        verts[k + 2] = level.originZ + j * level.cell;
      }
    }
    const vertIndex = (i: number, j: number) => j * (gridSize + 1) + i;
    for (let j = 0; j < gridSize; j += 1) {
      for (let i = 0; i < gridSize; i += 1) {
        if (
          Math.max(
            level.hAt(i, j),
            level.hAt(i + 1, j),
            level.hAt(i, j + 1),
            level.hAt(i + 1, j + 1)
          ) < -4.3
        ) {
          continue;
        }
        const a = vertIndex(i, j + 1),
          b = vertIndex(i + 1, j + 1),
          c = vertIndex(i + 1, j),
          d = vertIndex(i, j);
        idx.push(a, b, c, a, c, d);
      }
    }
    const triFlags = RAPIER.TriMeshFlags
      ? RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES
      : undefined;
    this.staticCol(
      RAPIER.ColliderDesc.trimesh(verts, new Uint32Array(idx), triFlags)
    );
    for (const box of level.boxes) {
      this.staticCol(
        RAPIER.ColliderDesc.cuboid(
          (box.x1 - box.x0) / 2,
          (box.y1 - box.y0) / 2,
          (box.z1 - box.z0) / 2
        ).setTranslation(
          (box.x0 + box.x1) / 2,
          (box.y0 + box.y1) / 2,
          (box.z0 + box.z1) / 2
        )
      );
    }
    for (const cyl of level.cylinders) {
      if (cyl.ri > 0) {
        // a ring (the fountain basin): segments round the rim, and its floor
        const segments = 14,
          midRadius = (cyl.r + cyl.ri) / 2,
          halfWidth = (cyl.r - cyl.ri) / 2,
          halfLength = midRadius * Math.tan(Math.PI / segments) + 0.02;
        for (let k = 0; k < segments; k += 1) {
          const angle = (k / segments) * Math.PI * 2,
            quat = new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(0, 1, 0),
              -angle
            );
          this.staticCol(
            RAPIER.ColliderDesc.cuboid(
              halfWidth,
              (cyl.y1 - cyl.y0) / 2,
              halfLength
            )
              .setTranslation(
                cyl.x + Math.cos(angle) * midRadius,
                (cyl.y0 + cyl.y1) / 2,
                cyl.z + Math.sin(angle) * midRadius
              )
              .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
          );
        }
        this.staticCol(
          RAPIER.ColliderDesc.cylinder(
            (cyl.innerTop - cyl.y0) / 2,
            cyl.ri
          ).setTranslation(cyl.x, (cyl.y0 + cyl.innerTop) / 2, cyl.z)
        );
      } else {
        this.staticCol(
          RAPIER.ColliderDesc.cylinder(
            (cyl.y1 - cyl.y0) / 2,
            cyl.r
          ).setTranslation(cyl.x, (cyl.y0 + cyl.y1) / 2, cyl.z)
        );
      }
    }
    for (const obb of level.orientedBoxes) {
      const quat = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        obb.yaw
      );
      this.staticCol(
        RAPIER.ColliderDesc.cuboid(obb.h[0], obb.h[1], obb.h[2])
          .setTranslation(obb.c[0], obb.c[1], obb.c[2])
          .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
      );
    }
    this.staticCol(
      RAPIER.ColliderDesc.cuboid(400, 0.5, 400).setTranslation(0, -4.9, 0)
    ); // the sea bed far out
  }

  // ---------- props ----------
  material(sunK: { value: number }, opts: MatOpts = {}) {
    return mat({ map: this.atlas, tiled: true, amb: 0.3, sunK, ...opts });
  }
  addProp(
    kind: string,
    body: RapierNS.RigidBody,
    colliders: RapierNS.Collider[],
    mesh: THREE.Mesh,
    opts: PropOpts = {}
  ) {
    const matU = mesh?.material as THREE.ShaderMaterial | undefined;
    const prop: Prop = {
      kind,
      body,
      mesh,
      cols: colliders,
      sunK: matU?.uniforms?.uSunK,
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
      const quat = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        opts.rotY
      );
      desc.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w });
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
  boxPoints(halfX: number, halfY: number, halfZ: number) {
    void this;
    const points: number[][] = [];
    for (const x of [-halfX, halfX]) {
      for (const y of [-halfY, halfY]) {
        for (const z of [-halfZ, halfZ]) {
          points.push([x * 0.9, y * 0.9, z * 0.9]);
        }
      }
    }
    return points;
  }
  ringPoints(r: number, halfHeight: number, segments = 6) {
    void this;
    const points: number[][] = [];
    for (const y of [-halfHeight, halfHeight]) {
      for (let k = 0; k < segments; k += 1) {
        const a = (k / segments) * Math.PI * 2;
        points.push([Math.cos(a) * r * 0.85, y * 0.9, Math.sin(a) * r * 0.85]);
      }
    }
    return points;
  }

  crate(x: number, y: number, z: number, size = 1, opts: PropOpts = {}) {
    const half = size / 2,
      body = this.body(x, y + half, z, opts),
      mass = opts.mass ?? 40 * size * size * size;
    const collider = this.col(
      RAPIER.ColliderDesc.cuboid(half, half, half),
      body,
      {
        density: mass / (size * size * size),
        friction: opts.friction ?? 0.75,
        events: mass * 70,
      }
    );
    const builder = new Builder();
    builder.box(-half, -half, -half, half, half, half, {
      tile: "crate",
      uv: "cell",
      cell: 9,
    });
    const mesh = new THREE.Mesh(
      builder.geometry(),
      this.material({ value: 1 })
    );
    let hp = Number.POSITIVE_INFINITY;
    if (mass < 100) {
      hp = size < 0.75 ? 1 : 2;
    }
    return this.addProp("crate", body, [collider], mesh, {
      float: { pts: this.boxPoints(half, half, half), k: 1.8, h: size },
      thudF: mass * 70,
      hp,
      shard: { tile: "crate", n: 8, size: [0.22 * size, 0.05, 0.02] },
    });
  }
  barrel(x: number, y: number, z: number, opts: PropOpts = {}) {
    const body = this.body(x, y + 0.5, z, opts),
      mass = opts.mass ?? 26;
    const collider = this.col(
      RAPIER.ColliderDesc.roundCylinder(0.46, 0.34, 0.04),
      body,
      {
        density: mass / (Math.PI * 0.38 * 0.38),
        friction: 0.6,
        events: mass * 70,
      }
    );
    const builder = new Builder();
    builder.prism(0, 0, -0.5, 0.5, 0.38, 0.38, 10, {
      tile: "barrel",
      capTile: "planks",
      uRep: 1,
      vRep: 1,
      bottom: true,
    });
    const mesh = new THREE.Mesh(
      builder.geometry(),
      this.material({ value: 1 })
    );
    return this.addProp("barrel", body, [collider], mesh, {
      float: { pts: this.ringPoints(0.38, 0.5), k: 2.0, h: 1 },
      thudF: mass * 70,
      hp: 3,
      shard: { tile: "barrel", n: 10, size: [0.05, 0.3, 0.02] },
    });
  }
  // a log, from a felled tree: a bark cylinder lying along `axis` (end grain at the cut ends); rolls, floats
  log(
    x: number,
    y: number,
    z: number,
    len: number,
    radius: number,
    axis: THREE.Vector3,
    vel: RapierNS.Vector | null = null
  ) {
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      axis.clone().normalize()
    );
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
      .setLinearDamping(0.12)
      .setAngularDamping(0.35)
      .setCanSleep(true);
    const body = this.world.createRigidBody(desc),
      mass = (70 * len * radius) / 0.2;
    if (vel) {
      body.setLinvel(vel, true);
    }
    const collider = this.col(
      RAPIER.ColliderDesc.cylinder(len / 2, radius),
      body,
      {
        density: mass / (Math.PI * radius * radius * len),
        friction: 0.8,
        events: mass * 60,
      }
    );
    const builder = new Builder();
    builder.prism(0, 0, -len / 2, len / 2, radius, radius * 0.96, 7, {
      tile: "bark",
      capTile: "wood",
      bottom: true,
      uRep: 2,
      vRep: len / 1.5,
    });
    const mesh = new THREE.Mesh(
      builder.geometry(),
      this.material({ value: 1 })
    );
    return this.addProp("log", body, [collider], mesh, {
      float: {
        pts: [
          [0, -len * 0.4, 0],
          [0, 0, 0],
          [0, len * 0.4, 0],
        ],
        k: 1.6,
        h: radius * 2,
      },
      thudF: mass * 60,
    });
  }
  pot(x: number, y: number, z: number) {
    const body = this.body(x, y + 0.3, z),
      mass = 5;
    const collider = this.col(RAPIER.ColliderDesc.cylinder(0.3, 0.21), body, {
      density: mass / (Math.PI * 0.21 * 0.21 * 0.6),
      friction: 0.6,
      events: 300,
    });
    const builder = new Builder(),
      prof = [
        [-0.3, 0.12],
        [-0.24, 0.2],
        [-0.05, 0.25],
        [0.12, 0.2],
        [0.22, 0.11],
        [0.27, 0.12],
        [0.3, 0.14],
      ];
    for (let i = 0; i < prof.length - 1; i += 1) {
      builder.prism(
        0,
        0,
        prof[i][0],
        prof[i + 1][0],
        prof[i][1],
        prof[i + 1][1],
        8,
        {
          tile: "clay",
          top: false,
          uRep: 1,
          vRep: (prof[i + 1][0] - prof[i][0]) * 1.6,
          nv: 1,
        }
      );
    }
    builder.prism(0, 0, -0.3, -0.3, 0.12, 0.12, 8, {
      tile: "clay",
      bottom: true,
      top: false,
    });
    const mesh = new THREE.Mesh(
      builder.geometry(),
      this.material({ value: 1 })
    );
    return this.addProp("pot", body, [collider], mesh, {
      float: null,
      breakF: 1100,
      thudF: 1e9,
      hp: 1,
      shard: { tile: "clay", n: 10, size: [0.065, 0.055, 0.012] },
    });
  }
  // a pumpkin: a ribbed gourd with a stem; one good hit splits it
  pumpkin(x: number, y: number, z: number, size = 1) {
    const radius = 0.3 * size,
      body = this.body(x, y + radius * 0.8, z, { rotY: Math.random() * 6 }),
      mass = 4 * size * size * size;
    const collider = this.col(RAPIER.ColliderDesc.ball(radius * 0.95), body, {
      density: mass / (4.19 * radius * radius * radius),
      friction: 0.9,
      restitution: 0.15,
      events: 300,
    });
    const builder = new Builder(),
      prof = [
        [-0.8, 0.35],
        [-0.6, 0.85],
        [-0.25, 1.05],
        [0.15, 1.02],
        [0.45, 0.82],
        [0.62, 0.42],
        [0.66, 0.15],
      ];
    for (let i = 0; i < prof.length - 1; i += 1) {
      builder.prism(
        0,
        0,
        prof[i][0] * radius,
        prof[i + 1][0] * radius,
        prof[i][1] * radius,
        prof[i + 1][1] * radius,
        8,
        { tile: "pumpkin", top: false, uRep: 1, vRep: 0.3, nv: 1 }
      );
    }
    builder.prism(
      0,
      0,
      -0.8 * radius,
      -0.8 * radius,
      0.35 * radius,
      0.35 * radius,
      8,
      {
        tile: "pumpkin",
        bottom: true,
        top: false,
      }
    );
    builder.prism(
      0.02,
      0,
      0.62 * radius,
      0.62 * radius + 0.14 * size,
      0.05 * size,
      0.03 * size,
      5,
      {
        tile: "bark",
      }
    );
    const mesh = new THREE.Mesh(
      builder.geometry(),
      this.material({ value: 1 })
    );
    return this.addProp("pumpkin", body, [collider], mesh, {
      float: {
        pts: [
          [0, -radius * 0.7, 0],
          [radius * 0.7, 0, 0],
          [-radius * 0.7, 0, 0],
        ],
        k: 3,
        h: radius,
      },
      breakF: 1500,
      thudF: 1e9,
      hp: 1,
      shard: {
        tile: "pumpkin",
        n: 9,
        size: [0.09 * size, 0.08 * size, 0.04 * size],
      },
    });
  }
  // a tall glazed urn
  urn(x: number, y: number, z: number) {
    const body = this.body(x, y + 0.42, z, { rotY: Math.random() * 6 }),
      mass = 6;
    const collider = this.col(RAPIER.ColliderDesc.cylinder(0.42, 0.22), body, {
      density: mass / (Math.PI * 0.22 * 0.22 * 0.84),
      friction: 0.6,
      events: 300,
    });
    const builder = new Builder(),
      prof = [
        [-0.42, 0.13],
        [-0.36, 0.17],
        [-0.1, 0.25],
        [0.12, 0.22],
        [0.26, 0.12],
        [0.34, 0.09],
        [0.4, 0.15],
        [0.42, 0.15],
      ];
    for (let i = 0; i < prof.length - 1; i += 1) {
      builder.prism(
        0,
        0,
        prof[i][0],
        prof[i + 1][0],
        prof[i][1],
        prof[i + 1][1],
        8,
        {
          tile: "urn",
          top: false,
          uRep: 1,
          vRep: (prof[i + 1][0] - prof[i][0]) * 1.2,
          nv: 1,
        }
      );
    }
    builder.prism(0, 0, -0.42, -0.42, 0.13, 0.13, 8, {
      tile: "urn",
      bottom: true,
      top: false,
    });
    builder.prism(0, 0, 0.38, 0.38, 0.11, 0.11, 8, { tile: "iron", top: true });
    const mesh = new THREE.Mesh(
      builder.geometry(),
      this.material({ value: 1 })
    );
    return this.addProp("urn", body, [collider], mesh, {
      float: null,
      breakF: 1100,
      thudF: 1e9,
      hp: 1,
      shard: { tile: "urn", n: 12, size: [0.08, 0.07, 0.012] },
    });
  }
  ball(
    x: number,
    y: number,
    z: number,
    radius: number | undefined,
    opts: PropOpts = {}
  ) {
    if (radius === undefined) {
      throw new Error("ball: no radius");
    }
    const body = this.body(x, y + radius, z, {
        lin: 0.25,
        ang: 0.6,
        ccd: true,
      }),
      mass = opts.mass ?? 0.6;
    const collider = this.col(RAPIER.ColliderDesc.ball(radius), body, {
      density: mass / ((4 / 3) * Math.PI * radius ** 3),
      restitution: opts.restitution ?? 0.72,
      friction: 0.5,
    });
    const geometry = new THREE.IcosahedronGeometry(radius, 1).toNonIndexed();
    const pos = geometry.attributes.position,
      uv: number[] = [];
    for (let i = 0; i < pos.count; i += 3) {
      // stripes round the ball: each face picks a band by its longitude
      let sumX = 0,
        sumZ = 0,
        sumY = 0;
      for (let k = 0; k < 3; k += 1) {
        sumX += pos.getX(i + k);
        sumY += pos.getY(i + k);
        sumZ += pos.getZ(i + k);
      }
      const lon = (Math.atan2(sumZ, sumX) / (Math.PI * 2) + 1) % 1,
        band = Math.abs(sumY / 3) > radius * 0.8 ? 0.95 : lon;
      for (let k = 0; k < 3; k += 1) {
        uv.push(band, 0.5);
      }
    }
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    const tileBuilder = new Builder();
    tileBuilder.tri(
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, 0],
      [1, 0],
      [0, 1],
      opts.tile ?? "ball"
    );
    geometry.setAttribute(
      "tile",
      new THREE.Float32BufferAttribute(
        new Array(pos.count).fill(tileBuilder.tiles.slice(0, 4)).flat(),
        4
      )
    );
    const mesh = new THREE.Mesh(geometry, this.material({ value: 1 }));
    return this.addProp("ball", body, [collider], mesh, {
      float: {
        pts: [
          [0, -radius * 0.7, 0],
          [radius * 0.7, 0, 0],
          [-radius * 0.7, 0, 0],
          [0, 0, radius * 0.7],
          [0, 0, -radius * 0.7],
        ],
        k: 4,
        h: radius,
      },
      lin: 0.25,
      ang: 0.6,
    });
  }
  loaf(x: number, y: number, z: number) {
    const body = this.body(x, y + 0.08, z, { rotY: Math.random() }),
      mass = 0.4;
    const collider = this.col(
      RAPIER.ColliderDesc.roundCuboid(0.15, 0.05, 0.1, 0.03),
      body,
      { density: mass / 0.03, friction: 0.8 }
    );
    const builder = new Builder();
    builder.box(-0.18, -0.08, -0.13, 0.18, 0.08, 0.13, {
      tile: "dirt",
      uv: "cell",
      cell: 5,
      hint: { k: 1.35 },
    });
    const mesh = new THREE.Mesh(
      builder.geometry(),
      mat({
        map: this.atlas,
        tiled: true,
        amb: 0.4,
        color: "#ffd8a0",
        sunK: { value: 1 },
      })
    );
    return this.addProp("loaf", body, [collider], mesh, {
      float: { pts: this.boxPoints(0.15, 0.06, 0.1), k: 3, h: 0.16 },
    });
  }
  // furniture to knock about indoors
  stool(x: number, y: number, z: number) {
    const body = this.body(x, y + 0.24, z, { rotY: Math.random() * 6 }),
      mass = 4;
    const collider = this.col(RAPIER.ColliderDesc.cylinder(0.24, 0.19), body, {
      density: mass / (Math.PI * 0.19 * 0.19 * 0.48),
      friction: 0.7,
      events: mass * 60,
    });
    const builder = new Builder();
    builder.prism(0, 0, 0.17, 0.24, 0.2, 0.2, 8, {
      tile: "wood",
      uRep: 1,
      vRep: 0.1,
    });
    for (let k = 0; k < 3; k += 1) {
      const a = (k / 3) * 6.283,
        legX = Math.cos(a) * 0.13,
        legZ = Math.sin(a) * 0.13;
      builder.box(
        legX - 0.025,
        -0.24,
        legZ - 0.025,
        legX + 0.025,
        0.17,
        legZ + 0.025,
        {
          tile: "wood",
          skip: ["top"],
        }
      );
    }
    return this.addProp(
      "stool",
      body,
      [collider],
      new THREE.Mesh(builder.geometry(), this.material({ value: 1 })),
      {
        float: { pts: this.ringPoints(0.19, 0.24), k: 2.5, h: 0.48 },
        thudF: mass * 60,
        hp: 2,
        shard: { tile: "wood", n: 6, size: [0.03, 0.18, 0.03] },
      }
    );
  }
  chair(x: number, y: number, z: number, yaw = 0) {
    const body = this.body(x, y + 0.45, z, { rotY: yaw }),
      mass = 6;
    const colliders = [
      this.col(
        RAPIER.ColliderDesc.cuboid(0.21, 0.24, 0.21).setTranslation(0, -0.2, 0),
        body,
        { density: (mass * 0.6) / 0.085, friction: 0.7, events: mass * 60 }
      ),
      this.col(
        RAPIER.ColliderDesc.cuboid(0.21, 0.26, 0.03).setTranslation(
          0,
          0.3,
          -0.19
        ),
        body,
        { density: (mass * 0.4) / 0.013, friction: 0.7 }
      ),
    ];
    const builder = new Builder();
    builder.box(-0.21, 0.0, -0.21, 0.21, 0.05, 0.21, {
      tile: "planks",
      uv: "cell",
      cell: 5,
    });
    for (const [legX, legZ] of [
      [-0.17, -0.17],
      [0.17, -0.17],
      [-0.17, 0.17],
      [0.17, 0.17],
    ]) {
      builder.box(
        legX - 0.025,
        -0.45,
        legZ - 0.025,
        legX + 0.025,
        0.0,
        legZ + 0.025,
        {
          tile: "wood",
          skip: ["top"],
        }
      );
    }
    for (const postX of [-0.18, 0.18]) {
      builder.box(postX - 0.025, 0.05, -0.21, postX + 0.025, 0.56, -0.16, {
        tile: "wood",
      });
    }
    for (const slatY of [0.28, 0.46]) {
      builder.box(-0.18, slatY, -0.2, 0.18, slatY + 0.07, -0.17, {
        tile: "wood",
      });
    }
    return this.addProp(
      "chair",
      body,
      colliders,
      new THREE.Mesh(builder.geometry(), this.material({ value: 1 })),
      {
        float: { pts: this.boxPoints(0.21, 0.24, 0.21), k: 2.5, h: 0.5 },
        thudF: mass * 60,
      }
    );
  }
  cup(x: number, y: number, z: number) {
    const body = this.body(x, y + 0.06, z, { rotY: Math.random() * 6 }),
      mass = 0.3;
    const collider = this.col(RAPIER.ColliderDesc.cylinder(0.06, 0.05), body, {
      density: mass / 0.0009,
      friction: 0.6,
      restitution: 0.2,
    });
    const builder = new Builder();
    builder.prism(0, 0, -0.06, 0.06, 0.042, 0.052, 6, {
      tile: "clay",
      uRep: 1,
      vRep: 0.3,
      bottom: true,
    });
    return this.addProp(
      "cup",
      body,
      [collider],
      new THREE.Mesh(builder.geometry(), this.material({ value: 1 })),
      {
        float: {
          pts: [
            [0, -0.05, 0],
            [0.04, 0, 0],
            [-0.04, 0, 0],
          ],
          k: 3,
          h: 0.1,
        },
      }
    );
  }
  sack(x: number, y: number, z: number) {
    const body = this.body(x, y + 0.22, z, {
        rotY: Math.random() * 6,
        ang: 0.6,
      }),
      mass = 18;
    const collider = this.col(
      RAPIER.ColliderDesc.roundCuboid(0.22, 0.14, 0.16, 0.07),
      body,
      {
        density: mass / 0.1,
        friction: 1.0,
        restitution: 0.02,
        events: mass * 70,
      }
    );
    const builder = new Builder();
    builder.box(-0.28, -0.2, -0.22, 0.28, 0.16, 0.22, {
      tiles: { s: "sack", n: "sack", side: "sack", top: "sack" },
      uv: "cell",
      cell: 9,
    });
    builder.box(-0.2, 0.16, -0.14, 0.2, 0.22, 0.14, {
      tile: "sack",
      uv: "cell",
      cell: 9,
    });
    return this.addProp(
      "sack",
      body,
      [collider],
      new THREE.Mesh(builder.geometry(), this.material({ value: 1 })),
      {
        float: { pts: this.boxPoints(0.28, 0.2, 0.22), k: 0.6, h: 0.4 },
        thudF: mass * 70,
        hp: 1,
        shard: { tile: "sack", n: 4, size: [0.12, 0.08, 0.02], burst: true },
      }
    );
  }
  // a door on a hinge: a revolute joint with limits and a motor that springs it shut
  door(spec: DoorSpec) {
    const width = spec.w - 0.08,
      height = spec.h - 0.04,
      thick = 0.07,
      yaw = Math.atan2(-spec.u[2], spec.u[0]);
    const quat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      yaw
    );
    const centerY = spec.y0 + 0.02 + height / 2;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(spec.center[0], centerY, spec.center[2])
        .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
        .setAngularDamping(1.5)
        .setCanSleep(true)
    );
    const collider = this.col(
      RAPIER.ColliderDesc.cuboid(width / 2, height / 2, thick / 2),
      body,
      {
        density: 14 / (width * height * thick),
        friction: 0.5,
        member: GROUP.PROP,
        filter: flags(GROUP.CHAR, GROUP.PROP, GROUP.SHARD),
      }
    );
    const hingeX = spec.center[0] - spec.u[0] * (spec.w / 2 - 0.02),
      hingeZ = spec.center[2] - spec.u[2] * (spec.w / 2 - 0.02);
    const joint = this.world.createImpulseJoint(
      RAPIER.JointData.revolute(
        { x: hingeX, y: centerY, z: hingeZ },
        { x: -(spec.w / 2 - 0.02), y: 0, z: 0 },
        { x: 0, y: 1, z: 0 }
      ),
      this.fixed,
      body,
      true
    );
    const hinge = joint as RapierNS.RevoluteImpulseJoint;
    hinge.setLimits(-1.62, 1.62);
    hinge.configureMotorPosition(0, 30, 9);
    const builder = new Builder();
    builder.fadeId = spec.fade ?? 0; // it fades with its wall when the camera is past it
    builder.box(
      -width / 2,
      -height / 2,
      -thick / 2,
      width / 2,
      height / 2,
      thick / 2,
      {
        tiles: { s: "doorLeaf", n: "doorLeaf", side: "wood", bottom: "wood" },
        uv: "cell",
        cell: 9,
        skip: ["top"],
      }
    ); // the leaf is arched: its top corners are see-through
    const prop = this.addProp(
      "door",
      body,
      [collider],
      new THREE.Mesh(
        builder.geometry(),
        this.material({ value: 1 }, { fade: true })
      )
    );
    prop.joint = joint;
    return prop;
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

  // a breakable prop shatters into shards of its own material that scatter (away from a blow, if there was one),
  // settle and fade: pots and urns into sherds, pumpkins into chunks, crates into boards, barrels into staves
  breakProp(prop: Prop, push: { x: number; z: number } | null = null) {
    if (!this.props.includes(prop)) {
      return;
    }
    const pos = prop.body.translation(),
      linvel = prop.body.linvel(),
      shard = prop.shard ?? {
        tile: "clay",
        n: 10,
        size: [0.065, 0.055, 0.012],
      };
    this.remove(prop);
    this.shardGeos ??= {};
    const key = shard.tile + shard.size.join(",");
    if (!this.shardGeos[key]) {
      const [halfX, halfY, halfZ] = shard.size,
        builder = new Builder();
      builder.box(-halfX, -halfY, -halfZ, halfX, halfY, halfZ, {
        tile: shard.tile,
        uv: "cell",
        cell: 5,
      });
      this.shardGeos[key] = builder.geometry();
    }
    this.shardMat ??= this.material({ value: 1 });
    const pushX = push ? push.x : 0,
      pushZ = push ? push.z : 0;
    for (let k = 0; k < shard.n; k += 1) {
      const angle = (k / shard.n) * Math.PI * 2 + Math.random() * 0.4,
        offsetY = (k % 3) * 0.17 - 0.15;
      const body = this.body(
        pos.x + Math.cos(angle) * 0.17,
        pos.y + offsetY,
        pos.z + Math.sin(angle) * 0.17,
        { lin: 0.2, ang: 0.4, rotY: -angle + Math.PI / 2 }
      );
      const [halfX, halfY, halfZ] = shard.size;
      const collider = this.col(
        RAPIER.ColliderDesc.cuboid(halfX, halfY, halfZ),
        body,
        {
          density: 400,
          friction: 0.8,
          restitution: 0.2,
          member: GROUP.SHARD,
          filter: flags(GROUP.STATIC, GROUP.PROP, GROUP.PLANK),
        }
      );
      const speed = 2.2 + Math.random() * 1.8;
      body.setLinvel(
        {
          x: linvel.x * 0.6 + Math.cos(angle) * speed + pushX * 3.5,
          y: 2.2 + Math.random() * 2.5,
          z: linvel.z * 0.6 + Math.sin(angle) * speed + pushZ * 3.5,
        },
        true
      );
      body.setAngvel(
        {
          x: (Math.random() - 0.5) * 20,
          y: (Math.random() - 0.5) * 20,
          z: (Math.random() - 0.5) * 20,
        },
        true
      );
      const mesh = new THREE.Mesh(this.shardGeos[key], this.shardMat);
      this.scene.add(mesh);
      this.shards.push({
        body,
        mesh,
        life: 4 + Math.random() * 1.5,
        col: collider,
      });
    }
    if (
      prop.kind === "crate" ||
      prop.kind === "barrel" ||
      prop.kind === "stool"
    ) {
      this.sfx?.splinter();
    } else if (prop.kind === "pumpkin") {
      this.sfx?.squelch();
    } else if (prop.kind === "sack") {
      this.sfx?.thud(0.5);
    } else {
      this.sfx?.crash();
    }
    this.onBreak?.(pos, prop.kind);
  }
  breakPot(prop: Prop) {
    this.breakProp(prop);
  }

  // ---------- joints: a rope bridge, hanging signs, a moored boat ----------
  bridge(
    from: THREE.Vector3Tuple,
    to: THREE.Vector3Tuple,
    { n: count = 7, width = 1.15, slack = 1.04 } = {}
  ) {
    const start = new THREE.Vector3(...from),
      end = new THREE.Vector3(...to),
      span = start.distanceTo(end),
      dir = end.clone().sub(start).normalize();
    const seg = (span * slack) / count,
      edgeZ = (width / 2) * 0.92,
      sag = Math.sqrt((3 * span * (span * slack - span)) / 8);
    const yaw = Math.atan2(-dir.z, dir.x),
      quat = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        yaw
      );
    const plankBuilder = new Builder();
    plankBuilder.box(
      -seg * 0.46,
      -0.035,
      -width / 2,
      seg * 0.46,
      0.035,
      width / 2,
      {
        tiles: { top: "planks", bottom: "wood", side: "wood" },
        uv: "world",
        scale: 1.2,
      }
    );
    const geo = plankBuilder.geometry(),
      planks: Prop[] = [];
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count,
        point = start.clone().lerp(end, t);
      point.y -= 4 * sag * t * (1 - t);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(point.x, point.y, point.z)
          .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
          .setLinearDamping(0.3)
          .setAngularDamping(1.2)
      );
      const collider = this.col(
        RAPIER.ColliderDesc.cuboid(seg * 0.48, 0.035, width / 2),
        body,
        {
          density: 4 / (seg * 0.07 * width),
          friction: 0.9,
          member: GROUP.PLANK,
          filter: flags(GROUP.CHAR, GROUP.PROP, GROUP.SHARD),
        }
      );
      const mesh = new THREE.Mesh(geo, this.material({ value: 1 }));
      planks.push(this.addProp("plank", body, [collider], mesh));
    }
    const link = (
      body1: RapierNS.RigidBody,
      anchor1: RapierNS.Vector,
      body2: RapierNS.RigidBody,
      anchor2: RapierNS.Vector
    ) =>
      this.world.createImpulseJoint(
        RAPIER.JointData.spherical(anchor1, anchor2),
        body1,
        body2,
        true
      );
    const ends: THREE.Vector3[] = [];
    for (const sideSign of [-1, 1]) {
      const side = new THREE.Vector3(0, 0, sideSign * edgeZ).applyQuaternion(
        quat
      );
      const startPost = start.clone().add(side),
        endPost = end.clone().add(side);
      ends.push(startPost, endPost);
      link(
        this.fixed,
        { x: startPost.x, y: startPost.y, z: startPost.z },
        planks[0].body,
        {
          x: -seg / 2,
          y: 0,
          z: sideSign * edgeZ,
        }
      );
      for (let i = 0; i < count - 1; i += 1) {
        link(
          planks[i].body,
          { x: seg / 2, y: 0, z: sideSign * edgeZ },
          planks[i + 1].body,
          {
            x: -seg / 2,
            y: 0,
            z: sideSign * edgeZ,
          }
        );
      }
      link(
        this.fixed,
        { x: endPost.x, y: endPost.y, z: endPost.z },
        planks[count - 1].body,
        {
          x: seg / 2,
          y: 0,
          z: sideSign * edgeZ,
        }
      );
    }
    // posts at the four corners, and rope: deck edges, hand rails and the hangers between them
    const postBuilder = new Builder();
    for (const post of ends) {
      postBuilder.box(
        post.x - 0.07,
        post.y - 0.6,
        post.z - 0.07,
        post.x + 0.07,
        post.y + 1.0,
        post.z + 0.07,
        { tile: "wood" }
      );
      this.staticCol(
        RAPIER.ColliderDesc.cuboid(0.07, 0.8, 0.07).setTranslation(
          post.x,
          post.y + 0.2,
          post.z
        )
      );
    }
    const postMesh = new THREE.Mesh(
      postBuilder.geometry(),
      this.material({ value: 1 })
    );
    this.scene.add(postMesh);
    const rope = this.rope(64);
    this.lines.push(() => {
      const pts: THREE.Vector3[] = [];
      for (const sideSign of [-1, 1]) {
        const edgeStart = ends[sideSign < 0 ? 0 : 2],
          edgeEnd = ends[sideSign < 0 ? 1 : 3];
        const edge = [edgeStart],
          rail = [edgeStart.clone().setY(edgeStart.y + 0.95)];
        for (const plank of planks) {
          const pos = plank.body.translation(),
            rotation = plank.body.rotation();
          const edgePt = rot(rotation, [0, 0.03, sideSign * edgeZ])
            .clone()
            .add(new THREE.Vector3(pos.x, pos.y, pos.z));
          edge.push(edgePt);
          rail.push(
            edgePt
              .clone()
              .setY(
                edgePt.y +
                  0.85 +
                  0.12 *
                    (1 -
                      Math.abs(planks.indexOf(plank) / (count - 1) - 0.5) * 2) *
                    0
              )
          );
        }
        edge.push(edgeEnd);
        rail.push(edgeEnd.clone().setY(edgeEnd.y + 0.95));
        for (let i = 0; i < edge.length - 1; i += 1) {
          pts.push(edge[i], edge[i + 1], rail[i], rail[i + 1]);
        }
        for (let i = 1; i < edge.length - 1; i += 2) {
          pts.push(edge[i], rail[i]);
        }
      }
      rope.set(pts);
    });
    return planks;
  }
  // a thin line set (ropes, chains), PS1 line primitives
  rope(max: number) {
    const geometry = new THREE.BufferGeometry(),
      positions = new Float32Array(max * 2 * 3);
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute(
      "normal",
      new THREE.BufferAttribute(new Float32Array(positions.length), 3)
    );
    geometry.setAttribute(
      "uv",
      new THREE.BufferAttribute(new Float32Array(max * 2 * 2), 2)
    );
    const lineSet = new THREE.LineSegments(
      geometry,
      mat({ color: "#6a4a26", unlit: true })
    );
    lineSet.frustumCulled = false;
    this.scene.add(lineSet);
    return {
      set: (pts: THREE.Vector3[]) => {
        const count = Math.min(pts.length, max * 2);
        for (let i = 0; i < count; i += 1) {
          positions[i * 3] = pts[i].x;
          positions[i * 3 + 1] = pts[i].y;
          positions[i * 3 + 2] = pts[i].z;
        }
        geometry.setDrawRange(0, count);
        geometry.attributes.position.needsUpdate = true;
      },
    };
  }
  // a sign hanging from a hinge (axis along x: it faces +-z and swings toward and away)
  sign(
    pivot: number[],
    tile: string,
    { w: width = 0.75, h: height = 0.6 } = {}
  ) {
    const [x, y, z] = pivot,
      centerY = y - height / 2 - 0.06;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, centerY, z)
        .setAngularDamping(0.25)
        .setLinearDamping(0.1)
    );
    const collider = this.col(
      RAPIER.ColliderDesc.cuboid(width / 2, height / 2, 0.03),
      body,
      {
        density: 3 / (width * height * 0.06),
        friction: 0.6,
      }
    );
    this.world.createImpulseJoint(
      RAPIER.JointData.revolute(
        { x, y, z },
        { x: 0, y: height / 2 + 0.06, z: 0 },
        { x: 1, y: 0, z: 0 }
      ),
      this.fixed,
      body,
      true
    );
    const builder = new Builder();
    builder.box(-width / 2, -height / 2, -0.03, width / 2, height / 2, 0.03, {
      tiles: {
        s: tile,
        n: tile,
        top: "wood",
        bottom: "wood",
        e: "wood",
        w: "wood",
      },
      uv: "cell",
      cell: 9,
    });
    const mesh = new THREE.Mesh(
      builder.geometry(),
      this.material({ value: 1 })
    );
    const prop = this.addProp("sign", body, [collider], mesh);
    const chain = this.rope(2);
    this.lines.push(() => {
      const pos = body.translation(),
        rotation = body.rotation(),
        pts: THREE.Vector3[] = [];
      for (const side of [-1, 1]) {
        const top = rot(rotation, [side * width * 0.4, height / 2, 0])
          .clone()
          .add(new THREE.Vector3(pos.x, pos.y, pos.z));
        pts.push(new THREE.Vector3(x + side * width * 0.4, y, z), top);
      }
      chain.set(pts);
    });
    return prop;
  }
  boat(geo: THREE.BufferGeometry, pos: number[], moor: MooringLine[]) {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos[0], pos[1], pos[2])
        .setLinearDamping(0.4)
        .setAngularDamping(0.8)
        .setCanSleep(false)
    );
    const colOpts = { friction: 0.8 };
    const cols = [
      this.col(
        RAPIER.ColliderDesc.cuboid(0.3, 0.14, 2.0).setTranslation(0, -0.12, 0),
        body,
        { ...colOpts, density: 260 }
      ), // keel: heavy and low
      this.col(
        RAPIER.ColliderDesc.cuboid(0.76, 0.06, 2.0).setTranslation(0, 0.3, 0),
        body,
        { ...colOpts, density: 60 }
      ), // floor
      this.col(
        RAPIER.ColliderDesc.cuboid(0.07, 0.3, 2.1).setTranslation(
          -0.86,
          0.55,
          0
        ),
        body,
        { ...colOpts, density: 60 }
      ),
      this.col(
        RAPIER.ColliderDesc.cuboid(0.07, 0.3, 2.1).setTranslation(
          0.86,
          0.55,
          0
        ),
        body,
        { ...colOpts, density: 60 }
      ),
      this.col(
        RAPIER.ColliderDesc.cuboid(0.7, 0.3, 0.07).setTranslation(0, 0.55, 2.3),
        body,
        { ...colOpts, density: 60 }
      ),
      this.col(
        RAPIER.ColliderDesc.cuboid(0.7, 0.3, 0.07).setTranslation(
          0,
          0.55,
          -2.2
        ),
        body,
        { ...colOpts, density: 60 }
      ),
    ];
    const mesh = new THREE.Mesh(
      geo,
      mat({ map: this.atlas, tiled: true, amb: 0.4, sunK: { value: 1 } })
    );
    const pts: number[][] = [];
    for (const z of [-1.9, -0.65, 0.65, 1.9]) {
      for (const x of [-0.7, 0.7]) {
        pts.push([x, -0.2, z]);
      }
    }
    for (const z of [-1.6, 0, 1.6]) {
      for (const x of [-0.85, 0.85]) {
        pts.push([x, 0.35, z]);
      }
    }
    const prop = this.addProp("boat", body, cols, mesh, {
      float: { pts, k: 2.6, h: 0.5 },
      lin: 0.4,
      ang: 0.8,
    });
    // mooring ropes to the dock
    const moorRope = this.rope(moor.length);
    for (const [post, local, ropeLen] of moor) {
      this.world.createImpulseJoint(
        RAPIER.JointData.rope(
          ropeLen,
          { x: post[0], y: post[1], z: post[2] },
          { x: local[0], y: local[1], z: local[2] }
        ),
        this.fixed,
        body,
        true
      );
    }
    this.lines.push(() => {
      const bodyPos = body.translation(),
        rotation = body.rotation();
      moorRope.set(
        moor.flatMap(([post, local]) => [
          new THREE.Vector3(...post),
          rot(rotation, local)
            .clone()
            .add(new THREE.Vector3(bodyPos.x, bodyPos.y, bodyPos.z)),
        ])
      );
    });
    return prop;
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
    for (let i = this.shards.length - 1; i >= 0; i -= 1) {
      this.fadeShard(i, dt);
    }
    this.sync();
  }
  // one floating prop: buoyancy at each sample point, then water drag
  floatProp(prop: Prop, dt: number, time: number) {
    const floatSpec = prop.float;
    if (floatSpec === null) {
      throw new Error("floatProp: prop does not float");
    }
    const { body } = prop,
      pos = body.translation();
    if (pos.y > 2.5 || (body.isSleeping() && pos.y > 0.8)) {
      if (prop.wet) {
        body.setLinearDamping(prop.lin);
        body.setAngularDamping(prop.ang);
        prop.wet = false;
      }
      return;
    }
    const rotation = body.rotation(),
      per = (floatSpec.k * body.mass() * GRAVITY) / floatSpec.pts.length;
    let sub = 0;
    for (const localPt of floatSpec.pts) {
      const offset = rot(rotation, localPt);
      const worldX = offset.x + pos.x,
        worldY = offset.y + pos.y,
        worldZ = offset.z + pos.z;
      const depth = waveY(worldX, worldZ, time) - worldY;
      if (depth > 0) {
        body.applyImpulseAtPoint(
          { x: 0, y: per * Math.min(1, (depth / floatSpec.h) * 2) * dt, z: 0 },
          { x: worldX, y: worldY, z: worldZ },
          true
        );
        sub += 1;
      }
    }
    const wet = sub > 0;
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
  fadeShard(index: number, dt: number) {
    const shard = this.shards[index];
    shard.life -= dt;
    const pos = shard.body.translation(),
      rotation = shard.body.rotation();
    shard.mesh.position.set(pos.x, pos.y, pos.z);
    shard.mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    shard.mesh.scale.setScalar(Math.min(1, shard.life));
    if (shard.life <= 0) {
      this.world.removeRigidBody(shard.body);
      this.scene.remove(shard.mesh);
      this.shards.splice(index, 1);
    }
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
