// The night's small motions: crows round the keep (they scatter when the
// finale's bell rings), chimney smoke in four chunky billboard frames, and
// wisps drifting over the graveyard, the gorge and the shore (they fade as dawn
// comes).
import * as THREE from "three";
import { mat } from "@df/render/material/material.ts";
import type { World } from "@df/sim/world.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import { WATER_Y } from "../../content/heights.ts";
import { Timer } from "@df/core/time/timer.ts";
import { sweep } from "@df/core/fx/sweep.ts";

/** Everything in main.ts the ambient life needs, passed in explicitly. */
export interface AmbientDeps {
  scene: THREE.Scene;
  level: {
    keepTop: THREE.Vector3;
    chimneys: [number, number, number][];
    atlas: THREE.Texture;
  };
  world: World;
  camera: THREE.PerspectiveCamera;
  gemGeo: THREE.BufferGeometry;
  /** how far the dawn has come, 0 to 1 (the wisps fade with it) */
  dawnK: () => number;
}

export function createAmbient(deps: AmbientDeps) {
  const { scene, level, world, camera, gemGeo } = deps;

  const crows: {
    root: THREE.Group;
    L: THREE.Mesh;
    R: THREE.Mesh;
    r: number;
    h: number;
    sp: number;
    ph: number;
    flap: number;
    flee?: THREE.Vector3;
  }[] = [];
  {
    const body = new THREE.BufferGeometry(),
      wing = new THREE.BufferGeometry();
    body.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [
          0, 0, 0.22, -0.05, 0, -0.1, 0.05, 0, -0.1, 0, 0.05, 0, 0, 0, 0.22, 0,
          0.05, 0, -0.05, 0, -0.1, 0, 0, 0.22, 0, -0.1, -0.24, 0.08, 0, -0.1,
          -0.08, 0, -0.1,
        ],
        3
      )
    );
    wing.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [
          0, 0, 0.08, 0.36, 0, 0.02, 0.3, 0, -0.1, 0, 0, 0.08, 0.3, 0, -0.1, 0,
          0, -0.08,
        ],
        3
      )
    );
    for (const geo of [body, wing]) {
      geo.setAttribute(
        "normal",
        new THREE.Float32BufferAttribute(
          new Array(geo.attributes.position.count * 3).fill(0),
          3
        )
      );
      geo.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(
          new Array(geo.attributes.position.count * 2).fill(0),
          2
        )
      );
    }
    const crowMat = mat({
      color: "#121016",
      mode: "unlit",
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 7; i += 1) {
      const root = new THREE.Group(),
        leftWing = new THREE.Mesh(wing, crowMat),
        rightWing = new THREE.Mesh(wing, crowMat);
      rightWing.scale.x = -1;
      root.add(new THREE.Mesh(body, crowMat), leftWing, rightWing);
      root.scale.setScalar(1.6 + Math.random() * 0.6);
      scene.add(root);
      crows.push({
        root,
        L: leftWing,
        R: rightWing,
        r: 7 + Math.random() * 9,
        h: -10 + Math.random() * 16,
        sp: (0.25 + Math.random() * 0.2) * (i % 2 ? 1 : -1),
        ph: Math.random() * 6.3,
        flap: 7 + Math.random() * 3,
      });
    }
  }

  // chimney smoke, PS1 style: billboards of a chunky 4-shade puff, four frames (dense, billowing, thinning,
  // breaking up), growing in steps, drawn solid with dithered holes as they thin
  const smoke: {
    m: THREE.Mesh;
    age: number;
    roll: number;
    v: THREE.Vector3;
  }[] = [];
  const SMOKE_GEO = [0, 1, 2, 3].map((frame) => {
    const builder = new Builder();
    builder.patch(
      [-0.5, -0.5, 0],
      [0.5, -0.5, 0],
      [0.5, 0.5, 0],
      [-0.5, 0.5, 0],
      {
        tile: "smoke",
        nu: 1,
        nv: 1,
        uRep: 0.5,
        vRep: 0.5,
        uOff: (frame % 2) * 0.5,
        vOff: 0.5 - Math.floor(frame / 2) * 0.5,
        want: [0, 0, 1],
      }
    );
    return builder.geometry();
  });
  const SMOKE_MAT = mat({
    map: level.atlas,
    tiled: true,
    mode: "unlit",
    color: "#9a92ac",
    fog: true,
    side: THREE.DoubleSide,
  }); // solid cut-out puffs, dithered as they thin, like the era's sprites
  const puffTimer = new Timer(0.35, 0, { strict: true });

  // wisps: little lights drifting over the graveyard, the gorge and the shore
  const wisps: { m: THREE.Mesh; base: THREE.Vector3; ph: number }[] = [];
  {
    const cols = ["#8affd8", "#fff08a", "#c8a0ff", "#8ad8ff"].map((color) =>
      mat({
        color,
        mode: "unlit",
        blend: "add",
        intensity: 1.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const jitter = (a: number) => (Math.random() - 0.5) * a;
    for (const [centerX, centerZ, rad, count] of [
      [-35, -7, 4.5, 12],
      [-40, -45, 7, 14],
      [0, 13.5, 14, 12],
      [-56, -40, 5, 6],
    ]) {
      for (let i = 0; i < count; i += 1) {
        const x = centerX + jitter(rad * 2),
          z = centerZ + jitter(rad * 2),
          mesh = new THREE.Mesh(gemGeo, cols[i % cols.length]);
        mesh.renderOrder = 3;
        scene.add(mesh);
        wisps.push({
          m: mesh,
          base: new THREE.Vector3(
            x,
            Math.max(world.H(x, z), WATER_Y) + 0.8 + Math.random() * 1.6,
            z
          ),
          ph: Math.random() * 6.3,
        });
      }
    }
  }

  function updateCrows(dt: number, time: number) {
    const { keepTop } = level;
    for (const crow of crows) {
      if (crow.flee) {
        crow.root.position.addScaledVector(crow.flee, dt);
        crow.flee.y += dt * 0.5;
        crow.L.rotation.z = Math.sin(time * 14 + crow.ph);
        crow.R.rotation.z = -crow.L.rotation.z;
        if (crow.root.position.y > 140) {
          crow.root.visible = false;
        }
        continue;
      }
      const angle = crow.ph + time * crow.sp;
      crow.root.position.set(
        keepTop.x + Math.cos(angle) * crow.r,
        keepTop.y + crow.h + Math.sin(time * 0.7 + crow.ph) * 1.2,
        keepTop.z + Math.sin(angle) * crow.r
      );
      crow.root.rotation.set(
        0,
        -angle + (crow.sp > 0 ? 0 : Math.PI),
        Math.sin(time * 0.9 + crow.ph) * 0.3 * Math.sign(crow.sp)
      );
      const beat = Math.sin(time * crow.flap + crow.ph),
        glide = Math.sin(time * 0.5 + crow.ph) > 0.4 ? 0.15 : 1;
      crow.L.rotation.z = beat * 0.8 * glide;
      crow.R.rotation.z = -beat * 0.8 * glide;
    }
  }

  function updateSmoke(dt: number) {
    if (puffTimer.tick(dt)) {
      for (const chimney of level.chimneys) {
        const puff = new THREE.Mesh(SMOKE_GEO[0], SMOKE_MAT);
        puff.position.set(chimney[0], chimney[1], chimney[2]);
        puff.renderOrder = 2;
        scene.add(puff);
        smoke.push({
          m: puff,
          age: 0,
          roll: (Math.trunc(Math.random() * 4) * Math.PI) / 2,
          v: new THREE.Vector3(
            0.3 + Math.random() * 0.15,
            0.6 + Math.random() * 0.2,
            (Math.random() - 0.5) * 0.12
          ),
        });
      }
    }
    sweep(smoke, (puff) => {
      puff.age += dt;
      puff.m.position.addScaledVector(puff.v, dt);
      puff.v.x += dt * 0.05;
      puff.m.geometry = SMOKE_GEO[Math.min(3, Math.floor(puff.age / 1.0))];
      puff.m.quaternion.copy(camera.quaternion);
      puff.m.rotateZ(puff.roll);
      puff.m.scale.setScalar(0.7 + Math.floor(puff.age / 0.5) * 0.24); // grows in steps, not smoothly
      if (puff.age > 4) {
        scene.remove(puff.m);
        return false;
      }
      return true;
    });
  }

  function updateWisps(dt: number, time: number) {
    for (const wisp of wisps) {
      const glow =
        Math.max(0, Math.sin(time * 1.7 + wisp.ph)) * (1 - deps.dawnK() * 0.8);
      wisp.m.position.set(
        wisp.base.x + Math.sin(time * 0.45 + wisp.ph) * 1.3,
        wisp.base.y + Math.sin(time * 0.9 + wisp.ph * 2) * 0.35,
        wisp.base.z + Math.cos(time * 0.38 + wisp.ph) * 1.3
      );
      wisp.m.scale.setScalar(0.05 + 0.06 * glow);
      wisp.m.rotation.y += dt * 3;
    }
  }

  function updateNight(dt: number, t: number) {
    updateCrows(dt, t);
    updateSmoke(dt);
    updateWisps(dt, t);
  }

  return { crows, updateNight };
}
