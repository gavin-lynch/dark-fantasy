// The particle bits: little meshes that fly out and fade (the "B + F"
// bursts). Bits are stepped by the engine's particle law and fired by Spray
// specs; which sprays a title has (a gem's sparkle, a splash, dust off a
// landing) is its own policy.
import * as THREE from "three";
import { mat } from "@df/render/material/material.ts";
import type { MatMesh } from "@df/render/material/material.ts";
import {
  particleScale,
  ringVelocity,
  stepParticle,
} from "@df/core/fx/particles.ts";
import type { Particle, Spray } from "@df/core/fx/particles.ts";
import { sweep } from "@df/core/fx/sweep.ts";

export type BitMesh = MatMesh & { userData: Particle };

export interface FxDeps {
  scene: THREE.Scene;
  /** the shape every bit is cut from */
  geo: THREE.BufferGeometry;
}

export function createFx(deps: FxDeps) {
  const { scene, geo } = deps;

  const bits: BitMesh[] = [];
  /** each spray's material and how many of its bits still fly: disposed with the last */
  const sprayBits = new Map<THREE.Material, number>();

  function fx(
    pos: THREE.Vector3,
    color: THREE.ColorRepresentation,
    count: number,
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
    const material = mat({
      color,
      blend: add ? "add" : null,
      mode: "unlit",
      side: THREE.DoubleSide,
      intensity: add ? 1.2 : 1,
    });
    for (let k = 0; k < count; k += 1) {
      const bit = new THREE.Mesh(geo, material) as BitMesh;
      bit.position.copy(pos);
      bit.scale.setScalar(size);
      const vel = ringVelocity(k, count, speed, up);
      bit.userData = {
        v: new THREE.Vector3(vel.x, vel.y, vel.z),
        life,
        life0: life,
        size,
        grav,
      };
      if (grow !== undefined) {
        bit.userData.grow = grow;
      }
      scene.add(bit);
      bits.push(bit);
    }
    if (count > 0) {
      sprayBits.set(material, count);
    } else {
      material.dispose();
    }
  }

  function updateBits(dt: number) {
    sweep(bits, (bit) => {
      const alive = stepParticle(bit.userData, bit.position, dt);
      bit.rotation.y += dt * 9;
      bit.scale.setScalar(particleScale(bit.userData));
      if (!alive) {
        scene.remove(bit);
        const left = (sprayBits.get(bit.material) ?? 1) - 1;
        if (left > 0) {
          sprayBits.set(bit.material, left);
        } else {
          sprayBits.delete(bit.material);
          bit.material.dispose();
        }
      }
      return alive;
    });
  }

  return { fx, updateBits };
}
/** the particle spawner createFx hands out */
export type Fx = ReturnType<typeof createFx>["fx"];
