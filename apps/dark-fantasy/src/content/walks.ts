// Where the villagers stroll: a few spots each, pausing a while at some (and
// turning to face their stall or the stair). The villager AI walks them,
// stopping to turn to you when you come near.
import type { Waypoint } from "@df/core/motion/paths.ts";

export const WALKS: Record<string, Waypoint[]> = {
  "MIRA THE BAKER": [
    { x: -7.0, z: -7.2, face: 0, wait: 6 },
    { x: -9.8, z: -8.4 },
    { x: -10.0, z: -3.6, face: 0.5, wait: 3 },
    { x: -9.8, z: -8.4 },
    { x: -4.0, z: -9.2, face: 2.6, wait: 2.5 },
  ],
  "BRAM THE DIGGER": [
    { x: -29.0, z: -10.6, face: 1.97, wait: 5 },
    { x: -29.4, z: -8.0 },
    { x: -32.6, z: -8.0, face: -1.4, wait: 4 },
    { x: -29.4, z: -8.0 },
    { x: -28.2, z: -5.2, face: 0.6, wait: 3 },
  ],
  "THE LAST WARDEN": [
    { x: 3.0, z: -55.6, face: 0, wait: 5 },
    { x: -3.0, z: -55.6, face: 0, wait: 5 },
  ],
};
