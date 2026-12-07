// Hollowmere's climate: an endless dusk under the moon until the bells ring,
// then dawn, the one change of weather the valley ever has. The finale's
// dawn ramp (0 to 1) is the only clock.
import * as THREE from "three";
import { mixEnv } from "@df/core/env/env.ts";
import type { Climate, EnvState } from "@df/core/env/env.ts";
import { DAWN, DAWN_SUN, LIGHT, SUN } from "../../content/lights.ts";
import { DAWN_FOG, FOG_COLOR } from "../texture-painters.ts";

export const DUSK_ENV: EnvState = {
  sunDir: SUN,
  sun: LIGHT.sun,
  sunK: LIGHT.sunK,
  fillDir: LIGHT.fillDir,
  fill: LIGHT.fill,
  fillK: LIGHT.fillK + 0.08,
  sky: LIGHT.sky,
  skyK: LIGHT.skyK * 0.9,
  fog: new THREE.Color(FOG_COLOR),
  fogFar: 170,
};
export const DAWN_ENV: EnvState = {
  sunDir: DAWN_SUN,
  sun: DAWN.sun,
  sunK: DAWN.sunK,
  fillDir: LIGHT.fillDir,
  fill: DAWN.fill,
  fillK: DAWN.fillK + 0.08,
  sky: DAWN.sky,
  skyK: DAWN.skyK * 0.9,
  fog: new THREE.Color(DAWN_FOG),
  fogFar: 210,
};

export const HOLLOWMERE_CLIMATE: Climate<{ dawnK: number }> = ({ dawnK }) =>
  mixEnv(DUSK_ENV, DAWN_ENV, dawnK);
