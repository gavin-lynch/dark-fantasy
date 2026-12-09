// The gem: the little shard of the dawn crystal that the skulls are cut from,
// and that the finale's spirits wear. Six flat sides, a high top point and a
// low base, normals faked outward from the centre so the PS1 material reads it
// as a glowing solid. Hollowmere's shape; the engine's particle system takes
// it as data (std/fx.ts).
import * as THREE from "three";
import { ringAngle } from "@df/core/math/ring.ts";

export function gemGeometry() {
  const n = 6,
    radius = 0.27,
    top = [0, 0.44, 0],
    bot = [0, -0.42, 0],
    ring: [number, number, number][] = [];
  for (let i = 0; i < n; i += 1) {
    const a = ringAngle(i, n);
    ring.push([Math.cos(a) * radius, 0.07, Math.sin(a) * radius]);
  }
  const positions: number[] = [],
    normals: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => {
    const cx = (a[0] + b[0] + c[0]) / 3,
      cy = (a[1] + b[1] + c[1]) / 3,
      cz = (a[2] + b[2] + c[2]) / 3,
      len = Math.hypot(cx, cy, cz);
    for (const v of [a, b, c]) {
      positions.push(...v);
      normals.push(cx / len, cy / len, cz / len);
    }
  };
  for (let i = 0; i < n; i += 1) {
    const a = ring[i],
      b = ring[(i + 1) % n];
    tri(top, b, a);
    tri(bot, a, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(
      new Array((positions.length / 3) * 2).fill(0),
      2
    )
  );
  return geometry;
}
