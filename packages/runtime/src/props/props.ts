// The props layer: the physics props as things you see. Each factory makes a
// prop's body and colliders on @df/sim's Physics and its mesh from the atlas —
// crates, barrels, logs, pots, balls, doors on hinges, the rope bridge, hanging
// signs and the moored boat (rigging.ts) — plus the ropes that follow them and the look of
// the shards a broken prop scatters into. A game adds its own props by
// extending this (see the game's props.ts).

import type * as RapierNS from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { Builder } from "@df/render/mesh/builder.ts";
import type { RoomDoor } from "@df/core/world/data.ts";
import type { MatOpts } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import type { Physics, PropOpts } from "@df/sim/physics.ts";
import { flags, GROUP, RAPIER } from "@df/sim/rapier.ts";
import type { ShardSpec } from "@df/sim/shatter.ts";
import { boxPoints, ringPoints } from "@df/sim/water.ts";
import { hangingSign, mooredBoat, ropeBridge, ropeLines } from "./rigging.ts";

/** a door the level hands over: centre, width/height, the direction along it, its sill and fade group */
export type DoorSpec = Pick<
  RoomDoor,
  "center" | "w" | "h" | "u" | "y0" | "fade"
>;

/** one mooring rope: the dock post (world), the boat's cleat (body-local), the rope length */
export type MooringLine = [
  post: THREE.Vector3Tuple,
  local: THREE.Vector3Tuple,
  ropeLen: number,
];

export class Props {
  phys: Physics;
  atlas: THREE.Texture;
  shardGeos: Record<string, THREE.BufferGeometry>;
  shardMat: THREE.Material | null;

  constructor(phys: Physics, atlas: THREE.Texture) {
    this.phys = phys;
    this.atlas = atlas;
    this.shardGeos = {};
    this.shardMat = null;
    phys.shardView = (shard) => this.shardMesh(shard);
  }

  material(sunK: { value: number }, opts: MatOpts = {}) {
    return mat({ map: this.atlas, tiled: true, amb: 0.3, sunK, ...opts });
  }
  /** a prop into the physics, its sun light read off its material */
  add(
    kind: string,
    body: RapierNS.RigidBody,
    colliders: RapierNS.Collider[],
    mesh: THREE.Mesh,
    opts: PropOpts = {}
  ) {
    const matU = mesh?.material as THREE.ShaderMaterial | undefined;
    return this.phys.addProp(kind, body, colliders, mesh, {
      ...opts,
      sunK: matU?.uniforms?.uSunK,
    });
  }
  shardMesh(shard: ShardSpec) {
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
    return new THREE.Mesh(this.shardGeos[key], this.shardMat);
  }

  crate(x: number, y: number, z: number, size = 1, opts: PropOpts = {}) {
    const half = size / 2,
      body = this.phys.body(x, y + half, z, opts),
      mass = opts.mass ?? 40 * size * size * size;
    const collider = this.phys.col(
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
    return this.add("crate", body, [collider], mesh, {
      float: { pts: boxPoints(half, half, half), k: 1.8, h: size },
      thudF: mass * 70,
      hp,
      shard: { tile: "crate", n: 8, size: [0.22 * size, 0.05, 0.02] },
    });
  }
  barrel(x: number, y: number, z: number, opts: PropOpts = {}) {
    const body = this.phys.body(x, y + 0.5, z, opts),
      mass = opts.mass ?? 26;
    const collider = this.phys.col(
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
    return this.add("barrel", body, [collider], mesh, {
      float: { pts: ringPoints(0.38, 0.5), k: 2.0, h: 1 },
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
    const body = this.phys.world.createRigidBody(desc),
      mass = (70 * len * radius) / 0.2;
    if (vel) {
      body.setLinvel(vel, true);
    }
    const collider = this.phys.col(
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
    return this.add("log", body, [collider], mesh, {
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
    const body = this.phys.body(x, y + 0.3, z),
      mass = 5;
    const collider = this.phys.col(
      RAPIER.ColliderDesc.cylinder(0.3, 0.21),
      body,
      {
        density: mass / (Math.PI * 0.21 * 0.21 * 0.6),
        friction: 0.6,
        events: 300,
      }
    );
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
    builder.lathe(0, 0, prof, 8, (height) => ({
      tile: "clay",
      top: false,
      uRep: 1,
      vRep: height * 1.6,
      nv: 1,
    }));
    builder.prism(0, 0, -0.3, -0.3, 0.12, 0.12, 8, {
      tile: "clay",
      bottom: true,
      top: false,
    });
    const mesh = new THREE.Mesh(
      builder.geometry(),
      this.material({ value: 1 })
    );
    return this.add("pot", body, [collider], mesh, {
      float: null,
      breakF: 1100,
      thudF: 1e9,
      hp: 1,
      shard: { tile: "clay", n: 10, size: [0.065, 0.055, 0.012] },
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
    const body = this.phys.body(x, y + radius, z, {
        lin: 0.25,
        ang: 0.6,
        ccd: true,
      }),
      mass = opts.mass ?? 0.6;
    const collider = this.phys.col(RAPIER.ColliderDesc.ball(radius), body, {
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
    return this.add("ball", body, [collider], mesh, {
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
    const body = this.phys.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(spec.center[0], centerY, spec.center[2])
        .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
        .setAngularDamping(1.5)
        .setCanSleep(true)
    );
    const collider = this.phys.col(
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
    const joint = this.phys.world.createImpulseJoint(
      RAPIER.JointData.revolute(
        { x: hingeX, y: centerY, z: hingeZ },
        { x: -(spec.w / 2 - 0.02), y: 0, z: 0 },
        { x: 0, y: 1, z: 0 }
      ),
      this.phys.fixed,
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
    const prop = this.add(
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

  // ---------- joints: a rope bridge, hanging signs, a moored boat (rigging.ts) ----------
  bridge(
    from: THREE.Vector3Tuple,
    to: THREE.Vector3Tuple,
    opts?: Parameters<typeof ropeBridge>[3]
  ) {
    return ropeBridge(this, from, to, opts);
  }
  // a thin line set (ropes, chains), PS1 line primitives
  rope(max: number) {
    return ropeLines(this, max);
  }
  // a sign hanging from a hinge (axis along x: it faces +-z and swings toward and away)
  sign(
    pivot: number[],
    tile: string,
    opts?: Parameters<typeof hangingSign>[3]
  ) {
    return hangingSign(this, pivot, tile, opts);
  }
  boat(geo: THREE.BufferGeometry, pos: number[], moor: MooringLine[]) {
    return mooredBoat(this, geo, pos, moor);
  }
}
