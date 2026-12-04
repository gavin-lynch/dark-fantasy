// The night's small motions: crows round the keep (they scatter when the
// finale's bell rings), chimney smoke in four chunky billboard frames, and
// wisps drifting over the graveyard, the gorge and the shore (they fade as dawn
// comes).
import * as THREE from "three";
import { mat } from "@df/engine/ps1.ts";
import { Builder } from "./level.ts";
import { WATER_Y } from "./level.ts";
import type { World } from "./level.ts";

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
    for (const g of [body, wing]) {
      g.setAttribute(
        "normal",
        new THREE.Float32BufferAttribute(
          new Array(g.attributes.position.count * 3).fill(0),
          3
        )
      );
      g.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(
          new Array(g.attributes.position.count * 2).fill(0),
          2
        )
      );
    }
    const cm = mat({ color: "#121016", mode: "unlit", side: THREE.DoubleSide });
    for (let i = 0; i < 7; i += 1) {
      const root = new THREE.Group(),
        L = new THREE.Mesh(wing, cm),
        Rw = new THREE.Mesh(wing, cm);
      Rw.scale.x = -1;
      root.add(new THREE.Mesh(body, cm), L, Rw);
      root.scale.setScalar(1.6 + Math.random() * 0.6);
      scene.add(root);
      crows.push({
        root,
        L,
        R: Rw,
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
  const SMOKE_GEO = [0, 1, 2, 3].map((f) => {
    const B = new Builder();
    B.patch([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], {
      tile: "smoke",
      nu: 1,
      nv: 1,
      uRep: 0.5,
      vRep: 0.5,
      uOff: (f % 2) * 0.5,
      vOff: 0.5 - Math.floor(f / 2) * 0.5,
      want: [0, 0, 1],
    });
    return B.geometry();
  });
  const SMOKE_MAT = mat({
    map: level.atlas,
    tiled: true,
    mode: "unlit",
    color: "#9a92ac",
    fog: true,
    side: THREE.DoubleSide,
  }); // solid cut-out puffs, dithered as they thin, like the era's sprites
  let smokeT = 0;

  // wisps: little lights drifting over the graveyard, the gorge and the shore
  const wisps: { m: THREE.Mesh; base: THREE.Vector3; ph: number }[] = [];
  {
    const cols = ["#8affd8", "#fff08a", "#c8a0ff", "#8ad8ff"].map((c) =>
      mat({
        color: c,
        mode: "unlit",
        blend: "add",
        intensity: 1.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const r = (a) => (Math.random() - 0.5) * a;
    for (const [cx, cz, rad, n] of [
      [-35, -7, 4.5, 12],
      [-40, -45, 7, 14],
      [0, 13.5, 14, 12],
      [-56, -40, 5, 6],
    ]) {
      for (let i = 0; i < n; i += 1) {
        const x = cx + r(rad * 2),
          z = cz + r(rad * 2),
          m = new THREE.Mesh(gemGeo, cols[i % cols.length]);
        m.renderOrder = 3;
        scene.add(m);
        wisps.push({
          m,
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

  function updateCrows(dt, t) {
    const c = level.keepTop;
    for (const k of crows) {
      if (k.flee) {
        k.root.position.addScaledVector(k.flee, dt);
        k.flee.y += dt * 0.5;
        k.L.rotation.z = Math.sin(t * 14 + k.ph);
        k.R.rotation.z = -k.L.rotation.z;
        if (k.root.position.y > 140) {
          k.root.visible = false;
        }
        continue;
      }
      const a = k.ph + t * k.sp;
      k.root.position.set(
        c.x + Math.cos(a) * k.r,
        c.y + k.h + Math.sin(t * 0.7 + k.ph) * 1.2,
        c.z + Math.sin(a) * k.r
      );
      k.root.rotation.set(
        0,
        -a + (k.sp > 0 ? 0 : Math.PI),
        Math.sin(t * 0.9 + k.ph) * 0.3 * Math.sign(k.sp)
      );
      const f = Math.sin(t * k.flap + k.ph),
        glide = Math.sin(t * 0.5 + k.ph) > 0.4 ? 0.15 : 1;
      k.L.rotation.z = f * 0.8 * glide;
      k.R.rotation.z = -f * 0.8 * glide;
    }
  }

  function updateSmoke(dt) {
    smokeT -= dt;
    if (smokeT < 0) {
      smokeT = 0.35;
      for (const ch of level.chimneys) {
        const m = new THREE.Mesh(SMOKE_GEO[0], SMOKE_MAT);
        m.position.set(ch[0], ch[1], ch[2]);
        m.renderOrder = 2;
        scene.add(m);
        smoke.push({
          m,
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
    for (let i = smoke.length - 1; i >= 0; i -= 1) {
      const s = smoke[i];
      s.age += dt;
      s.m.position.addScaledVector(s.v, dt);
      s.v.x += dt * 0.05;
      s.m.geometry = SMOKE_GEO[Math.min(3, Math.floor(s.age / 1.0))];
      s.m.quaternion.copy(camera.quaternion);
      s.m.rotateZ(s.roll);
      s.m.scale.setScalar(0.7 + Math.floor(s.age / 0.5) * 0.24); // grows in steps, not smoothly
      if (s.age > 4) {
        scene.remove(s.m);
        smoke.splice(i, 1);
      }
    }
  }

  function updateWisps(dt, t) {
    for (const w of wisps) {
      const k =
        Math.max(0, Math.sin(t * 1.7 + w.ph)) * (1 - deps.dawnK() * 0.8);
      w.m.position.set(
        w.base.x + Math.sin(t * 0.45 + w.ph) * 1.3,
        w.base.y + Math.sin(t * 0.9 + w.ph * 2) * 0.35,
        w.base.z + Math.cos(t * 0.38 + w.ph) * 1.3
      );
      w.m.scale.setScalar(0.05 + 0.06 * k);
      w.m.rotation.y += dt * 3;
    }
  }

  function updateNight(dt, t) {
    updateCrows(dt, t);
    updateSmoke(dt);
    updateWisps(dt, t);
  }

  return { crows, updateNight };
}
