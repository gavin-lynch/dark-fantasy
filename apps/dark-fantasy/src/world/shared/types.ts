// The shapes the building vocabulary speaks in: points, fire spots, wall faces and the openings in
// them, the props a level places, and the options of patches, boxes and prisms.
export type Vec3 = number[];
// a fire for the flame sprites: where it burns, how big, and which way its card faces (none: camera-facing)
export interface FireSpot {
  p: Vec3;
  dir?: Vec3 | false | null;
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
export type FaceEntry = [number[], number[], number];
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
export interface PatchOpts {
  cell?: number;
  scale?: number;
  nu?: number;
  nv?: number;
  want?: number[];
  uDir?: number[];
  vDir?: number[];
  uRep?: number;
  vRep?: number;
  uOff?: number;
  vOff?: number;
  uv?: string;
  tile?: string | ((i: number, j: number) => string | null | undefined);
  hint?: Hint;
}
export interface BoxOpts {
  tile?: string;
  tiles?: Record<string, string>;
  skip?: string[];
  uv?: string;
  scale?: number;
  cell?: number;
  hint?: Hint;
  solid?: boolean;
  cast?: boolean;
  house?: unknown;
}
export interface PrismOpts {
  a0?: number;
  scale?: number;
  uRep?: number;
  vRep?: number;
  tile?: string | ((k: number) => string | null | undefined);
  hint?: Hint;
  nv?: number;
  top?: boolean;
  bottom?: boolean;
  capTile?: string;
}
export interface Hint {
  mode?: number;
  k?: number;
}
