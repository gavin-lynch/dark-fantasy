// Rapier (a Rust rigid-body engine compiled to WebAssembly) and the collision
// vocabulary every body in the game shares: the groups, how a member/filter
// pair packs into one number, and the one gravity.

import * as RapierNS from "@dimforge/rapier3d-compat";

export const RAPIER = RapierNS;
export const GROUP = {
  STATIC: 1,
  PROP: 2,
  PLANK: 4,
  CHAR: 8,
  SHARD: 16,
  ENEMY: 32,
};
export const groups = (member: number, filter: number) =>
  (member % 65_536) * 65_536 + (filter % 65_536);
/** OR of distinct power-of-two group flags (same as bitwise OR when the
 * bits don't overlap) — plain addition, the lint's bitwise ban. */
export function flags(...bits: number[]): number {
  let sum = 0;
  for (const bit of bits) {
    sum += bit;
  }
  return sum;
}
export async function initPhysics() {
  await RAPIER.init();
}
export const GRAVITY = 20;
