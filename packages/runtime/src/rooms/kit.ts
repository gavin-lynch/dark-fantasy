// The rooms kit, for the build passes: a room's five fade ids, the pen that
// paints a run of builders under one of them, the light pools rooms and the
// valley bake in, and the wall torch (a flame and its warm pool).
import type { FireSpot, PointLight } from "@df/core/world/data.ts";
import * as THREE from "three";

/** the fade ids of room `hi`: its four walls and its roof, five per room
 * (0 is "never fades", so room 0's start at 1) */
export const fadeIds = (hi: number) => ({
  s: hi * 5 + 1,
  n: hi * 5 + 2,
  e: hi * 5 + 3,
  w: hi * 5 + 4,
  roof: hi * 5 + 5,
});

/** every builder after this paints under fade id `id` (0: never fades) */
export function fadeAll(id: number, ...builders: { fadeId: number }[]): void {
  for (const builder of builders) {
    builder.fadeId = id;
  }
}

/** a pool of light: where, its colour, how bright and how far it reaches */
export function pushLight(
  lights: PointLight[],
  p: number[],
  col: THREE.ColorRepresentation | undefined,
  k: number,
  r: number
): void {
  lights.push({ p, col: new THREE.Color(col), k, r });
}

/** a torch's warm orange */
export const TORCH_LIGHT = "#ff9a48";

/** a wall torch: its flame, and its pool of torch light where the light
 * falls (a little out from the wall) */
export function wallTorch(
  fires: FireSpot[],
  lights: PointLight[],
  flame: FireSpot,
  light: { p: number[]; k: number; r: number }
): void {
  fires.push(flame);
  pushLight(lights, light.p, TORCH_LIGHT, light.k, light.r);
}
