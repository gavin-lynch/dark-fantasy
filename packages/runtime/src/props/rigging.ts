// The props on joints: a rope bridge of planks hung on spherical joints, hanging signs on a hinge, the moored boat
// on rope joints, and the thin line sets their ropes and chains draw with. Props' methods of the same names call these.
import type * as RapierNS from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { Builder } from "@df/render/mesh/builder.ts";
import { mat } from "@df/render/material/material.ts";
import type { Prop } from "@df/sim/physics.ts";
import { flags, GROUP, RAPIER } from "@df/sim/rapier.ts";
import { rot } from "@df/sim/water.ts";
import type { MooringLine, Props } from "./props.ts";

export function ropeBridge(
  props: Props,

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
    const body = props.phys.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(point.x, point.y, point.z)
        .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
        .setLinearDamping(0.3)
        .setAngularDamping(1.2)
    );
    const collider = props.phys.col(
      RAPIER.ColliderDesc.cuboid(seg * 0.48, 0.035, width / 2),
      body,
      {
        density: 4 / (seg * 0.07 * width),
        friction: 0.9,
        member: GROUP.PLANK,
        filter: flags(GROUP.CHAR, GROUP.PROP, GROUP.SHARD),
      }
    );
    const mesh = new THREE.Mesh(geo, props.material({ value: 1 }));
    planks.push(props.add("plank", body, [collider], mesh));
  }
  const link = (
    body1: RapierNS.RigidBody,
    anchor1: RapierNS.Vector,
    body2: RapierNS.RigidBody,
    anchor2: RapierNS.Vector
  ) =>
    props.phys.world.createImpulseJoint(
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
      props.phys.fixed,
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
      props.phys.fixed,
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
    props.phys.staticCol(
      RAPIER.ColliderDesc.cuboid(0.07, 0.8, 0.07).setTranslation(
        post.x,
        post.y + 0.2,
        post.z
      )
    );
  }
  const postMesh = new THREE.Mesh(
    postBuilder.geometry(),
    props.material({ value: 1 })
  );
  props.phys.scene.add(postMesh);
  const rope = props.rope(64);
  props.phys.lines.push(() => {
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
export function ropeLines(props: Props, max: number) {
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
  props.phys.scene.add(lineSet);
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
export function hangingSign(
  props: Props,

  pivot: number[],
  tile: string,
  { w: width = 0.75, h: height = 0.6 } = {}
) {
  const [x, y, z] = pivot,
    centerY = y - height / 2 - 0.06;
  const body = props.phys.world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, centerY, z)
      .setAngularDamping(0.25)
      .setLinearDamping(0.1)
  );
  const collider = props.phys.col(
    RAPIER.ColliderDesc.cuboid(width / 2, height / 2, 0.03),
    body,
    {
      density: 3 / (width * height * 0.06),
      friction: 0.6,
    }
  );
  props.phys.world.createImpulseJoint(
    RAPIER.JointData.revolute(
      { x, y, z },
      { x: 0, y: height / 2 + 0.06, z: 0 },
      { x: 1, y: 0, z: 0 }
    ),
    props.phys.fixed,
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
  const mesh = new THREE.Mesh(builder.geometry(), props.material({ value: 1 }));
  const prop = props.add("sign", body, [collider], mesh);
  const chain = props.rope(2);
  props.phys.lines.push(() => {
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

export function mooredBoat(
  props: Props,
  geo: THREE.BufferGeometry,
  pos: number[],
  moor: MooringLine[]
) {
  const body = props.phys.world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos[0], pos[1], pos[2])
      .setLinearDamping(0.4)
      .setAngularDamping(0.8)
      .setCanSleep(false)
  );
  const colOpts = { friction: 0.8 };
  const cols = [
    props.phys.col(
      RAPIER.ColliderDesc.cuboid(0.3, 0.14, 2.0).setTranslation(0, -0.12, 0),
      body,
      { ...colOpts, density: 260 }
    ), // keel: heavy and low
    props.phys.col(
      RAPIER.ColliderDesc.cuboid(0.76, 0.06, 2.0).setTranslation(0, 0.3, 0),
      body,
      { ...colOpts, density: 60 }
    ), // floor
    props.phys.col(
      RAPIER.ColliderDesc.cuboid(0.07, 0.3, 2.1).setTranslation(-0.86, 0.55, 0),
      body,
      { ...colOpts, density: 60 }
    ),
    props.phys.col(
      RAPIER.ColliderDesc.cuboid(0.07, 0.3, 2.1).setTranslation(0.86, 0.55, 0),
      body,
      { ...colOpts, density: 60 }
    ),
    props.phys.col(
      RAPIER.ColliderDesc.cuboid(0.7, 0.3, 0.07).setTranslation(0, 0.55, 2.3),
      body,
      { ...colOpts, density: 60 }
    ),
    props.phys.col(
      RAPIER.ColliderDesc.cuboid(0.7, 0.3, 0.07).setTranslation(0, 0.55, -2.2),
      body,
      { ...colOpts, density: 60 }
    ),
  ];
  const mesh = new THREE.Mesh(
    geo,
    mat({ map: props.atlas, tiled: true, amb: 0.4, sunK: { value: 1 } })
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
  const prop = props.add("boat", body, cols, mesh, {
    float: { pts, k: 2.6, h: 0.5 },
    lin: 0.4,
    ang: 0.8,
  });
  // mooring ropes to the dock
  const moorRope = props.rope(moor.length);
  for (const [post, local, ropeLen] of moor) {
    props.phys.world.createImpulseJoint(
      RAPIER.JointData.rope(
        ropeLen,
        { x: post[0], y: post[1], z: post[2] },
        { x: local[0], y: local[1], z: local[2] }
      ),
      props.phys.fixed,
      body,
      true
    );
  }
  props.phys.lines.push(() => {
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
