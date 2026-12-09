// Trees you can fell. Each tree in the valley is its own little mesh (trunk and crown), lit by the same bake as the
// level, with a collider. Swing at one and it shudders, spitting wood chips and leaves; three hits (the overhead
// chop counts double) and it creaks, leans and topples away from you, gathering speed like a falling pole. It lands
// with a thud and a shower of leaves, and breaks into logs: real rolling, floating physics props you can push about.
// A stump stays.

import { decay } from "@df/core/anim/feel.ts";
import type { Props } from "@df/runtime/props/props.ts";
import type { Physics } from "@df/sim/physics.ts";
import { RAPIER } from "@df/sim/rapier.ts";
import type { Mat } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import type { World } from "@df/sim/world.ts";
import * as THREE from "three";
import { bake } from "@df/render/bake/bake.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import { LIGHT, SUN } from "../../content/lights.ts";
import type { Sfx } from "../../presentation/sfx.ts";

const SHAPE = {
  //       height, trunk radius, logs (count, length, radius)
  tree: { h: 2.9, r: 0.24, logs: [2, 1.05, 0.2] as [number, number, number] },
  pine: { h: 5.2, r: 0.26, logs: [3, 1.3, 0.22] as [number, number, number] },
  dead: { h: 4.2, r: 0.2, logs: [2, 1.2, 0.16] as [number, number, number] },
};

type TreeVariant = keyof typeof SHAPE;

export interface TreeEvent {
  chips?: THREE.Vector3;
  leaves?: THREE.Vector3;
  n?: number;
  wide?: boolean;
  fell?: THREE.Vector3;
  along?: THREE.Vector3;
  heavy?: boolean;
}

/** Where a fellable tree stands, as the level data places it. */
export interface TreePlacement {
  variant: string;
  x: number;
  z: number;
  s: number;
}

/** The slice of the built level the trees read. */
export interface TreesLevel {
  world: World;
  atlas: THREE.Texture;
  trees: TreePlacement[];
}

/** The side the knight struck from, in the ground plane. */
export interface HitDir {
  x: number;
  z: number;
}

export interface TreeItem extends TreePlacement {
  tree: true;
  kind: "tree";
  K: { rad: number };
  pos: THREE.Vector3;
  g: number;
  group: THREE.Group;
  col: ReturnType<Physics["staticCol"]>;
  hp: number;
  wob: number;
  wobAxis: THREE.Vector3;
  state: string;
  h: number;
  ang?: number;
  angV?: number;
  dir?: THREE.Vector3;
  axis?: THREE.Vector3;
  landed?: boolean;
  landT?: number;
}

/** A tree once fell() has set it toppling: its lean, its swing and the way it goes over. */
interface FallingTree extends TreeItem {
  ang: number;
  angV: number;
  dir: THREE.Vector3;
  axis: THREE.Vector3;
}

const isFalling = (tree: TreeItem): tree is FallingTree =>
  tree.state === "falling";

export class Trees {
  cardMat: Mat;
  events: TreeEvent[];
  list: TreeItem[];
  phys: Physics;
  props: Props;
  scene: THREE.Scene;
  sfx: Sfx | null;
  trunkMat: Mat;

  constructor(
    scene: THREE.Scene,
    level: TreesLevel,
    props: Props,
    sfx: Sfx | null
  ) {
    const { phys } = props;
    this.scene = scene;
    this.props = props;
    this.phys = phys;
    this.sfx = sfx;
    this.list = [];
    this.events = [];
    const { world, atlas } = level;
    this.trunkMat = mat({ map: atlas, tiled: true, mode: "prelit" });
    this.cardMat = mat({
      map: atlas,
      tiled: true,
      mode: "prelit",
      side: THREE.DoubleSide,
    });
    let seed = 1;
    const rnd = () => {
      seed += 1;
      const v = Math.sin((seed - 1) * 91.17) * 43_758.5;
      return v - Math.floor(v);
    };
    for (const tree of level.trees) {
      const { s: scale } = tree,
        shape = SHAPE[tree.variant as TreeVariant],
        groundY =
          world.H(tree.x, tree.z) - (tree.variant === "tree" ? 0.1 : 0.15),
        cardAngle = rnd() * Math.PI;
      const trunk = new Builder(),
        crown = new Builder();
      // built where it stands (so the bake lights it right), then moved so it pivots at its foot
      if (tree.variant === "tree") {
        trunk.prism(
          tree.x,
          tree.z,
          groundY,
          groundY + 2.6 * scale,
          0.24 * scale,
          0.12 * scale,
          6,
          {
            tile: "bark",
            top: false,
            uRep: 1,
            vRep: 1.2,
          }
        );
        crown.cards(
          tree.x,
          groundY + 1.6 * scale,
          tree.z,
          3.8 * scale,
          3.6 * scale,
          "leaves",
          {
            n: 3,
            a0: cardAngle,
          }
        );
      } else if (tree.variant === "pine") {
        crown.cards(tree.x, groundY, tree.z, 3.0 * scale, 5.6 * scale, "pine", {
          n: 3,
          a0: cardAngle,
        });
      } else {
        crown.cards(
          tree.x,
          groundY,
          tree.z,
          4.2 * scale,
          5.4 * scale,
          "deadTree",
          { n: 2, a0: cardAngle }
        );
      }
      const group = new THREE.Group();
      group.position.set(tree.x, groundY, tree.z);
      for (const [builder, material] of [
        [trunk, this.trunkMat],
        [crown, this.cardMat],
      ] as const) {
        if (!builder.positions.length) {
          continue;
        }
        const geo = builder.geometry({
          colors: bake(builder, world, LIGHT, SUN),
        });
        geo.translate(-tree.x, -groundY, -tree.z);
        group.add(new THREE.Mesh(geo, material));
      }
      scene.add(group);
      const col = phys.staticCol(
        RAPIER.ColliderDesc.cylinder(1.5 * scale, 0.3 * scale).setTranslation(
          tree.x,
          groundY + 1.5 * scale,
          tree.z
        )
      );
      this.list.push({
        ...tree,
        tree: true,
        kind: "tree",
        K: { rad: 0.3 * scale },
        pos: new THREE.Vector3(tree.x, groundY, tree.z),
        g: groundY,
        group,
        col,
        hp: 3,
        wob: 0,
        wobAxis: new THREE.Vector3(1, 0, 0),
        state: "up",
        h: shape.h * scale,
      });
    }
  }
  // what the sword can hit
  targets() {
    return this.list.filter((t) => t.state === "up");
  }
  // a hit from the knight's side `dir` (x, z): it shudders; at no strength left, it falls away from him
  hit(tree: TreeItem, dir: HitDir, _power: number, dmg: number) {
    if (tree.state !== "up") {
      return false;
    }
    tree.hp -= dmg;
    tree.wob = 1;
    tree.wobAxis.set(dir.z, 0, -dir.x).normalize();
    const chipAt = tree.pos
      .clone()
      .add(new THREE.Vector3(-dir.x * 0.3, 1.0, -dir.z * 0.3));
    this.events.push(
      { chips: chipAt },
      {
        leaves: tree.pos.clone().add(new THREE.Vector3(0, tree.h * 0.7, 0)),
        n: 5,
      }
    );
    this.sfx?.chop();
    if (tree.hp <= 0) {
      this.fell(tree, dir);
    }
    return tree.hp <= 0;
  }
  fell(tree: TreeItem, dir: HitDir) {
    tree.state = "falling";
    tree.ang = 0.06;
    tree.angV = 0.35;
    tree.dir = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    tree.axis = new THREE.Vector3(tree.dir.z, 0, -tree.dir.x); // tips over toward dir
    this.phys.world.removeCollider(tree.col, false);
    this.sfx?.timber();
    // the stump
    const { s: scale } = tree,
      radius = (tree.variant === "tree" ? 0.25 : 0.24) * scale,
      builder = new Builder();
    builder.prism(0, 0, -0.2, 0.42, radius * 1.15, radius, 7, {
      tile: "bark",
      capTile: "wood",
      uRep: 1,
      vRep: 0.3,
    });
    const stump = new THREE.Mesh(
      builder.geometry({
        colors: new Float32Array(builder.positions.length).fill(0.85),
      }),
      this.trunkMat
    );
    stump.position.copy(tree.pos);
    this.scene.add(stump);
    this.phys.staticCol(
      RAPIER.ColliderDesc.cylinder(0.31, radius * 1.1).setTranslation(
        tree.pos.x,
        tree.pos.y + 0.11,
        tree.pos.z
      )
    );
  }
  update(dt: number) {
    const quat = new THREE.Quaternion();
    for (const tree of this.list) {
      if (tree.state === "up") {
        if (tree.wob > 0) {
          tree.wob = decay(tree.wob, 2.2, dt);
          tree.group.quaternion.setFromAxisAngle(
            tree.wobAxis,
            Math.sin(tree.wob * 22) * 0.07 * tree.wob
          );
        }
        continue;
      }
      if (!isFalling(tree)) {
        continue;
      }
      // a falling pole: the further it leans, the harder it goes
      tree.angV += ((1.5 * 9.8) / tree.h) * Math.sin(tree.ang) * dt;
      tree.ang += tree.angV * dt;
      const stop = Math.PI / 2 - 0.08;
      if (tree.ang >= stop) {
        tree.ang = stop;
        tree.angV = -Math.abs(tree.angV) * 0.16;
        if (!tree.landed) {
          tree.landed = true;
          tree.landT = 0;
          const tip = tree.pos
            .clone()
            .addScaledVector(tree.dir, tree.h * 0.85)
            .setY(tree.pos.y + 0.3);
          this.events.push({
            fell: tip,
            along: tree.pos
              .clone()
              .addScaledVector(tree.dir, tree.h * 0.45)
              .setY(tree.pos.y + 0.4),
            heavy: tree.h > 4,
          });
        }
      }
      tree.group.quaternion.copy(quat.setFromAxisAngle(tree.axis, tree.ang));
      if (tree.landed) {
        tree.landT = (tree.landT ?? 0) + dt;
        if (tree.landT > 0.5) {
          this.toLogs(tree);
        }
      }
    }
  }
  // the fallen tree breaks into logs along where it lay, and its crown into a shower of leaves
  toLogs(tree: FallingTree) {
    tree.state = "gone";
    this.scene.remove(tree.group);
    const [count, len, radius] = SHAPE[tree.variant as TreeVariant].logs,
      { s: scale } = tree;
    for (let i = 0; i < count; i += 1) {
      const along = 0.5 * scale + i * (len * scale + 0.12) + (len * scale) / 2,
        pos = tree.pos.clone().addScaledVector(tree.dir, along);
      this.props.log(
        pos.x,
        tree.pos.y + radius * scale + 0.25 + i * 0.05,
        pos.z,
        len * scale,
        radius * scale,
        tree.dir,
        { x: tree.dir.x * 0.6, y: 0.8, z: tree.dir.z * 0.6 }
      );
    }
    this.events.push({
      leaves: tree.pos
        .clone()
        .addScaledVector(tree.dir, tree.h * 0.7)
        .setY(tree.pos.y + 0.8),
      n: 22,
      wide: true,
    });
  }
}
