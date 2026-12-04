// Skulls (the collectables): the bone-white skulls of the lost, eyes glowing, a ghostly halo. A soft
// beam of light stands over each one, bright at the bottom and fading out 14 m up. Free all fifteen and
// the finale begins; lose the knight and the freed skulls return to their resting places.
import * as THREE from "three";
import { mat } from "@df/engine/ps1.ts";
import { blobShadow } from "@df/kit/player.ts";
import type { Player } from "@df/kit/player.ts";
import type { Feedback } from "@df/kit/feedback.ts";
import type { World } from "@df/engine/world.ts";
import type { Sfx } from "./sfx.ts";

/** The slice of game state the skulls read and write. */
export interface SkullGameStatus {
  t: number;
  gems: number;
}

export type GemFollow = {
  body: { translation: () => { x: number; y: number; z: number } };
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
    const flat = (g) => {
      const n = g.toNonIndexed();
      n.computeVertexNormals();
      return n;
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
    const g = new THREE.CylinderGeometry(0.14, 0.28, 14, 6, 4, true).translate(
        0,
        7,
        0
      ),
      pos = g.attributes.position,
      c: number[] = [];
    for (let i = 0; i < pos.count; i += 1) {
      const k = (1 - pos.getY(i) / 14) ** 1.6;
      c.push(k, k, k);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    return g;
  })();

  function makeSkull(col) {
    const g = new THREE.Group(),
      at2 = (m, x, y, z) => {
        m.position.set(x, y, z);
        g.add(m);
        return m;
      };
    at2(new THREE.Mesh(SKULL.cranium, BONE), 0, 0, 0);
    at2(new THREE.Mesh(SKULL.face, BONE), 0, 0, 0);
    at2(new THREE.Mesh(SKULL.jaw, BONE), 0, 0, 0);
    const glow = mat({ color: col, mode: "unlit", intensity: 1.2 });
    for (const s of [-1, 1]) {
      at2(new THREE.Mesh(SKULL.socket, SOCKET), s * 0.085, -0.03, 0.232);
      at2(new THREE.Mesh(SKULL.eye, glow), s * 0.085, -0.03, 0.245);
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
    g.scale.setScalar(1.6);
    g.userData = { halo, glow };
    return g;
  }

  const gems: Gem[] = level.gemSpots.map((pos, i) => {
    const col = GEM_COLS[i % GEM_COLS.length],
      m = makeSkull(col);
    m.position.copy(pos);
    m.rotation.y = i * 1.3;
    scene.add(m);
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
    const sh = blobShadow(level.atlas);
    sh.scale.setScalar(0.55);
    scene.add(sh);
    const g = world.ground(pos.x, pos.z, pos.y - 0.3, 0.05).y;
    sh.position.set(pos.x, g + 0.03, pos.z);
    return {
      mesh: m,
      beam,
      shadow: sh,
      base: pos.clone(),
      got: false as boolean,
      i,
      follow: null as GemFollow,
    };
  });
  let gotCount = 0;

  function updateGem(g, dt, playing, state, player: Player) {
    if (g.got) {
      return;
    }
    g.mesh.rotation.y += dt * 1.1;
    g.mesh.rotation.z = Math.sin(state.t * 1.7 + g.i) * 0.12;
    {
      const k = 0.5 + 0.5 * Math.sin(state.t * 3 + g.i);
      g.mesh.userData.halo.scale.setScalar(1 + 0.25 * k);
      g.mesh.userData.halo.material.setColor(
        GEM_COLS[g.i % GEM_COLS.length],
        0.12 + 0.12 * k
      );
    }
    if (g.follow) {
      g.beam.position.set(g.base.x, g.base.y - 0.6, g.base.z);
    }
    if (g.follow) {
      const tr = g.follow.body.translation(),
        q = g.follow.body.rotation();
      g.base
        .copy(g.follow.local)
        .applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w))
        .add(new THREE.Vector3(tr.x, tr.y, tr.z));
      g.mesh.position.x = g.base.x;
      g.mesh.position.z = g.base.z;
      g.shadow.visible = false;
    }
    g.mesh.position.y = g.base.y + Math.sin(state.t * 2.2 + g.i) * 0.1;
    const dx = g.base.x - player.pos.x,
      dy = g.base.y - (player.pos.y + 0.9),
      dz = g.base.z - player.pos.z;
    if (playing && dx * dx + dy * dy + dz * dz < 1.05) {
      g.got = true;
      scene.remove(g.mesh);
      scene.remove(g.shadow);
      scene.remove(g.beam);
      deps.burst(g.base, GEM_COLS[g.i % GEM_COLS.length]);
      gotCount += 1;
      state.gems = gotCount;
      sfx.gem(gotCount);
      deps.feedback.flash("pickup");
      player.hp = Math.min(player.maxHp, player.hp + 2); // a freed soul mends you a little
      player.hero.anim.cheer();
      if (player.grounded) {
        player.vel.y = Math.max(player.vel.y, 3.2);
      }
      if (gotCount === gems.length) {
        deps.onAllGems();
      }
    }
  }

  function update(dt, playing, state, player: Player) {
    for (const g of gems) {
      updateGem(g, dt, playing, state, player);
    }
  }

  // the freed skulls return to their resting places (the knight fell)
  function returnSkulls(state) {
    let n = 0;
    for (const g of gems) {
      if (g.got) {
        g.got = false;
        scene.add(g.mesh);
        scene.add(g.beam);
        scene.add(g.shadow);
        n += 1;
      }
    }
    gotCount = 0;
    state.gems = 0;
    return n;
  }

  return { gems, GEM_COLS, update, returnSkulls };
}
