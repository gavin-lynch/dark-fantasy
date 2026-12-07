// Hollowmere's bursts: a gem's dozen glowing sparks, grey-blue spray off the
// water's surface, and the clay-brown dust a landing or a slam kicks up.
import * as THREE from "three";
import type { Spray } from "@df/engine/particles.ts";

type Fire = (
  pos: THREE.Vector3,
  color: THREE.ColorRepresentation,
  n: number,
  spray?: Spray
) => void;

export const SPLASH: Spray = {
  speed: 1.6,
  up: 4.5,
  size: 0.2,
  life: 0.75,
  add: false,
  grav: 14,
};
export const DUST: Spray = {
  speed: 1.4,
  up: 1.6,
  size: 0.18,
  life: 0.5,
  add: false,
  grav: 4,
};

export function hollowmereFx(fx: Fire, waterY: number) {
  return {
    burst: (pos: THREE.Vector3, color: THREE.ColorRepresentation) =>
      fx(pos, color, 12),
    splash: (p: { x: number; z: number }, n = 10) =>
      fx(new THREE.Vector3(p.x, waterY + 0.05, p.z), "#9ab0c8", n, SPLASH),
    dust: (p: { x: number; y: number; z: number }) =>
      fx(new THREE.Vector3(p.x, p.y, p.z), "#8a7a68", 8, DUST),
  };
}
