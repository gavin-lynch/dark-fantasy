// The props layer: the physics props as things you see. Each factory makes a
// prop's body and colliders on @df/sim's Physics and its mesh from the atlas —
// crates, barrels, logs, pots, balls, doors on hinges, the rope bridge, hanging
// signs and the moored boat — plus the ropes that follow them and the look of
// the shards a broken prop scatters into. A game adds its own props by
// extending this (see the game's props.ts).

import type * as RapierNS from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { Builder } from "@df/render/mesh/builder.ts";
import type { RoomDoor } from "@df/core/world/data.ts";
import type { MatOpts } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import type { Physics, Prop, PropOpts } from "@df/sim/physics.ts";
import { flags, GROUP, RAPIER } from "@df/sim/rapier.ts";
import type { ShardSpec } from "@df/sim/shatter.ts";
import { boxPoints, ringPoints, rot } from "@df/sim/water.ts";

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
      const body = this.phys.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(point.x, point.y, point.z)
          .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
          .setLinearDamping(0.3)
          .setAngularDamping(1.2)
      );
      const collider = this.phys.col(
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
      planks.push(this.add("plank", body, [collider], mesh));
    }
    const link = (
      body1: RapierNS.RigidBody,
      anchor1: RapierNS.Vector,
      body2: RapierNS.RigidBody,
      anchor2: RapierNS.Vector
    ) =>
      this.phys.world.createImpulseJoint(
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
        this.phys.fixed,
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
        this.phys.fixed,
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
      this.phys.staticCol(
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
    this.phys.scene.add(postMesh);
    const rope = this.rope(64);
    this.phys.lines.push(() => {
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
    this.phys.scene.add(lineSet);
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
    const body = this.phys.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, centerY, z)
        .setAngularDamping(0.25)
        .setLinearDamping(0.1)
    );
    const collider = this.phys.col(
      RAPIER.ColliderDesc.cuboid(width / 2, height / 2, 0.03),
      body,
      {
        density: 3 / (width * height * 0.06),
        friction: 0.6,
      }
    );
    this.phys.world.createImpulseJoint(
      RAPIER.JointData.revolute(
        { x, y, z },
        { x: 0, y: height / 2 + 0.06, z: 0 },
        { x: 1, y: 0, z: 0 }
      ),
      this.phys.fixed,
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
    const prop = this.add("sign", body, [collider], mesh);
    const chain = this.rope(2);
    this.phys.lines.push(() => {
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
    const body = this.phys.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos[0], pos[1], pos[2])
        .setLinearDamping(0.4)
        .setAngularDamping(0.8)
        .setCanSleep(false)
    );
    const colOpts = { friction: 0.8 };
    const cols = [
      this.phys.col(
        RAPIER.ColliderDesc.cuboid(0.3, 0.14, 2.0).setTranslation(0, -0.12, 0),
        body,
        { ...colOpts, density: 260 }
      ), // keel: heavy and low
      this.phys.col(
        RAPIER.ColliderDesc.cuboid(0.76, 0.06, 2.0).setTranslation(0, 0.3, 0),
        body,
        { ...colOpts, density: 60 }
      ), // floor
      this.phys.col(
        RAPIER.ColliderDesc.cuboid(0.07, 0.3, 2.1).setTranslation(
          -0.86,
          0.55,
          0
        ),
        body,
        { ...colOpts, density: 60 }
      ),
      this.phys.col(
        RAPIER.ColliderDesc.cuboid(0.07, 0.3, 2.1).setTranslation(
          0.86,
          0.55,
          0
        ),
        body,
        { ...colOpts, density: 60 }
      ),
      this.phys.col(
        RAPIER.ColliderDesc.cuboid(0.7, 0.3, 0.07).setTranslation(0, 0.55, 2.3),
        body,
        { ...colOpts, density: 60 }
      ),
      this.phys.col(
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
    const prop = this.add("boat", body, cols, mesh, {
      float: { pts, k: 2.6, h: 0.5 },
      lin: 0.4,
      ang: 0.8,
    });
    // mooring ropes to the dock
    const moorRope = this.rope(moor.length);
    for (const [post, local, ropeLen] of moor) {
      this.phys.world.createImpulseJoint(
        RAPIER.JointData.rope(
          ropeLen,
          { x: post[0], y: post[1], z: post[2] },
          { x: local[0], y: local[1], z: local[2] }
        ),
        this.phys.fixed,
        body,
        true
      );
    }
    this.phys.lines.push(() => {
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
}
