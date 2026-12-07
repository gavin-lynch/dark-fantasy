// The particle bits: little meshes that fly out and fade (the "B + F"
// bursts). Bits are stepped by the engine's particle law and fired by Spray
// specs; which sprays a title has (a gem's sparkle, a splash, dust off a
// landing) is its own policy.
import * as THREE from "three";
import { mat } from "@df/engine/ps1.ts";
import type { MatMesh } from "@df/engine/ps1.ts";
import {
  particleScale,
  ringVelocity,
  stepParticle,
} from "@df/engine/particles.ts";
import type { Particle, Spray } from "@df/engine/particles.ts";

export type BitMesh = MatMesh & { userData: Particle };

export interface FxDeps {
  scene: THREE.Scene;
  /** the shape every bit is cut from */
  geo: THREE.BufferGeometry;
}

export function createFx(deps: FxDeps) {
  const { scene, geo } = deps;

  const bits: BitMesh[] = [];

  function fx(
    pos: THREE.Vector3,
    color: THREE.ColorRepresentation,
    n: number,
    {
      speed = 3,
      up = 3,
      size = 0.3,
      life = 0.7,
      add = true,
      grav = 9,
      grow,
    }: Spray = {}
  ) {
    const m = mat({
      color,
      blend: add ? "add" : null,
      mode: "unlit",
      side: THREE.DoubleSide,
      intensity: add ? 1.2 : 1,
    });
    for (let k = 0; k < n; k += 1) {
      const b = new THREE.Mesh(geo, m) as BitMesh;
      b.position.copy(pos);
      b.scale.setScalar(size);
      const v = ringVelocity(k, n, speed, up);
      b.userData = {
        v: new THREE.Vector3(v.x, v.y, v.z),
        life,
        life0: life,
        size,
        grav,
      };
      if (grow !== undefined) {
        b.userData.grow = grow;
      }
      scene.add(b);
      bits.push(b);
    }
  }

  function updateBits(dt: number) {
    for (let i = bits.length - 1; i >= 0; i -= 1) {
      const b = bits[i];
      const alive = stepParticle(b.userData, b.position, dt);
      b.rotation.y += dt * 9;
      b.scale.setScalar(particleScale(b.userData));
      if (!alive) {
        scene.remove(b);
        bits.splice(i, 1);
      }
    }
  }

  return { fx, updateBits };
}
