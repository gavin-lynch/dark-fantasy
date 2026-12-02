// Physics: Rapier (a Rust rigid-body engine compiled to WebAssembly) running under the PS1 picture.
// The level's boxes, cylinders and height field become fixed colliders; crates, barrels, pots, balls, loaves,
// the boat, the rope bridge and the hanging signs are real rigid bodies with joints, friction and restitution.
// Things float (buoyancy sampled at points against the same waves the water shader draws), pots shatter into
// shards when hit hard (contact-force events), and heavy knocks make a thud.
import * as THREE from "three";
// biome-ignore lint/style/noExportedImports: pre-existing game code; clean up incrementally
import * as RAPIER from "@dimforge/rapier3d-compat";
import { mat } from "./ps1.ts";
import { Builder, WATER_Y } from "./level.ts";

export { RAPIER };
export const G = {
  STATIC: 1,
  PROP: 2,
  PLANK: 4,
  CHAR: 8,
  SHARD: 16,
  ENEMY: 32,
};
export const groups = (member, filter) =>
  // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
  ((member & 0xff_ff) << 16) | (filter & 0xff_ff);
export async function initPhysics() {
  await RAPIER.init();
}
export const GRAVITY = 20;

// the same waves the water's vertex shader makes
export function waveY(x, z, t) {
  return (
    WATER_Y +
    (Math.sin(t * 1.3 + x * 0.55 + z * 0.35) +
      Math.sin(t * 0.9 - x * 0.23 + z * 0.71) * 0.6) *
      0.06
  );
}

const _q = new THREE.Quaternion(),
  _v = new THREE.Vector3();
const rot = (q, p) =>
  _v.set(p[0], p[1], p[2]).applyQuaternion(_q.set(q.x, q.y, q.z, q.w));

export class Physics {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  W: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  atlas: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  byCollider: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  events: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  fixed: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  frame: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  lines: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  onBreak: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  onSplash: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  props: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  scene: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  sfx: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  shardGeos: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  shardMat: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  shards: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  t: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  world: any;

  constructor(W, scene, atlas, sfx) {
    this.W = W;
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
    this.fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.buildStatic();
  }

  // ---------- the fixed world ----------
  staticCol(desc) {
    desc.setFriction(0.85).setCollisionGroups(groups(G.STATIC, 0xff_ff));
    return this.world.createCollider(desc, this.fixed);
  }
  buildStatic() {
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    const W = this.W,
      N = W.n,
      verts = new Float32Array((N + 1) * (N + 1) * 3),
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      idx = [];
    for (let j = 0; j <= N; j += 1) {
      for (let i = 0; i <= N; i += 1) {
        const k = (j * (N + 1) + i) * 3;
        verts[k] = W.tx0 + i * W.cell;
        verts[k + 1] = W.hAt(i, j);
        verts[k + 2] = W.tz0 + j * W.cell;
      }
    }
    const vi = (i, j) => j * (N + 1) + i;
    for (let j = 0; j < N; j += 1) {
      for (let i = 0; i < N; i += 1) {
        if (
          Math.max(
            W.hAt(i, j),
            W.hAt(i + 1, j),
            W.hAt(i, j + 1),
            W.hAt(i + 1, j + 1)
          ) < -4.3
        ) {
          continue;
        }
        const a = vi(i, j + 1),
          b = vi(i + 1, j + 1),
          c = vi(i + 1, j),
          d = vi(i, j);
        idx.push(a, b, c, a, c, d);
      }
    }
    const flags = RAPIER.TriMeshFlags
      ? RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES
      : undefined;
    this.staticCol(
      RAPIER.ColliderDesc.trimesh(verts, new Uint32Array(idx), flags)
    );
    for (const b of W.boxes) {
      this.staticCol(
        RAPIER.ColliderDesc.cuboid(
          (b.x1 - b.x0) / 2,
          (b.y1 - b.y0) / 2,
          (b.z1 - b.z0) / 2
        ).setTranslation(
          (b.x0 + b.x1) / 2,
          (b.y0 + b.y1) / 2,
          (b.z0 + b.z1) / 2
        )
      );
    }
    for (const c of W.cyls) {
      if (c.ri > 0) {
        // a ring (the fountain basin): segments round the rim, and its floor
        const n = 14,
          rm = (c.r + c.ri) / 2,
          hw = (c.r - c.ri) / 2,
          ht = rm * Math.tan(Math.PI / n) + 0.02;
        for (let k = 0; k < n; k += 1) {
          const a = (k / n) * Math.PI * 2,
            q = new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(0, 1, 0),
              -a
            );
          this.staticCol(
            RAPIER.ColliderDesc.cuboid(hw, (c.y1 - c.y0) / 2, ht)
              .setTranslation(
                c.x + Math.cos(a) * rm,
                (c.y0 + c.y1) / 2,
                c.z + Math.sin(a) * rm
              )
              .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
          );
        }
        this.staticCol(
          RAPIER.ColliderDesc.cylinder(
            (c.innerTop - c.y0) / 2,
            c.ri
          ).setTranslation(c.x, (c.y0 + c.innerTop) / 2, c.z)
        );
      } else {
        this.staticCol(
          RAPIER.ColliderDesc.cylinder((c.y1 - c.y0) / 2, c.r).setTranslation(
            c.x,
            (c.y0 + c.y1) / 2,
            c.z
          )
        );
      }
    }
    for (const o of W.obbs) {
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        o.yaw
      );
      this.staticCol(
        RAPIER.ColliderDesc.cuboid(o.h[0], o.h[1], o.h[2])
          .setTranslation(o.c[0], o.c[1], o.c[2])
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      );
    }
    this.staticCol(
      RAPIER.ColliderDesc.cuboid(400, 0.5, 400).setTranslation(0, -4.9, 0)
    ); // the sea bed far out
  }

  // ---------- props ----------
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  material(sunK, o: any = {}) {
    return mat({ map: this.atlas, tiled: true, amb: 0.3, sunK, ...o });
  }
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  addProp(kind, body, colliders, mesh, o: any = {}) {
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    const p: any = {
      kind,
      body,
      mesh,
      cols: colliders,
      sunK: mesh?.material?.uniforms?.uSunK,
      float: o.float ?? null,
      lin: o.lin ?? 0.05,
      ang: o.ang ?? 0.08,
      wet: false,
      lastThud: 0,
      breakF: o.breakF ?? 0,
      thudF: o.thudF ?? 1e9,
      extra: o.extra ?? null,
      hp: o.hp ?? Number.POSITIVE_INFINITY,
      shard: o.shard ?? null,
    }; // hp: sword hits it takes before it breaks; shard: what it breaks into
    for (const c of colliders) {
      this.byCollider.set(c.handle, p);
    }
    if (mesh) {
      this.scene.add(mesh);
      this.syncOne(p);
    }
    this.props.push(p);
    return p;
  }
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  body(x, y, z, o: any = {}) {
    const d = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinearDamping(o.lin ?? 0.05)
      .setAngularDamping(o.ang ?? 0.08)
      .setCanSleep(true);
    if (o.rotY) {
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        o.rotY
      );
      d.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    if (o.ccd) {
      d.setCcdEnabled(true);
    }
    return this.world.createRigidBody(d);
  }
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  col(desc, body, o: any = {}) {
    desc
      .setFriction(o.friction ?? 0.7)
      .setRestitution(o.restitution ?? 0.1)
      .setDensity(o.density ?? 100)
      .setCollisionGroups(groups(o.member ?? G.PROP, o.filter ?? 0xff_ff));
    if (o.events) {
      desc
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(o.events);
    }
    return this.world.createCollider(desc, body);
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  boxPoints(hx, hy, hz) {
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    const p = [];
    for (const x of [-hx, hx]) {
      for (const y of [-hy, hy]) {
        for (const z of [-hz, hz]) {
          p.push([x * 0.9, y * 0.9, z * 0.9]);
        }
      }
    }
    return p;
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  ringPoints(r, h, n = 6) {
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    const p = [];
    for (const y of [-h, h]) {
      for (let k = 0; k < n; k += 1) {
        const a = (k / n) * Math.PI * 2;
        p.push([Math.cos(a) * r * 0.85, y * 0.9, Math.sin(a) * r * 0.85]);
      }
    }
    return p;
  }

  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  crate(x, y, z, s = 1, o: any = {}) {
    const h = s / 2,
      b = this.body(x, y + h, z, o),
      mass = o.mass ?? 40 * s * s * s;
    const c = this.col(RAPIER.ColliderDesc.cuboid(h, h, h), b, {
      density: mass / (s * s * s),
      friction: o.friction ?? 0.75,
      events: mass * 70,
    });
    const B = new Builder();
    B.box(-h, -h, -h, h, h, h, { tile: "crate", uv: "cell", cell: 9 });
    const m = new THREE.Mesh(B.geometry(), this.material({ value: 1 }));
    return this.addProp("crate", b, [c], m, {
      float: { pts: this.boxPoints(h, h, h), k: 1.8, h: s },
      thudF: mass * 70,
      // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
      hp: mass < 100 ? (s < 0.75 ? 1 : 2) : Number.POSITIVE_INFINITY,
      shard: { tile: "crate", n: 8, size: [0.22 * s, 0.05, 0.02] },
    });
  }
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  barrel(x, y, z, o: any = {}) {
    const b = this.body(x, y + 0.5, z, o),
      mass = o.mass ?? 26;
    const c = this.col(RAPIER.ColliderDesc.roundCylinder(0.46, 0.34, 0.04), b, {
      density: mass / (Math.PI * 0.38 * 0.38),
      friction: 0.6,
      events: mass * 70,
    });
    const B = new Builder();
    B.prism(0, 0, -0.5, 0.5, 0.38, 0.38, 10, {
      tile: "barrel",
      capTile: "planks",
      uRep: 1,
      vRep: 1,
      bottom: true,
    });
    const m = new THREE.Mesh(B.geometry(), this.material({ value: 1 }));
    return this.addProp("barrel", b, [c], m, {
      float: { pts: this.ringPoints(0.38, 0.5), k: 2.0, h: 1 },
      thudF: mass * 70,
      hp: 3,
      shard: { tile: "barrel", n: 10, size: [0.05, 0.3, 0.02] },
    });
  }
  // a log, from a felled tree: a bark cylinder lying along `axis` (end grain at the cut ends); rolls, floats
  log(x, y, z, len, r, axis, vel = null) {
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      axis.clone().normalize()
    );
    const d = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinearDamping(0.12)
      .setAngularDamping(0.35)
      .setCanSleep(true);
    const b = this.world.createRigidBody(d),
      mass = (70 * len * r) / 0.2;
    if (vel) {
      b.setLinvel(vel, true);
    }
    const c = this.col(RAPIER.ColliderDesc.cylinder(len / 2, r), b, {
      density: mass / (Math.PI * r * r * len),
      friction: 0.8,
      events: mass * 60,
    });
    const B = new Builder();
    B.prism(0, 0, -len / 2, len / 2, r, r * 0.96, 7, {
      tile: "bark",
      capTile: "wood",
      bottom: true,
      uRep: 2,
      vRep: len / 1.5,
    });
    const m = new THREE.Mesh(B.geometry(), this.material({ value: 1 }));
    return this.addProp("log", b, [c], m, {
      float: {
        pts: [
          [0, -len * 0.4, 0],
          [0, 0, 0],
          [0, len * 0.4, 0],
        ],
        k: 1.6,
        h: r * 2,
      },
      thudF: mass * 60,
    });
  }
  pot(x, y, z) {
    const b = this.body(x, y + 0.3, z),
      mass = 5;
    const c = this.col(RAPIER.ColliderDesc.cylinder(0.3, 0.21), b, {
      density: mass / (Math.PI * 0.21 * 0.21 * 0.6),
      friction: 0.6,
      events: 300,
    });
    const B = new Builder(),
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
      B.prism(0, 0, prof[i][0], prof[i + 1][0], prof[i][1], prof[i + 1][1], 8, {
        tile: "clay",
        top: false,
        uRep: 1,
        vRep: (prof[i + 1][0] - prof[i][0]) * 1.6,
        nv: 1,
      });
    }
    B.prism(0, 0, -0.3, -0.3, 0.12, 0.12, 8, {
      tile: "clay",
      bottom: true,
      top: false,
    });
    const m = new THREE.Mesh(B.geometry(), this.material({ value: 1 }));
    return this.addProp("pot", b, [c], m, {
      float: null,
      breakF: 1100,
      thudF: 1e9,
      hp: 1,
      shard: { tile: "clay", n: 10, size: [0.065, 0.055, 0.012] },
    });
  }
  // a pumpkin: a ribbed gourd with a stem; one good hit splits it
  pumpkin(x, y, z, s = 1) {
    const r = 0.3 * s,
      b = this.body(x, y + r * 0.8, z, { rotY: Math.random() * 6 }),
      mass = 4 * s * s * s;
    const c = this.col(RAPIER.ColliderDesc.ball(r * 0.95), b, {
      density: mass / (4.19 * r * r * r),
      friction: 0.9,
      restitution: 0.15,
      events: 300,
    });
    const B = new Builder(),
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
      B.prism(
        0,
        0,
        prof[i][0] * r,
        prof[i + 1][0] * r,
        prof[i][1] * r,
        prof[i + 1][1] * r,
        8,
        { tile: "pumpkin", top: false, uRep: 1, vRep: 0.3, nv: 1 }
      );
    }
    B.prism(0, 0, -0.8 * r, -0.8 * r, 0.35 * r, 0.35 * r, 8, {
      tile: "pumpkin",
      bottom: true,
      top: false,
    });
    B.prism(0.02, 0, 0.62 * r, 0.62 * r + 0.14 * s, 0.05 * s, 0.03 * s, 5, {
      tile: "bark",
    });
    const m = new THREE.Mesh(B.geometry(), this.material({ value: 1 }));
    return this.addProp("pumpkin", b, [c], m, {
      float: {
        pts: [
          [0, -r * 0.7, 0],
          [r * 0.7, 0, 0],
          [-r * 0.7, 0, 0],
        ],
        k: 3,
        h: r,
      },
      breakF: 1500,
      thudF: 1e9,
      hp: 1,
      shard: { tile: "pumpkin", n: 9, size: [0.09 * s, 0.08 * s, 0.04 * s] },
    });
  }
  // a tall glazed urn
  urn(x, y, z) {
    const b = this.body(x, y + 0.42, z, { rotY: Math.random() * 6 }),
      mass = 6;
    const c = this.col(RAPIER.ColliderDesc.cylinder(0.42, 0.22), b, {
      density: mass / (Math.PI * 0.22 * 0.22 * 0.84),
      friction: 0.6,
      events: 300,
    });
    const B = new Builder(),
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
      B.prism(0, 0, prof[i][0], prof[i + 1][0], prof[i][1], prof[i + 1][1], 8, {
        tile: "urn",
        top: false,
        uRep: 1,
        vRep: (prof[i + 1][0] - prof[i][0]) * 1.2,
        nv: 1,
      });
    }
    B.prism(0, 0, -0.42, -0.42, 0.13, 0.13, 8, {
      tile: "urn",
      bottom: true,
      top: false,
    });
    B.prism(0, 0, 0.38, 0.38, 0.11, 0.11, 8, { tile: "iron", top: true });
    const m = new THREE.Mesh(B.geometry(), this.material({ value: 1 }));
    return this.addProp("urn", b, [c], m, {
      float: null,
      breakF: 1100,
      thudF: 1e9,
      hp: 1,
      shard: { tile: "urn", n: 12, size: [0.08, 0.07, 0.012] },
    });
  }
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  ball(x, y, z, r, o: any = {}) {
    const b = this.body(x, y + r, z, { lin: 0.25, ang: 0.6, ccd: true }),
      mass = o.mass ?? 0.6;
    const c = this.col(RAPIER.ColliderDesc.ball(r), b, {
      density: mass / ((4 / 3) * Math.PI * r ** 3),
      restitution: o.restitution ?? 0.72,
      friction: 0.5,
    });
    const g = new THREE.IcosahedronGeometry(r, 1).toNonIndexed();
    const pos = g.attributes.position,
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      uv = [];
    for (let i = 0; i < pos.count; i += 3) {
      // stripes round the ball: each face picks a band by its longitude
      let ax = 0,
        az = 0,
        ay = 0;
      for (let k = 0; k < 3; k += 1) {
        ax += pos.getX(i + k);
        ay += pos.getY(i + k);
        az += pos.getZ(i + k);
      }
      const lon = (Math.atan2(az, ax) / (Math.PI * 2) + 1) % 1,
        band = Math.abs(ay / 3) > r * 0.8 ? 0.95 : lon;
      for (let k = 0; k < 3; k += 1) {
        uv.push(band, 0.5);
      }
    }
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const t = new Builder();
    t.tri(
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, 0],
      [1, 0],
      [0, 1],
      o.tile ?? "ball"
    );
    g.setAttribute(
      "tile",
      new THREE.Float32BufferAttribute(
        new Array(pos.count).fill(t.t.slice(0, 4)).flat(),
        4
      )
    );
    const m = new THREE.Mesh(g, this.material({ value: 1 }));
    return this.addProp("ball", b, [c], m, {
      float: {
        pts: [
          [0, -r * 0.7, 0],
          [r * 0.7, 0, 0],
          [-r * 0.7, 0, 0],
          [0, 0, r * 0.7],
          [0, 0, -r * 0.7],
        ],
        k: 4,
        h: r,
      },
      lin: 0.25,
      ang: 0.6,
    });
  }
  loaf(x, y, z) {
    const b = this.body(x, y + 0.08, z, { rotY: Math.random() }),
      mass = 0.4;
    const c = this.col(
      RAPIER.ColliderDesc.roundCuboid(0.15, 0.05, 0.1, 0.03),
      b,
      { density: mass / 0.03, friction: 0.8 }
    );
    const B = new Builder();
    B.box(-0.18, -0.08, -0.13, 0.18, 0.08, 0.13, {
      tile: "dirt",
      uv: "cell",
      cell: 5,
      hint: { k: 1.35 },
    });
    const m = new THREE.Mesh(
      B.geometry(),
      mat({
        map: this.atlas,
        tiled: true,
        amb: 0.4,
        color: "#ffd8a0",
        sunK: { value: 1 },
      })
    );
    return this.addProp("loaf", b, [c], m, {
      float: { pts: this.boxPoints(0.15, 0.06, 0.1), k: 3, h: 0.16 },
    });
  }
  // furniture to knock about indoors
  stool(x, y, z) {
    const b = this.body(x, y + 0.24, z, { rotY: Math.random() * 6 }),
      mass = 4;
    const c = this.col(RAPIER.ColliderDesc.cylinder(0.24, 0.19), b, {
      density: mass / (Math.PI * 0.19 * 0.19 * 0.48),
      friction: 0.7,
      events: mass * 60,
    });
    const B = new Builder();
    B.prism(0, 0, 0.17, 0.24, 0.2, 0.2, 8, {
      tile: "wood",
      uRep: 1,
      vRep: 0.1,
    });
    for (let k = 0; k < 3; k += 1) {
      const a = (k / 3) * 6.283,
        lx = Math.cos(a) * 0.13,
        lz = Math.sin(a) * 0.13;
      B.box(lx - 0.025, -0.24, lz - 0.025, lx + 0.025, 0.17, lz + 0.025, {
        tile: "wood",
        skip: ["top"],
      });
    }
    return this.addProp(
      "stool",
      b,
      [c],
      new THREE.Mesh(B.geometry(), this.material({ value: 1 })),
      {
        float: { pts: this.ringPoints(0.19, 0.24), k: 2.5, h: 0.48 },
        thudF: mass * 60,
        hp: 2,
        shard: { tile: "wood", n: 6, size: [0.03, 0.18, 0.03] },
      }
    );
  }
  // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
  chair(x, y, z, rot = 0) {
    const b = this.body(x, y + 0.45, z, { rotY: rot }),
      mass = 6;
    const cs = [
      this.col(
        RAPIER.ColliderDesc.cuboid(0.21, 0.24, 0.21).setTranslation(0, -0.2, 0),
        b,
        { density: (mass * 0.6) / 0.085, friction: 0.7, events: mass * 60 }
      ),
      this.col(
        RAPIER.ColliderDesc.cuboid(0.21, 0.26, 0.03).setTranslation(
          0,
          0.3,
          -0.19
        ),
        b,
        { density: (mass * 0.4) / 0.013, friction: 0.7 }
      ),
    ];
    const B = new Builder();
    B.box(-0.21, 0.0, -0.21, 0.21, 0.05, 0.21, {
      tile: "planks",
      uv: "cell",
      cell: 5,
    });
    for (const [lx, lz] of [
      [-0.17, -0.17],
      [0.17, -0.17],
      [-0.17, 0.17],
      [0.17, 0.17],
    ]) {
      B.box(lx - 0.025, -0.45, lz - 0.025, lx + 0.025, 0.0, lz + 0.025, {
        tile: "wood",
        skip: ["top"],
      });
    }
    for (const lx of [-0.18, 0.18]) {
      B.box(lx - 0.025, 0.05, -0.21, lx + 0.025, 0.56, -0.16, { tile: "wood" });
    }
    for (const yy of [0.28, 0.46]) {
      B.box(-0.18, yy, -0.2, 0.18, yy + 0.07, -0.17, { tile: "wood" });
    }
    return this.addProp(
      "chair",
      b,
      cs,
      new THREE.Mesh(B.geometry(), this.material({ value: 1 })),
      {
        float: { pts: this.boxPoints(0.21, 0.24, 0.21), k: 2.5, h: 0.5 },
        thudF: mass * 60,
      }
    );
  }
  cup(x, y, z) {
    const b = this.body(x, y + 0.06, z, { rotY: Math.random() * 6 }),
      mass = 0.3;
    const c = this.col(RAPIER.ColliderDesc.cylinder(0.06, 0.05), b, {
      density: mass / 0.0009,
      friction: 0.6,
      restitution: 0.2,
    });
    const B = new Builder();
    B.prism(0, 0, -0.06, 0.06, 0.042, 0.052, 6, {
      tile: "clay",
      uRep: 1,
      vRep: 0.3,
      bottom: true,
    });
    return this.addProp(
      "cup",
      b,
      [c],
      new THREE.Mesh(B.geometry(), this.material({ value: 1 })),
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
  sack(x, y, z) {
    const b = this.body(x, y + 0.22, z, { rotY: Math.random() * 6, ang: 0.6 }),
      mass = 18;
    const c = this.col(
      RAPIER.ColliderDesc.roundCuboid(0.22, 0.14, 0.16, 0.07),
      b,
      {
        density: mass / 0.1,
        friction: 1.0,
        restitution: 0.02,
        events: mass * 70,
      }
    );
    const B = new Builder();
    B.box(-0.28, -0.2, -0.22, 0.28, 0.16, 0.22, {
      tiles: { s: "sack", n: "sack", side: "sack", top: "sack" },
      uv: "cell",
      cell: 9,
    });
    B.box(-0.2, 0.16, -0.14, 0.2, 0.22, 0.14, {
      tile: "sack",
      uv: "cell",
      cell: 9,
    });
    return this.addProp(
      "sack",
      b,
      [c],
      new THREE.Mesh(B.geometry(), this.material({ value: 1 })),
      {
        float: { pts: this.boxPoints(0.28, 0.2, 0.22), k: 0.6, h: 0.4 },
        thudF: mass * 70,
        hp: 1,
        shard: { tile: "sack", n: 4, size: [0.12, 0.08, 0.02], burst: true },
      }
    );
  }
  // a door on a hinge: a revolute joint with limits and a motor that springs it shut
  door(d) {
    const w = d.w - 0.08,
      h = d.h - 0.04,
      t = 0.07,
      yaw = Math.atan2(-d.u[2], d.u[0]);
    const q = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      yaw
    );
    const cy = d.y0 + 0.02 + h / 2;
    const b = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(d.center[0], cy, d.center[2])
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setAngularDamping(1.5)
        .setCanSleep(true)
    );
    const c = this.col(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, t / 2), b, {
      density: 14 / (w * h * t),
      friction: 0.5,
      member: G.PROP,
      // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
      filter: G.CHAR | G.PROP | G.SHARD,
    });
    const hx = d.center[0] - d.u[0] * (d.w / 2 - 0.02),
      hz = d.center[2] - d.u[2] * (d.w / 2 - 0.02);
    const j = this.world.createImpulseJoint(
      RAPIER.JointData.revolute(
        { x: hx, y: cy, z: hz },
        { x: -(d.w / 2 - 0.02), y: 0, z: 0 },
        { x: 0, y: 1, z: 0 }
      ),
      this.fixed,
      b,
      true
    );
    j.setLimits(-1.62, 1.62);
    j.configureMotorPosition(0, 30, 9);
    const B = new Builder();
    B.fadeId = d.fade ?? 0; // it fades with its wall when the camera is past it
    B.box(-w / 2, -h / 2, -t / 2, w / 2, h / 2, t / 2, {
      tiles: { s: "doorLeaf", n: "doorLeaf", side: "wood", bottom: "wood" },
      uv: "cell",
      cell: 9,
      skip: ["top"],
    }); // the leaf is arched: its top corners are see-through
    const p = this.addProp(
      "door",
      b,
      [c],
      new THREE.Mesh(B.geometry(), this.material({ value: 1 }, { fade: true }))
    );
    p.joint = j;
    return p;
  }
  remove(p) {
    for (const c of p.cols) {
      this.byCollider.delete(c.handle);
    }
    this.world.removeRigidBody(p.body);
    if (p.mesh) {
      this.scene.remove(p.mesh);
    }
    this.props.splice(this.props.indexOf(p), 1);
  }

  // a breakable prop shatters into shards of its own material that scatter (away from a blow, if there was one),
  // settle and fade: pots and urns into sherds, pumpkins into chunks, crates into boards, barrels into staves
  breakProp(p, push = null) {
    if (!this.props.includes(p)) {
      return;
    }
    const tr = p.body.translation(),
      lv = p.body.linvel(),
      sh = p.shard ?? { tile: "clay", n: 10, size: [0.065, 0.055, 0.012] };
    this.remove(p);
    this.shardGeos ??= {};
    const key = sh.tile + sh.size.join(",");
    if (!this.shardGeos[key]) {
      const [hx, hy, hz] = sh.size,
        B = new Builder();
      B.box(-hx, -hy, -hz, hx, hy, hz, { tile: sh.tile, uv: "cell", cell: 5 });
      this.shardGeos[key] = B.geometry();
    }
    this.shardMat ??= this.material({ value: 1 });
    const px = push ? push.x : 0,
      pz = push ? push.z : 0;
    for (let k = 0; k < sh.n; k += 1) {
      const a = (k / sh.n) * Math.PI * 2 + Math.random() * 0.4,
        hy = (k % 3) * 0.17 - 0.15;
      const b = this.body(
        tr.x + Math.cos(a) * 0.17,
        tr.y + hy,
        tr.z + Math.sin(a) * 0.17,
        { lin: 0.2, ang: 0.4, rotY: -a + Math.PI / 2 }
      );
      const [hx, hyy, hz] = sh.size;
      const c = this.col(RAPIER.ColliderDesc.cuboid(hx, hyy, hz), b, {
        density: 400,
        friction: 0.8,
        restitution: 0.2,
        member: G.SHARD,
        // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
        filter: G.STATIC | G.PROP | G.PLANK,
      });
      const s = 2.2 + Math.random() * 1.8;
      b.setLinvel(
        {
          x: lv.x * 0.6 + Math.cos(a) * s + px * 3.5,
          y: 2.2 + Math.random() * 2.5,
          z: lv.z * 0.6 + Math.sin(a) * s + pz * 3.5,
        },
        true
      );
      b.setAngvel(
        {
          x: (Math.random() - 0.5) * 20,
          y: (Math.random() - 0.5) * 20,
          z: (Math.random() - 0.5) * 20,
        },
        true
      );
      const m = new THREE.Mesh(this.shardGeos[key], this.shardMat);
      this.scene.add(m);
      this.shards.push({
        body: b,
        mesh: m,
        life: 4 + Math.random() * 1.5,
        col: c,
      });
    }
    if (p.kind === "crate" || p.kind === "barrel" || p.kind === "stool") {
      this.sfx?.splinter();
    } else if (p.kind === "pumpkin") {
      this.sfx?.squelch();
    } else if (p.kind === "sack") {
      this.sfx?.thud(0.5);
    } else {
      this.sfx?.crash();
    }
    this.onBreak?.(tr, p.kind);
  }
  breakPot(p) {
    this.breakProp(p);
  }

  // ---------- joints: a rope bridge, hanging signs, a moored boat ----------
  bridge(a, b, { n = 7, width = 1.15, slack = 1.04 } = {}) {
    const A = new THREE.Vector3(...a),
      Bv = new THREE.Vector3(...b),
      span = A.distanceTo(Bv),
      dir = Bv.clone().sub(A).normalize();
    const seg = (span * slack) / n,
      zz = (width / 2) * 0.92,
      sag = Math.sqrt((3 * span * (span * slack - span)) / 8);
    const yaw = Math.atan2(-dir.z, dir.x),
      q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        yaw
      );
    const Bp = new Builder();
    Bp.box(-seg * 0.46, -0.035, -width / 2, seg * 0.46, 0.035, width / 2, {
      tiles: { top: "planks", bottom: "wood", side: "wood" },
      uv: "world",
      scale: 1.2,
    });
    const geo = Bp.geometry(),
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      planks = [];
    for (let i = 0; i < n; i += 1) {
      const t = (i + 0.5) / n,
        p = A.clone().lerp(Bv, t);
      p.y -= 4 * sag * t * (1 - t);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(p.x, p.y, p.z)
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
          .setLinearDamping(0.3)
          .setAngularDamping(1.2)
      );
      const c = this.col(
        RAPIER.ColliderDesc.cuboid(seg * 0.48, 0.035, width / 2),
        body,
        {
          density: 4 / (seg * 0.07 * width),
          friction: 0.9,
          member: G.PLANK,
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          filter: G.CHAR | G.PROP | G.SHARD,
        }
      );
      const m = new THREE.Mesh(geo, this.material({ value: 1 }));
      planks.push(this.addProp("plank", body, [c], m));
    }
    const J = (b1, a1, b2, a2) =>
      this.world.createImpulseJoint(
        RAPIER.JointData.spherical(a1, a2),
        b1,
        b2,
        true
      );
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    const ends = [];
    for (const s of [-1, 1]) {
      const side = new THREE.Vector3(0, 0, s * zz).applyQuaternion(q);
      const wa = A.clone().add(side),
        wb = Bv.clone().add(side);
      ends.push(wa, wb);
      J(this.fixed, { x: wa.x, y: wa.y, z: wa.z }, planks[0].body, {
        x: -seg / 2,
        y: 0,
        z: s * zz,
      });
      for (let i = 0; i < n - 1; i += 1) {
        J(planks[i].body, { x: seg / 2, y: 0, z: s * zz }, planks[i + 1].body, {
          x: -seg / 2,
          y: 0,
          z: s * zz,
        });
      }
      J(this.fixed, { x: wb.x, y: wb.y, z: wb.z }, planks[n - 1].body, {
        x: seg / 2,
        y: 0,
        z: s * zz,
      });
    }
    // posts at the four corners, and rope: deck edges, hand rails and the hangers between them
    const Bk = new Builder();
    for (const e of ends) {
      Bk.box(
        e.x - 0.07,
        e.y - 0.6,
        e.z - 0.07,
        e.x + 0.07,
        e.y + 1.0,
        e.z + 0.07,
        { tile: "wood" }
      );
      this.staticCol(
        RAPIER.ColliderDesc.cuboid(0.07, 0.8, 0.07).setTranslation(
          e.x,
          e.y + 0.2,
          e.z
        )
      );
    }
    const pm = new THREE.Mesh(Bk.geometry(), this.material({ value: 1 }));
    this.scene.add(pm);
    const rope = this.rope(64);
    this.lines.push(() => {
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      const pts = [];
      for (const s of [-1, 1]) {
        const ea = ends[s < 0 ? 0 : 2],
          eb = ends[s < 0 ? 1 : 3];
        const edge = [ea],
          rail = [ea.clone().setY(ea.y + 0.95)];
        for (const p of planks) {
          const tr = p.body.translation(),
            r = p.body.rotation();
          const e = rot(r, [0, 0.03, s * zz])
            .clone()
            .add(new THREE.Vector3(tr.x, tr.y, tr.z));
          edge.push(e);
          rail.push(
            e
              .clone()
              .setY(
                e.y +
                  0.85 +
                  0.12 *
                    (1 - Math.abs(planks.indexOf(p) / (n - 1) - 0.5) * 2) *
                    0
              )
          );
        }
        edge.push(eb);
        rail.push(eb.clone().setY(eb.y + 0.95));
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
  rope(max) {
    const g = new THREE.BufferGeometry(),
      P = new Float32Array(max * 2 * 3);
    g.setAttribute("position", new THREE.BufferAttribute(P, 3));
    g.setAttribute(
      "normal",
      new THREE.BufferAttribute(new Float32Array(P.length), 3)
    );
    g.setAttribute(
      "uv",
      new THREE.BufferAttribute(new Float32Array(max * 2 * 2), 2)
    );
    const l = new THREE.LineSegments(g, mat({ color: "#6a4a26", unlit: true }));
    l.frustumCulled = false;
    this.scene.add(l);
    return {
      set: (pts) => {
        const n = Math.min(pts.length, max * 2);
        for (let i = 0; i < n; i += 1) {
          P[i * 3] = pts[i].x;
          P[i * 3 + 1] = pts[i].y;
          P[i * 3 + 2] = pts[i].z;
        }
        g.setDrawRange(0, n);
        g.attributes.position.needsUpdate = true;
      },
    };
  }
  // a sign hanging from a hinge (axis along x: it faces +-z and swings toward and away)
  sign(pivot, tile, { w = 0.75, h = 0.6 } = {}) {
    const [x, y, z] = pivot,
      cy = y - h / 2 - 0.06;
    const b = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, cy, z)
        .setAngularDamping(0.25)
        .setLinearDamping(0.1)
    );
    const c = this.col(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, 0.03), b, {
      density: 3 / (w * h * 0.06),
      friction: 0.6,
    });
    this.world.createImpulseJoint(
      RAPIER.JointData.revolute(
        { x, y, z },
        { x: 0, y: h / 2 + 0.06, z: 0 },
        { x: 1, y: 0, z: 0 }
      ),
      this.fixed,
      b,
      true
    );
    const B = new Builder();
    B.box(-w / 2, -h / 2, -0.03, w / 2, h / 2, 0.03, {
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
    const m = new THREE.Mesh(B.geometry(), this.material({ value: 1 }));
    const p = this.addProp("sign", b, [c], m);
    const chain = this.rope(2);
    this.lines.push(() => {
      const tr = b.translation(),
        r = b.rotation(),
        // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
        pts = [];
      for (const s of [-1, 1]) {
        const top = rot(r, [s * w * 0.4, h / 2, 0])
          .clone()
          .add(new THREE.Vector3(tr.x, tr.y, tr.z));
        pts.push(new THREE.Vector3(x + s * w * 0.4, y, z), top);
      }
      chain.set(pts);
    });
    return p;
  }
  boat(geo, pos, moor) {
    const b = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos[0], pos[1], pos[2])
        .setLinearDamping(0.4)
        .setAngularDamping(0.8)
        .setCanSleep(false)
    );
    const o = { friction: 0.8 };
    const cols = [
      this.col(
        RAPIER.ColliderDesc.cuboid(0.3, 0.14, 2.0).setTranslation(0, -0.12, 0),
        b,
        { ...o, density: 260 }
      ), // keel: heavy and low
      this.col(
        RAPIER.ColliderDesc.cuboid(0.76, 0.06, 2.0).setTranslation(0, 0.3, 0),
        b,
        { ...o, density: 60 }
      ), // floor
      this.col(
        RAPIER.ColliderDesc.cuboid(0.07, 0.3, 2.1).setTranslation(
          -0.86,
          0.55,
          0
        ),
        b,
        { ...o, density: 60 }
      ),
      this.col(
        RAPIER.ColliderDesc.cuboid(0.07, 0.3, 2.1).setTranslation(
          0.86,
          0.55,
          0
        ),
        b,
        { ...o, density: 60 }
      ),
      this.col(
        RAPIER.ColliderDesc.cuboid(0.7, 0.3, 0.07).setTranslation(0, 0.55, 2.3),
        b,
        { ...o, density: 60 }
      ),
      this.col(
        RAPIER.ColliderDesc.cuboid(0.7, 0.3, 0.07).setTranslation(
          0,
          0.55,
          -2.2
        ),
        b,
        { ...o, density: 60 }
      ),
    ];
    const m = new THREE.Mesh(
      geo,
      mat({ map: this.atlas, tiled: true, amb: 0.4, sunK: { value: 1 } })
    );
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    const pts = [];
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
    const p = this.addProp("boat", b, cols, m, {
      float: { pts, k: 2.6, h: 0.5 },
      lin: 0.4,
      ang: 0.8,
    });
    // mooring ropes to the dock
    const rp = this.rope(moor.length);
    for (const [post, local, L] of moor) {
      this.world.createImpulseJoint(
        RAPIER.JointData.rope(
          L,
          { x: post[0], y: post[1], z: post[2] },
          { x: local[0], y: local[1], z: local[2] }
        ),
        this.fixed,
        b,
        true
      );
    }
    this.lines.push(() => {
      const tr = b.translation(),
        r = b.rotation();
      rp.set(
        moor.flatMap(([post, local]) => [
          new THREE.Vector3(...post),
          rot(r, local)
            .clone()
            .add(new THREE.Vector3(tr.x, tr.y, tr.z)),
        ])
      );
    });
    return p;
  }

  // ---------- each step ----------
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  step(dt, t) {
    this.t = t;
    this.frame += 1;
    // buoyancy: push up at each sample point under the waves, in proportion to how deep it is; water drag
    for (const p of this.props) {
      const f = p.float;
      if (!f) {
        continue;
      }
      const b = p.body,
        tr = b.translation();
      if (tr.y > 2.5 || (b.isSleeping() && tr.y > 0.8)) {
        if (p.wet) {
          b.setLinearDamping(p.lin);
          b.setAngularDamping(p.ang);
          p.wet = false;
        }
        continue;
      }
      const r = b.rotation(),
        per = (f.k * b.mass() * GRAVITY) / f.pts.length;
      let sub = 0;
      for (const pt of f.pts) {
        const w = rot(r, pt);
        const wx = w.x + tr.x,
          wy = w.y + tr.y,
          wz = w.z + tr.z;
        const depth = waveY(wx, wz, t) - wy;
        if (depth > 0) {
          b.applyImpulseAtPoint(
            { x: 0, y: per * Math.min(1, (depth / f.h) * 2) * dt, z: 0 },
            { x: wx, y: wy, z: wz },
            true
          );
          sub += 1;
        }
      }
      const wet = sub > 0;
      if (wet !== p.wet) {
        b.setLinearDamping(wet ? 1.1 : p.lin);
        b.setAngularDamping(wet ? 1.4 : p.ang);
        if (wet && b.linvel().y < -2.5) {
          this.sfx?.plop(Math.min(1, -b.linvel().y / 8));
          this.onSplash?.(tr);
        }
        p.wet = wet;
      }
    }
    this.world.step(this.events);
    // knocks and breakages
    const breaks = new Set();
    this.events.drainContactForceEvents((e) => {
      const f = e.totalForceMagnitude();
      for (const h of [e.collider1(), e.collider2()]) {
        const p = this.byCollider.get(h);
        if (!p) {
          continue;
        }
        if (p.breakF) {
          if (f > p.breakF) {
            breaks.add(p);
          }
        } else if (f > p.thudF && t - p.lastThud > 0.25) {
          p.lastThud = t;
          this.sfx?.thud(Math.min(1, f / (p.thudF * 5)), p.kind);
        }
      }
    });
    for (const p of breaks) {
      this.breakProp(p);
    }
    // things that fell out of the world
    for (let i = this.props.length - 1; i >= 0; i -= 1) {
      const p = this.props[i];
      if (p.body.translation().y < -12) {
        this.remove(p);
      }
    }
    // shards fade
    for (let i = this.shards.length - 1; i >= 0; i -= 1) {
      const s = this.shards[i];
      s.life -= dt;
      const tr = s.body.translation(),
        r = s.body.rotation();
      s.mesh.position.set(tr.x, tr.y, tr.z);
      s.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      s.mesh.scale.setScalar(Math.min(1, s.life));
      if (s.life <= 0) {
        this.world.removeRigidBody(s.body);
        this.scene.remove(s.mesh);
        this.shards.splice(i, 1);
      }
    }
    this.sync();
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  syncOne(p) {
    const tr = p.body.translation(),
      r = p.body.rotation();
    p.mesh.position.set(tr.x, tr.y, tr.z);
    p.mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }
  sync() {
    const check = this.frame % 8 === 0;
    for (const p of this.props) {
      if (!p.mesh) {
        continue;
      }
      const asleep = p.body.isSleeping();
      if (!asleep) {
        this.syncOne(p);
      }
      if (p.sunK && ((check && !asleep) || p.sunT === null)) {
        const tr = p.body.translation();
        p.sunT = this.W.sunlit([tr.x, tr.y + 0.35, tr.z]) ? 1 : 0.15;
      }
      if (p.sunK) {
        p.sunK.value += ((p.sunT ?? 1) - p.sunK.value) * 0.2;
      }
    }
    for (const f of this.lines) {
      f();
    }
  }
}
