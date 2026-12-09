// What a blow is, apart from who threw it: the push direction on the ground
// plane, the blow as it lands, and what it lands on. Foes, trees and props
// take hits in this shape; a sword asks its sources for targets in order.
import type { Prop } from "@df/sim/physics.ts";
import type { Vector3 } from "three";

/** the push direction of a hit, on the ground plane */
export interface HitDir {
  x: number;
  z: number;
}

/** a blow as it lands: its push, its power, the damage it does, and which
 * swing of the chain threw it */
export interface HitInfo {
  dir: HitDir;
  power: number;
  dmg: number;
  step: number;
}

/** what a blow can land on: where it stands, its body's reach, and its kind
 * (the bat's body is its position; the rest are struck about the chest) */
export interface HitTarget {
  pos: Vector3;
  K: { rad: number };
  kind?: string;
}

/** a list of things to hit and how a blow lands on one; true when the blow
 * broke it (killed, felled). `aimBias` ranks its targets further off when the
 * swing picks its facing (the trees, behind the dead). */
export interface HitSource<T extends HitTarget = HitTarget> {
  targets: () => T[];
  hit: (target: T, info: HitInfo) => boolean;
  aimBias?: number;
}

/** a typed source, for a mixed list: its hit is only ever handed the
 * targets its own list gave out */
export const asSource = <T extends HitTarget>(source: HitSource<T>) =>
  source as unknown as HitSource;

/** whether (dx, dz) at `dist` lies within `arc` either side of the facing */
export const inArc = (
  dx: number,
  dz: number,
  dist: number,
  fwdX: number,
  fwdZ: number,
  arc: number
) => !((dx * fwdX + dz * fwdZ) / dist < Math.cos(arc));

/** a prop a blow or a slam can shove: seen, and not a door, plank or boat */
export const isKnockable = (prop: Pick<Prop, "mesh" | "kind">) =>
  !(
    !prop.mesh ||
    prop.kind === "door" ||
    prop.kind === "plank" ||
    prop.kind === "boat"
  );
