// Skulls (the collectables): the bone-white skulls of the lost, eyes glowing, a ghostly halo. A soft
// beam of light stands over each one, bright at the bottom and fading out 14 m up. Free all fifteen and
// the finale begins; lose the knight and the freed skulls return to their resting places.

import type { RigidBody } from "@dimforge/rapier3d-compat";
import { mat } from "@df/render/material/material.ts";
import type { World } from "@df/sim/world.ts";
import type { Feedback } from "@df/runtime/fx/feedback.ts";
import { blobShadow } from "@df/runtime/fx/shadow.ts";
import * as THREE from "three";
import type { Player } from "../player/player.ts";
import type { Sfx } from "../../presentation/sfx.ts";

/** The slice of game state the skulls read and write. */
export interface SkullGameStatus {
  t: number;
  gems: number;
}

export type GemFollow = {
  body: Pick<RigidBody, "translation" | "rotation">;
  local: THREE.Vector3;
} | null;

export interface Gem {
  mesh: THREE.Group;
  beam: THREE.Mesh;
  shadow: THREE.Object3D;
  base: THREE.Vector3;
  got: boolean;
  i: number;
  follow: GemFollow;
}

/** Everything in main.ts the skulls need, passed in explicitly. */
export interface SkullDeps {
  scene: THREE.Scene;
  world: World;
  level: { gemSpots: THREE.Vector3[]; atlas: Parameters<typeof blobShadow>[0] };
  sfx: Sfx;
  feedback: Feedback;
  gemGeo: THREE.BufferGeometry;
  burst: (pos: THREE.Vector3, color: string) => void;
  /** called when the last skull is freed (starts the finale) */
  onAllGems: () => void;
}

export function createSkulls(deps: SkullDeps) {
  const { scene, world, level, sfx } = deps;

  const GEM_COLS = ["#8affd8", "#7ae0ff", "#b8ffc8", "#c8f0ff", "#9ab8ff"];
  const SKULL = (() => {
    const flat = (geo: THREE.IcosahedronGeometry | THREE.BoxGeometry) => {
      const nonIndexed = geo.toNonIndexed();
      nonIndexed.computeVertexNormals();
      return nonIndexed;
    };
    return {
      cranium: flat(
        new THREE.IcosahedronGeometry(0.3, 0)
          .scale(1, 0.9, 1.1)
          .translate(0, 0.07, -0.03)
      ),
      face: flat(
        new THREE.BoxGeometry(0.36, 0.2, 0.26).translate(0, -0.1, 0.1)
      ),
      jaw: flat(
        new THREE.BoxGeometry(0.28, 0.1, 0.22).translate(0, -0.24, 0.1)
      ),
      socket: new THREE.BoxGeometry(0.13, 0.11, 0.03),
      eye: new THREE.BoxGeometry(0.06, 0.05, 0.03),
      nose: new THREE.BoxGeometry(0.06, 0.08, 0.03),
      teeth: new THREE.BoxGeometry(0.22, 0.045, 0.03),
      halo: flat(new THREE.IcosahedronGeometry(0.42, 0)),
    };
  })();
  const BONE = mat({ color: "#f2e8cc", amb: 0.85, intensity: 1.15 }),
    SOCKET = mat({ color: "#1a1420", mode: "unlit" });

  // a soft beam of light standing over each skull, bright at the bottom and fading out 14 m up (added on, B + F)
  const BEAM_GEO = (() => {
    const geo = new THREE.CylinderGeometry(
        0.14,
        0.28,
        14,
        6,
        4,
        true
      ).translate(0, 7, 0),
      pos = geo.attributes.position,
      colors: number[] = [];
    for (let i = 0; i < pos.count; i += 1) {
      const fade = (1 - pos.getY(i) / 14) ** 1.6;
      colors.push(fade, fade, fade);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return geo;
  })();

  function makeSkull(col: string) {
    const group = new THREE.Group(),
      at2 = (
        mesh: THREE.Object3D<THREE.Object3DEventMap>,
        x: number,
        y: number,
        z: number
      ) => {
        mesh.position.set(x, y, z);
        group.add(mesh);
        return mesh;
      };
    at2(new THREE.Mesh(SKULL.cranium, BONE), 0, 0, 0);
    at2(new THREE.Mesh(SKULL.face, BONE), 0, 0, 0);
    at2(new THREE.Mesh(SKULL.jaw, BONE), 0, 0, 0);
    const glow = mat({ color: col, mode: "unlit", intensity: 1.2 });
    for (const side of [-1, 1]) {
      at2(new THREE.Mesh(SKULL.socket, SOCKET), side * 0.085, -0.03, 0.232);
      at2(new THREE.Mesh(SKULL.eye, glow), side * 0.085, -0.03, 0.245);
    }
    at2(new THREE.Mesh(SKULL.nose, SOCKET), 0, -0.11, 0.235);
    at2(
      new THREE.Mesh(SKULL.teeth, mat({ color: "#d8ccb0", mode: "unlit" })),
      0,
      -0.2,
      0.215
    );
    const halo = at2(
      new THREE.Mesh(
        SKULL.halo,
        mat({
          color: col,
          mode: "unlit",
          blend: "add",
          intensity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      ),
      0,
      0,
      0
    );
    halo.renderOrder = 3;
    group.scale.setScalar(1.6);
    group.userData = { halo, glow };
    return group;
  }

  const gems: Gem[] = level.gemSpots.map((pos, i) => {
    const col = GEM_COLS[i % GEM_COLS.length],
      skull = makeSkull(col);
    skull.position.copy(pos);
    skull.rotation.y = i * 1.3;
    scene.add(skull);
    const beam = new THREE.Mesh(
      BEAM_GEO,
      mat({
        color: col,
        mode: "prelit",
        blend: "add",
        intensity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.set(pos.x, pos.y - 0.6, pos.z);
    beam.renderOrder = 3;
    scene.add(beam);
    const shadow = blobShadow(level.atlas);
    shadow.scale.setScalar(0.55);
    scene.add(shadow);
    const groundY = world.ground(pos.x, pos.z, pos.y - 0.3, 0.05).y;
    shadow.position.set(pos.x, groundY + 0.03, pos.z);
    return {
      mesh: skull,
      beam,
      shadow,
      base: pos.clone(),
      got: false as boolean,
      i,
      follow: null as GemFollow,
    };
  });
  let gotCount = 0;

  function updateGem(
    gem: Gem,
    dt: number,
    playing: boolean,
    state: SkullGameStatus,
    player: Player
  ) {
    if (gem.got) {
      return;
    }
    gem.mesh.rotation.y += dt * 1.1;
    gem.mesh.rotation.z = Math.sin(state.t * 1.7 + gem.i) * 0.12;
    {
      const pulse = 0.5 + 0.5 * Math.sin(state.t * 3 + gem.i);
      gem.mesh.userData.halo.scale.setScalar(1 + 0.25 * pulse);
      gem.mesh.userData.halo.material.setColor(
        GEM_COLS[gem.i % GEM_COLS.length],
        0.12 + 0.12 * pulse
      );
    }
    if (gem.follow) {
      gem.beam.position.set(gem.base.x, gem.base.y - 0.6, gem.base.z);
    }
    if (gem.follow) {
      const bodyPos = gem.follow.body.translation(),
        bodyRot = gem.follow.body.rotation();
      gem.base
        .copy(gem.follow.local)
        .applyQuaternion(
          new THREE.Quaternion(bodyRot.x, bodyRot.y, bodyRot.z, bodyRot.w)
        )
        .add(new THREE.Vector3(bodyPos.x, bodyPos.y, bodyPos.z));
      gem.mesh.position.x = gem.base.x;
      gem.mesh.position.z = gem.base.z;
      gem.shadow.visible = false;
    }
    gem.mesh.position.y = gem.base.y + Math.sin(state.t * 2.2 + gem.i) * 0.1;
    const dx = gem.base.x - player.pos.x,
      dy = gem.base.y - (player.pos.y + 0.9),
      dz = gem.base.z - player.pos.z;
    if (playing && dx * dx + dy * dy + dz * dz < 1.05) {
      gem.got = true;
      scene.remove(gem.mesh);
      scene.remove(gem.shadow);
      scene.remove(gem.beam);
      deps.burst(gem.base, GEM_COLS[gem.i % GEM_COLS.length]);
      gotCount += 1;
      state.gems = gotCount;
      sfx.gem(gotCount);
      deps.feedback.flash("pickup");
      player.hp = Math.min(player.maxHp, player.hp + 2); // a freed soul mends you a little
      player.hero.anim?.cheer();
      if (player.grounded) {
        player.vel.y = Math.max(player.vel.y, 3.2);
      }
      if (gotCount === gems.length) {
        deps.onAllGems();
      }
    }
  }

  function update(
    dt: number,
    playing: boolean,
    state: SkullGameStatus,
    player: Player
  ) {
    for (const gem of gems) {
      updateGem(gem, dt, playing, state, player);
    }
  }

  // the freed skulls return to their resting places (the knight fell)
  function returnSkulls(state: Pick<SkullGameStatus, "gems">) {
    let returned = 0;
    for (const gem of gems) {
      if (gem.got) {
        gem.got = false;
        scene.add(gem.mesh);
        scene.add(gem.beam);
        scene.add(gem.shadow);
        returned += 1;
      }
    }
    gotCount = 0;
    state.gems = 0;
    return returned;
  }

  return { gems, GEM_COLS, update, returnSkulls };
}
