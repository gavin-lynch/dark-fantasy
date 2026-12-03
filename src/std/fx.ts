// The particle bits: little meshes that fly out and fade — gem sparkles,
// splashes and clay dust (the "B + F" bursts). Everything in the game that
// goes pop comes through here.
import * as THREE from "three";
import { mat } from "../engine/ps1.ts";

export type BitMesh = THREE.Mesh & {
  userData: {
    v: THREE.Vector3;
    life: number;
    life0: number;
    size: number;
    grav: number;
  };
};

/** Everything in main.ts the particle system needs, passed in explicitly. */
export interface FxDeps {
  scene: THREE.Scene;
  /** the water's rest height, so splashes sit on the surface (the game's WATER_Y) */
  waterY: number;
}

export function createFx(deps: FxDeps) {
  const { scene, waterY } = deps;

  // the little gem shape every particle uses (and the finale's shard spirits)
  function gemGeometry() {
    const n = 6,
      r = 0.27,
      top = [0, 0.44, 0],
      bot = [0, -0.42, 0],
      ring: [number, number, number][] = [];
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      ring.push([Math.cos(a) * r, 0.07, Math.sin(a) * r]);
    }
    const p: number[] = [],
      nm: number[] = [];
    const tri = (a: number[], b: number[], c: number[]) => {
      const cx = (a[0] + b[0] + c[0]) / 3,
        cy = (a[1] + b[1] + c[1]) / 3,
        cz = (a[2] + b[2] + c[2]) / 3,
        l = Math.hypot(cx, cy, cz);
      for (const v of [a, b, c]) {
        p.push(...v);
        nm.push(cx / l, cy / l, cz / l);
      }
    };
    for (let i = 0; i < n; i += 1) {
      const a = ring[i],
        b = ring[(i + 1) % n];
      tri(top, b, a);
      tri(bot, a, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nm, 3));
    g.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0), 2)
    );
    return g;
  }
  const GEM_GEO = gemGeometry();

  const bits: BitMesh[] = [];

  function fx(
    pos,
    color,
    n,
    { speed = 3, up = 3, size = 0.3, life = 0.7, add = true, grav = 9 } = {}
  ) {
    const m = mat({
      color,
      blend: add ? "add" : null,
      mode: "unlit",
      side: THREE.DoubleSide,
      intensity: add ? 1.2 : 1,
    });
    for (let k = 0; k < n; k += 1) {
      const b = new THREE.Mesh(GEM_GEO, m);
      b.position.copy(pos);
      b.scale.setScalar(size);
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.5,
        sp = speed * (0.6 + Math.random() * 0.6);
      b.userData = {
        v: new THREE.Vector3(
          Math.cos(a) * sp,
          up * (0.6 + Math.random() * 0.8),
          Math.sin(a) * sp
        ),
        life,
        life0: life,
        size,
        grav,
      };
      scene.add(b);
      bits.push(b);
    }
  }

  const burst = (pos, color) => fx(pos, color, 12);
  const splash = (p, n = 10) =>
    fx(new THREE.Vector3(p.x, waterY + 0.05, p.z), "#9ab0c8", n, {
      speed: 1.6,
      up: 4.5,
      size: 0.2,
      life: 0.75,
      add: false,
      grav: 14,
    });
  const dust = (p) =>
    fx(new THREE.Vector3(p.x, p.y, p.z), "#8a7a68", 8, {
      speed: 1.4,
      up: 1.6,
      size: 0.18,
      life: 0.5,
      add: false,
      grav: 4,
    });

  function updateBits(dt) {
    for (let i = bits.length - 1; i >= 0; i -= 1) {
      const b = bits[i];
      b.userData.life -= dt;
      b.userData.v.y -= b.userData.grav * dt;
      b.position.addScaledVector(b.userData.v, dt);
      b.rotation.y += dt * 9;
      b.scale.setScalar(
        b.userData.size * Math.max(0, b.userData.life / b.userData.life0)
      );
      if (b.userData.life <= 0) {
        scene.remove(b);
        bits.splice(i, 1);
      }
    }
  }

  return { GEM_GEO, fx, burst, splash, dust, updateBits };
}
