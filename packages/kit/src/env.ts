// An EnvState onto the renderer: the key light in slot 0, the fill in slot 1,
// the sky as the ambient. Fog stays with the title, which owns its depth
// range and when it is swapped out (under water, indoors).
import * as THREE from "three";
import { setAmbient, setLight } from "@df/engine/ps1.ts";
import type { EnvState, RGB } from "@df/engine/env.ts";

const col = (c: RGB) => new THREE.Color(c.r, c.g, c.b);

export function applyEnv(env: EnvState) {
  const { sunDir: s, fillDir: f } = env;
  setLight(0, new THREE.Vector3(s.x, s.y, s.z), col(env.sun), env.sunK);
  setLight(1, new THREE.Vector3(f.x, f.y, f.z), col(env.fill), env.fillK);
  setAmbient(col(env.sky), env.skyK);
}

/** the fog colour as the "#rrggbb" a fog setting takes */
export const fogHex = (env: EnvState) => `#${col(env.fog).getHexString()}`;
