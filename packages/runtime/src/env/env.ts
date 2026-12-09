// An EnvState onto the renderer: the key light in slot 0, the fill in slot 1,
// the sky as the ambient. Fog stays with the title, which owns its depth
// range and when it is swapped out (under water, indoors).
import * as THREE from "three";
import { setAmbient } from "@df/render/material/context.ts";
import { setLight } from "@df/render/material/context.ts";
import type { EnvState, RGB } from "@df/core/env/env.ts";

const col = (rgb: RGB) => new THREE.Color(rgb.r, rgb.g, rgb.b);

export function applyEnv(env: EnvState) {
  const { sunDir, fillDir } = env;
  setLight(
    0,
    new THREE.Vector3(sunDir.x, sunDir.y, sunDir.z),
    col(env.sun),
    env.sunK
  );
  setLight(
    1,
    new THREE.Vector3(fillDir.x, fillDir.y, fillDir.z),
    col(env.fill),
    env.fillK
  );
  setAmbient(col(env.sky), env.skyK);
}

/** the fog colour as the "#rrggbb" a fog setting takes */
export const fogHex = (env: EnvState) => `#${col(env.fog).getHexString()}`;
