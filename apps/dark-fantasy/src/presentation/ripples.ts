// ripples: rings that spread on the water and fade (B + F, the colour going to black)
// A swimmer leaves them too, faster while stroking.
import { mat } from "@df/render/material/material.ts";
import type { MatMesh } from "@df/render/material/material.ts";
import { waveY } from "@df/sim/water.ts";
import type { World } from "@df/sim/world.ts";
import * as THREE from "three";
import type { Player } from "../actors/player/player.ts";
import { ringAngle } from "@df/core/math/ring.ts";
import { sweep } from "@df/core/fx/sweep.ts";

export function createRipples(
  scene: THREE.Scene,
  world: Pick<World, "waterY">
) {
  const rings: { m: MatMesh; t: number; size: number }[] = [];
  let rippleT = 0;
  const RING_GEO = (() => {
    const verts: number[] = [],
      segments = 12;
    for (let k = 0; k < segments; k += 1) {
      const angle0 = ringAngle(k, segments),
        angle1 = ringAngle(k, segments, 1),
        ringPoint = (t: number, r: number) => [
          Math.cos(t) * r,
          0,
          Math.sin(t) * r,
        ];
      verts.push(
        ...ringPoint(angle0, 0.82),
        ...ringPoint(angle1, 1),
        ...ringPoint(angle0, 1),
        ...ringPoint(angle0, 0.82),
        ...ringPoint(angle1, 0.82),
        ...ringPoint(angle1, 1)
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(new Array(verts.length).fill(0), 3)
    );
    geo.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(
        new Array((verts.length / 3) * 2).fill(0),
        2
      )
    );
    return geo;
  })();
  function ripple(pos: THREE.Vector3Like, size = 1.2, delay = 0) {
    const mesh = new THREE.Mesh(
      RING_GEO,
      mat({
        color: "#a8d8f0",
        blend: "add",
        mode: "unlit",
        side: THREE.DoubleSide,
      })
    );
    mesh.position.set(pos.x, 0, pos.z);
    mesh.scale.setScalar(0.25);
    mesh.renderOrder = 3;
    mesh.visible = delay <= 0;
    scene.add(mesh);
    rings.push({ m: mesh, t: -delay, size });
  }
  function updateRings(dt: number, t: number) {
    sweep(rings, (ring) => {
      ring.t += dt;
      if (ring.t < 0) {
        return true;
      }
      ring.m.visible = true;
      const progress = ring.t / 1.3;
      ring.m.scale.setScalar(0.25 + progress * ring.size);
      ring.m.position.y =
        waveY(ring.m.position.x, ring.m.position.z, t, world.waterY) + 0.02;
      ring.m.material.setColor("#a8d8f0", Math.max(0, 1 - progress) * 0.8);
      if (progress >= 1) {
        scene.remove(ring.m);
        ring.m.material.dispose();
        return false;
      }
      return true;
    });
  }
  // rings on the water round a swimmer
  function wake(dt: number, player: Player) {
    if (player.swim && !player.dive) {
      rippleT -=
        dt * (Math.hypot(player.vel.x, player.vel.z) > 0.5 ? 2.6 : 1.1);
      if (rippleT < 0) {
        rippleT = 1;
        ripple(player.pos, 1.1);
      }
    }
  }
  return { ripple, update: updateRings, wake };
}
