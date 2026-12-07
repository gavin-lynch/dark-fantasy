// What every part of the far lands builds into: the level slice they read, the one seeded stream
// they all draw from in turn (so the parts must be built in the same order), the four builders
// (ground and buildings, cut-out cards, water, fires), the group their meshes join, and the warm
// light pools baked into the far ground.
import type * as THREE from "three";
import type { Rng } from "@df/core/math/random.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { buildLevel } from "../level.ts";

/** The slice of the built level the far lands read, and the wisp spots they hand back. */
export type FarLevel = Pick<
  Awaited<ReturnType<typeof buildLevel>>,
  "world" | "atlas" | "meshes" | "fireMat"
> & { farWisps?: number[][] };

/** a warm pool of light baked into the far ground (town, farms, beacons) */
export interface FarLight {
  p: number[];
  col: THREE.Color;
  k: number;
  r: number;
}

export interface FarCtx {
  level: FarLevel;
  world: FarLevel["world"];
  atlas: FarLevel["atlas"];
  rand: Rng;
  landBuilder: Builder;
  cardBuilder: Builder;
  waterBuilder: Builder;
  fireBuilder: Builder;
  group: THREE.Group;
  lights: FarLight[];
  H: (x: number, z: number) => number;
}
