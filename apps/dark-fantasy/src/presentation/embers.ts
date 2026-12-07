// life embers: dropped by the dead and now and then by smashed pots and urns; each gives back three. Come near
// and one comes to you, the way a gem flies to a little dragon (you can take them at full health too)
import type { Feedback } from "@df/runtime/fx/feedback.ts";
import type { createFx } from "@df/runtime/fx/particles.ts";
import { mat } from "@df/render/material/material.ts";
import * as THREE from "three";
import type { Player } from "../actors/player/player.ts";
import type { GameState } from "../shell/types.ts";
import type { Sfx } from "./sfx.ts";

type Fx = ReturnType<typeof createFx>["fx"];
interface Ember {
  g: THREE.Group;
  base: THREE.Vector3;
  t: number;
  /** set once the ember has started flying to the knight */
  pull?: { t: number; p: THREE.Vector3; v: THREE.Vector3 };
}

export interface EmberDeps {
  scene: THREE.Scene;
  fx: Fx;
  sfx: Sfx;
  feedback: Feedback;
  state: GameState;
}

export function createEmbers({ scene, fx, sfx, feedback, state }: EmberDeps) {
  const EMBER_GEO = (() => {
    const geo = new THREE.OctahedronGeometry(0.26, 0)
      .scale(1, 1.35, 1)
      .toNonIndexed();
    geo.computeVertexNormals();
    return geo;
  })();
  const embers: Ember[] = [];
  function spawnEmber(pos: THREE.Vector3Like) {
    const ember = new THREE.Group();
    ember.add(
      new THREE.Mesh(
        EMBER_GEO,
        mat({ color: "#ff3048", amb: 0.9, intensity: 1.35 })
      )
    );
    const halo = new THREE.Mesh(
      EMBER_GEO,
      mat({
        color: "#ff6070",
        mode: "unlit",
        blend: "add",
        intensity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    halo.scale.setScalar(1.9);
    halo.renderOrder = 3;
    ember.add(halo);
    scene.add(ember);
    embers.push({
      g: ember,
      base: new THREE.Vector3(pos.x, pos.y + 0.75, pos.z),
      t: 0,
    });
  }
  function updateEmbers(dt: number, player: Player) {
    // life embers bob and turn. Come within 4.5 m and one pops up, curls round in an arc toward you, gathers speed and
    // shrinks into you with a burst of sparks and a chime (taken at full health too)
    const chest = new THREE.Vector3(
      player.pos.x,
      player.pos.y + 1.0,
      player.pos.z
    );
    for (let i = embers.length - 1; i >= 0; i -= 1) {
      updateEmber(embers[i], i, dt, chest, player);
    }
  }
  function updateEmber(
    ember: Ember,
    i: number,
    dt: number,
    chest: THREE.Vector3,
    player: Player
  ) {
    ember.t += dt;
    if (ember.pull) {
      pullEmber(ember, ember.pull, i, dt, chest, player);
    } else {
      idleEmber(ember, i, dt, chest, player);
    }
  }
  // bobbing where it fell, until the knight comes near and it starts to fly
  function idleEmber(
    ember: Ember,
    i: number,
    dt: number,
    chest: THREE.Vector3,
    player: Player
  ) {
    ember.g.position.set(
      ember.base.x,
      ember.base.y + Math.sin(state.t * 3 + i) * 0.12,
      ember.base.z
    );
    ember.g.rotation.y += dt * 2.4;
    ember.g.visible = ember.t < 26 || Math.floor(ember.t * 8) % 2 === 0;
    if (
      ember.t > 0.5 &&
      player.downedT <= 0 &&
      state.mode === "play" &&
      ember.g.position.distanceTo(chest) < 4.5
    ) {
      const toChest = chest.clone().sub(ember.g.position).setY(0).normalize(),
        side = new THREE.Vector3(-toChest.z, 0, toChest.x).multiplyScalar(
          Math.random() < 0.5 ? -3.2 : 3.2
        );
      ember.pull = {
        t: 0,
        p: ember.g.position.clone(),
        v: side
          .add(new THREE.Vector3(0, 4.8, 0))
          .addScaledVector(toChest, -1.2),
      };
      sfx.emberPull();
    } else if (ember.t > 30) {
      scene.remove(ember.g);
      embers.splice(i, 1);
    }
  }
  // flying to the knight: pulled harder and harder, then taken
  function pullEmber(
    ember: Ember,
    pull: NonNullable<Ember["pull"]>,
    i: number,
    dt: number,
    chest: THREE.Vector3,
    player: Player
  ) {
    pull.t += dt;
    const toChest = chest.clone().sub(pull.p),
      dist = toChest.length();
    pull.v.addScaledVector(
      toChest.multiplyScalar(1 / Math.max(dist, 0.01)),
      (26 + pull.t * 110) * dt
    ); // pulled harder and harder
    pull.v.multiplyScalar(Math.exp(-1.6 * dt));
    pull.p.addScaledVector(pull.v, dt);
    ember.g.position.copy(pull.p);
    ember.g.rotation.y += dt * 16;
    ember.g.visible = true;
    ember.g.scale.setScalar(Math.max(0.3, Math.min(1, dist / 1.6)));
    if (Math.random() < 0.7) {
      fx(pull.p.clone(), Math.random() < 0.5 ? "#ff7a90" : "#ffd070", 1, {
        speed: 0.4,
        up: 0.4,
        size: 0.07,
        life: 0.35,
        grav: -1,
      });
    }
    if (dist < 0.5 || pull.t > 2.2) {
      player.hp = Math.min(player.maxHp, player.hp + 3);
      feedback.flash("heal", 1);
      feedback.flash("hurt", 0);
      sfx.heal();
      fx(chest.clone(), "#ff6a80", 14, {
        speed: 2.6,
        up: 1.6,
        size: 0.1,
        life: 0.5,
        grav: 0,
      });
      fx(chest.clone(), "#ffe090", 10, {
        speed: 1.6,
        up: 2.8,
        size: 0.08,
        life: 0.7,
        grav: -2,
      });
      scene.remove(ember.g);
      embers.splice(i, 1);
    }
  }
  return { spawn: spawnEmber, update: updateEmbers };
}
