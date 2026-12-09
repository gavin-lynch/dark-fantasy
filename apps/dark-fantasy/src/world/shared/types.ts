// The shapes the building vocabulary speaks in: points, fire spots, wall faces and the openings in
// them, the props a level places, and the options of patches, boxes and prisms.
import type { BoxOpts as MeshBoxOpts } from "@df/render/mesh/builder.ts";
import type { WorldBoxOpts } from "@df/sim/world.ts";
import type { RoomDoor } from "@df/core/world/data.ts";

export type { Hint, PatchOpts, PrismOpts } from "@df/render/mesh/builder.ts";
/** an [x, y, z] the builders fill in (core's Triple is the read-only view; core's Point3 is {x, y, z}) */
export type Point3 = number[];
// a fire for the flame sprites: where it burns, how big, and which way its card faces (none: camera-facing)
export interface FireSpot {
  p: Point3;
  dir?: Point3 | false | null;
  w?: number;
  h?: number;
}
export type WallFace = "s" | "n" | "e" | "w";
export interface OpenSlot {
  at: number;
  k: string;
  dark?: boolean;
  up?: boolean;
  col?: number;
}
export type OpenMap = Record<string, OpenSlot[]>;
export interface PropDef {
  kind: string;
  x: number;
  y: number;
  z: number;
  s?: number;
  r?: number;
  rot?: number | null;
  mass?: number;
  tile?: string;
  restitution?: number;
}
// a box as the level speaks of it: the mesh's options and the collider's in one bag
export type BoxOpts = MeshBoxOpts & WorldBoxOpts;
// the code path's fires: every build pass gives its flame a facing vector
export interface BuiltFire extends FireSpot {
  dir?: Point3;
}
// a door in a faded wall: core's RoomDoor with its wall's fade id always known
export type FadeDoor = RoomDoor & { fade: number };
