// The world as data: the collision primitives, rooms (with their doors,
// windows and lights), point lights, and the compiled level's file trio and
// content graph. Plain shapes, no behaviour and no three.js: the collision
// world queries them, the bake lights by them, the level bake writes them.
import type { RGB } from "../env/env.ts";

/** a baked point light: a lantern, brazier, torch or candle */
export interface PointLight {
  p: number[];
  col: RGB;
  k: number;
  r: number;
}

export interface RoomWindow {
  p: number[];
  n: number[];
}

export interface RoomDoor {
  center: number[];
  w: number;
  h: number;
  u: number[];
  out: number[];
  y0: number;
  /** the fade id of the wall it stands in */
  fade?: number;
  /** a doorway with no swinging door body */
  noPhys?: boolean;
}

/** one inner face of a round room: the camera is beyond it past distance d along n (x, z) */
export interface RoomPlane {
  f: string;
  n: number[];
  d: number;
}

/** an enterable room: its floor plan and height, the walls and roof that fade, its own light */
export interface Room {
  hi: number;
  name: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y0: number;
  y1: number;
  yaw: number;
  /** the fade id of each wall face (s, n, e, w) and the roof */
  ids: Record<string, number>;
  round?: { x: number; z: number; r: number };
  planes?: RoomPlane[];
  windows: RoomWindow[];
  doors: RoomDoor[];
  lights: PointLight[];
  amb: RGB;
  outer: { x0: number; z0: number; x1: number; z1: number; top: number };
  w: number;
}

/** a turned box: centre, half extents, yaw (a physics collider only) */
export interface OrientedBox {
  c: [number, number, number];
  h: [number, number, number];
  yaw: number;
}

/** the terrain grid's extents: its (minX, minZ) corner, the cell size, and
 * n cells a side (n + 1 heights a side) */
export interface HeightGrid {
  originX: number;
  originZ: number;
  cell: number;
  n: number;
}

/** where the feet stand: the terrain, or the box or cylinder top under them */
export interface GroundHit {
  y: number;
  what: "terrain" | CollBox | CollCyl;
}

export interface CollBox {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  house?: unknown;
}

export interface CollCyl {
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
  ri: number;
  innerTop: number;
  house: unknown;
}

export interface CollSphere {
  x: number;
  y: number;
  z: number;
  r: number;
}

/** Where the game's compiled level files are served (tools/bake-level.ts
 * writes the trio into one directory). The engine never names them — like
 * atlasFile, the spec injects the URLs and a game without a bake simply
 * omits this and boots built-in-code, as it always did. */
export interface LevelFiles {
  glb: string;
  json: string;
  heights: string;
}

/** The content graph the bake files alongside the world (roadmap 3c):
 * the build passes' pure-data output — placements and anchors, nothing
 * with behaviour. The engine passes it through uninterpreted; the game's
 * data boot reads it. Absent (an older bake) means every key undefined
 * and the data boot simply declines. */
// a physics prop as the level places it: its kind and where it starts (scale,
// radius, facing, mass, tile and bounce where the kind takes them)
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

// a fire for the flame sprites: where it burns, how big, and which way its
// card faces (none: camera-facing)
export interface FireSpot {
  p: number[];
  dir?: number[] | false | null;
  w?: number;
  h?: number;
}

export interface LevelContent {
  fires?: FireSpot[];
  props?: Record<string, unknown>[];
  trees?: { variant: string; x: number; z: number; s: number }[];
  chimneys?: number[][];
  signs?: { pivot: number[]; tile: string }[];
  gemSpots?: number[][];
  hub?: number[];
  npcSpots?: Record<string, { pos: number[]; yaw: number }>;
  bell?: number[];
}
