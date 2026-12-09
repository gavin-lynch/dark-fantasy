// Hollowmere's named places and planted spots: the regions whose cards slide in as you arrive, and
// where the fellable trees, pines, dead trees and bushes stand ([x, z, scale]).
import { KEEP_Y } from "./heights.ts";

// named places, for the cards that slide in as you arrive; the bake files
// these verbatim (level.json's regions) and the data boot reads them back
// through parseWorldState, so both paths share one list (roadmap 3c)
export const REGIONS = [
  { name: "HOLLOWMERE", x0: -13, x1: 11, z0: -16, z1: 7 },
  { name: "THE OLD GRAVEYARD", x0: -39.5, x1: -30, z0: -14.5, z1: -0.5 },
  {
    name: "THE GORGE BRIDGE",
    x0: -52,
    x1: -29,
    z0: -98.5,
    z1: -93.5,
    y0: KEEP_Y - 1,
  },
  { name: "THE GRAND STAIR", x0: -8, x1: 8, z0: -54, z1: -25.5 },
  { name: "THE BLUFF ROAD", x0: -66, x1: -46, z0: -94, z1: -17 },
  { name: "THE BLACK GORGE", x0: -47, x1: -32, z0: -118, z1: -22 },
  { name: "BLACKSPIRE KEEP", x0: -21, x1: 21, z0: -105, z1: -69 },
  { name: "THE BLACK MERE", x0: -40, x1: 40, z0: 12.5, z1: 40 },
];
// the fellable trees' placements (actors/fauna/trees.ts builds each one live, so
// they are data, not geometry); the bushes are static emission and ride
// in the atlas layer's file instead
export const TREE_SPOTS: [number, number, number][] = [
  [-12.8, 3.2, 1.0],
  [-20, -1.5, 1.1],
  [-24.5, 5, 1.0],
  [-21.8, -20.2, 1.0],
  [-22, 8, 0.9],
  [-18.5, -20.5, 0.9],
  [18, -19, 1.0],
  [29.5, -20, 1.1],
  [19.5, -1.0, 0.85],
  [-16.5, -4.5, 0.85],
  [-33.2, -12.6, 1.1],
  [-37.6, -1.9, 1.0],
  [-11.2, 15.2, 1.0],
  [-12.5, 12.4, 0.9],
  [7, 13.4, 0.9],
  [14.5, 12.2, 1.0],
  [21, 10.8, 0.9],
  [-22.5, 12.5, 1.0],
];
export const PINE_SPOTS: [number, number, number][] = [
  [-36, 4, 1.2],
  [36, -20, 1.2],
  [38.5, -16, 1.1],
  [36, 2, 1.0],
  [32, -14, 0.9],
  [35, -40, 1.3],
  [32, -47, 1.2],
  [38, -30, 1.1],
  [36, -55, 1.2],
  [39, -68, 1.3],
  [-66, -52, 1.3],
  [-53, -54, 1.2],
  [-66, -64, 1.1],
  [-53, -70, 1.3],
  [-67, -78, 1.2],
  [-64, -96, 1.3],
  [-54, -100, 1.1],
  [-48, -14, 1.1],
  [-58, -16, 1.2],
  [-66, -24, 1.1],
  [-50, -12, 1.0],
  [-55, -34, 1.1],
  [-66, -40, 1.2],
  [24.5, -31, 1.0],
  [26, -40, 1.1],
  [24, -49, 1.2],
  [-25, -33, 1.1],
  [-26, -43, 1.2],
  [-24.5, -51, 1.0],
  [27, -58, 1.1],
];
export const DEAD_SPOTS: [number, number, number][] = [
  [-33, -34.5, 1.1],
  [-40, -25, 1.0],
  [-41, -48, 1.2],
  [-37.5, -57, 1.1],
  [-43, -66, 1.2],
  [-52.5, -45.5, 0.9],
];
export const BUSH_SPOTS: [number, number, number][] = [
  [-10.4, -16.2, 0.8],
  [-11.5, 5.2, 1.0],
  [-13.4, -8.2, 1.0],
  [16, -9, 1.0],
  [23, -5, 1.1],
  [-22, -4.5, 1.0],
  [33, -16.5, 1.0],
  [15.5, 3.5, 0.9],
  [-30, -3.5, 0.9],
];

// which way each named person stands facing (radians): the bake writes these with their spots, and a
// level file without a spot falls back to them
export const NPC_YAW = {
  baker: 0,
  fisher: Math.PI / 2,
  digger: Math.PI / 2 + 0.4,
  warden: -0.15,
  ghost: 0,
};
export type NpcRole = keyof typeof NPC_YAW;
