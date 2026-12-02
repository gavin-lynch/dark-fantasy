// Trees you can fell. Each tree in the valley is its own little mesh (trunk and crown), lit by the same bake as the
// level, with a collider. Swing at one and it shudders, spitting wood chips and leaves; three hits (the overhead
// chop counts double) and it creaks, leans and topples away from you, gathering speed like a falling pole. It lands
// with a thud and a shower of leaves, and breaks into logs: real rolling, floating physics props you can push about.
// A stump stays.
import * as THREE from "three";
import { mat } from "./ps1.ts";
import { Builder, bake } from "./level.ts";
import { RAPIER } from "./physics.ts";

const SHAPE = {
  //       height, trunk radius, logs (count, length, radius)
  tree: { h: 2.9, r: 0.24, logs: [2, 1.05, 0.2] },
  pine: { h: 5.2, r: 0.26, logs: [3, 1.3, 0.22] },
  dead: { h: 4.2, r: 0.2, logs: [2, 1.2, 0.16] },
};

export class Trees {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  cardMat: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  events: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  list: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  phys: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  scene: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  sfx: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  trunkMat: any;

  constructor(scene, level, phys, sfx) {
    this.scene = scene;
    this.phys = phys;
    this.sfx = sfx;
    this.list = [];
    this.events = [];
    const W = level.world,
      // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
      atlas = level.atlas;
    this.trunkMat = mat({ map: atlas, tiled: true, mode: "prelit" });
    this.cardMat = mat({
      map: atlas,
      tiled: true,
      mode: "prelit",
      side: THREE.DoubleSide,
    });
    let seed = 1;
    const rnd = () => {
      // biome-ignore lint/suspicious/noAssignInExpressions: pre-existing game code; clean up incrementally
      const v = Math.sin(((seed += 1) - 1) * 91.17) * 43_758.5;
      return v - Math.floor(v);
    };
    for (const t of level.trees) {
      // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
      const s = t.s,
        S = SHAPE[t.variant],
        g = W.H(t.x, t.z) - (t.variant === "tree" ? 0.1 : 0.15),
        a0 = rnd() * Math.PI;
      const B = new Builder(),
        BD = new Builder();
      // built where it stands (so the bake lights it right), then moved so it pivots at its foot
      if (t.variant === "tree") {
        B.prism(t.x, t.z, g, g + 2.6 * s, 0.24 * s, 0.12 * s, 6, {
          tile: "bark",
          top: false,
          uRep: 1,
          vRep: 1.2,
        });
        BD.cards(t.x, g + 1.6 * s, t.z, 3.8 * s, 3.6 * s, "leaves", {
          n: 3,
          a0,
        });
      } else if (t.variant === "pine") {
        BD.cards(t.x, g, t.z, 3.0 * s, 5.6 * s, "pine", { n: 3, a0 });
      } else {
        BD.cards(t.x, g, t.z, 4.2 * s, 5.4 * s, "deadTree", { n: 2, a0 });
      }
      const group = new THREE.Group();
      group.position.set(t.x, g, t.z);
      for (const [b, m] of [
        [B, this.trunkMat],
        [BD, this.cardMat],
      ]) {
        if (!b.p.length) {
          continue;
        }
        const geo = b.geometry({ colors: bake(b, W) });
        geo.translate(-t.x, -g, -t.z);
        group.add(new THREE.Mesh(geo, m));
      }
      scene.add(group);
      const col = phys.staticCol(
        RAPIER.ColliderDesc.cylinder(1.5 * s, 0.3 * s).setTranslation(
          t.x,
          g + 1.5 * s,
          t.z
        )
      );
      this.list.push({
        ...t,
        tree: true,
        kind: "tree",
        K: { rad: 0.3 * s },
        pos: new THREE.Vector3(t.x, g, t.z),
        g,
        group,
        col,
        hp: 3,
        wob: 0,
        wobAxis: new THREE.Vector3(1, 0, 0),
        state: "up",
        h: S.h * s,
      });
    }
  }
  // what the sword can hit
  targets() {
    return this.list.filter((t) => t.state === "up");
  }
  // a hit from the knight's side `dir` (x, z): it shudders; at no strength left, it falls away from him
  hit(t, dir, _power, dmg) {
    if (t.state !== "up") {
      return false;
    }
    t.hp -= dmg;
    t.wob = 1;
    t.wobAxis.set(dir.z, 0, -dir.x).normalize();
    const p = t.pos
      .clone()
      .add(new THREE.Vector3(-dir.x * 0.3, 1.0, -dir.z * 0.3));
    this.events.push(
      { chips: p },
      { leaves: t.pos.clone().add(new THREE.Vector3(0, t.h * 0.7, 0)), n: 5 }
    );
    this.sfx?.chop();
    if (t.hp <= 0) {
      this.fell(t, dir);
    }
    return t.hp <= 0;
  }
  fell(t, dir) {
    t.state = "falling";
    t.ang = 0.06;
    t.angV = 0.35;
    t.dir = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    t.axis = new THREE.Vector3(t.dir.z, 0, -t.dir.x); // tips over toward dir
    this.phys.world.removeCollider(t.col, false);
    this.sfx?.timber();
    // the stump
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    const s = t.s,
      r = (t.variant === "tree" ? 0.25 : 0.24) * s,
      B = new Builder();
    B.prism(0, 0, -0.2, 0.42, r * 1.15, r, 7, {
      tile: "bark",
      capTile: "wood",
      uRep: 1,
      vRep: 0.3,
    });
    const stump = new THREE.Mesh(
      B.geometry({ colors: new Float32Array(B.p.length).fill(0.85) }),
      this.trunkMat
    );
    stump.position.copy(t.pos);
    this.scene.add(stump);
    this.phys.staticCol(
      RAPIER.ColliderDesc.cylinder(0.31, r * 1.1).setTranslation(
        t.pos.x,
        t.pos.y + 0.11,
        t.pos.z
      )
    );
  }
  update(dt) {
    const q = new THREE.Quaternion();
    for (const t of this.list) {
      if (t.state === "up") {
        if (t.wob > 0) {
          t.wob = Math.max(0, t.wob - dt * 2.2);
          t.group.quaternion.setFromAxisAngle(
            t.wobAxis,
            Math.sin(t.wob * 22) * 0.07 * t.wob
          );
        }
        continue;
      }
      if (t.state !== "falling") {
        continue;
      }
      // a falling pole: the further it leans, the harder it goes
      t.angV += ((1.5 * 9.8) / t.h) * Math.sin(t.ang) * dt;
      t.ang += t.angV * dt;
      const stop = Math.PI / 2 - 0.08;
      if (t.ang >= stop) {
        t.ang = stop;
        t.angV = -Math.abs(t.angV) * 0.16;
        if (!t.landed) {
          t.landed = true;
          t.landT = 0;
          const tip = t.pos
            .clone()
            .addScaledVector(t.dir, t.h * 0.85)
            .setY(t.pos.y + 0.3);
          this.events.push({
            fell: tip,
            along: t.pos
              .clone()
              .addScaledVector(t.dir, t.h * 0.45)
              .setY(t.pos.y + 0.4),
            heavy: t.h > 4,
          });
        }
      }
      t.group.quaternion.copy(q.setFromAxisAngle(t.axis, t.ang));
      // biome-ignore lint/suspicious/noAssignInExpressions: pre-existing game code; clean up incrementally
      if (t.landed && (t.landT += dt) > 0.5) {
        this.toLogs(t);
      }
    }
  }
  // the fallen tree breaks into logs along where it lay, and its crown into a shower of leaves
  toLogs(t) {
    t.state = "gone";
    this.scene.remove(t.group);
    const [n, len, r] = SHAPE[t.variant].logs,
      // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
      s = t.s;
    for (let i = 0; i < n; i += 1) {
      const along = 0.5 * s + i * (len * s + 0.12) + (len * s) / 2,
        p = t.pos.clone().addScaledVector(t.dir, along);
      this.phys.log(
        p.x,
        t.pos.y + r * s + 0.25 + i * 0.05,
        p.z,
        len * s,
        r * s,
        t.dir,
        { x: t.dir.x * 0.6, y: 0.8, z: t.dir.z * 0.6 }
      );
    }
    this.events.push({
      leaves: t.pos
        .clone()
        .addScaledVector(t.dir, t.h * 0.7)
        .setY(t.pos.y + 0.8),
      n: 22,
      wide: true,
    });
  }
}
