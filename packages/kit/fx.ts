// The particle bits: little meshes that fly out and fade — gem sparkles,
// splashes and clay dust (the "B + F" bursts). Everything in the game that
// goes pop comes through here.
import * as THREE from "three";
import { mat } from "@df/engine/ps1.ts";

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
  /** the gem shape the bits and the finale's spirits use (game/gem.ts) */
  gemGeo: THREE.BufferGeometry;
  /** the water's rest height, so splashes sit on the surface (the game's WATER_Y) */
  waterY: number;
}

export function createFx(deps: FxDeps) {
  const { scene, waterY, gemGeo } = deps;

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
      const b = new THREE.Mesh(gemGeo, m);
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

  return { gemGeo, fx, burst, splash, dust, updateBits };
}
