// The dead of the valley, where each one waits: the graveyard's buried
// thralls, the bluff road and its brute before the great bridge, the gorge,
// the bats round the Grand Stair, the keep's courtyard and the eastern ridge.
import type { FoeEntry } from "../shell/types.ts";
import { KEEP_Y } from "../world/hollowmere/terrain.ts";

export const FOES: FoeEntry[] = [
  // the graveyard: three lie under the turf, and claw their way up when you come near
  ["thrall", -35.5, -11.6, { buried: true, feet: 5 }],
  ["thrall", -32.2, -8.5, { buried: true, helm: true, feet: 5 }],
  ["thrall", -35.0, -3.5, { buried: true, shield: true, feet: 5 }],
  // the bluff road, and a brute barring the way onto the great bridge
  ["thrall", -59.5, -40, { shield: true }],
  ["thrall", -61.5, -60, { helm: true }],
  ["bat", -56, -50, { alt: 4 }],
  ["brute", -56.5, -88, { yaw: 0 }],
  // down in the gorge
  ["thrall", -40, -48],
  ["thrall", -38.5, -74, { helm: true, shield: true }],
  ["bat", -40, -62, { alt: 5 }],
  // round the Grand Stair
  ["bat", 2, -36, { alt: 4 }],
  ["bat", -3, -47, { alt: 4 }],
  // the courtyard, and a brute before the great hall's doors
  ["thrall", -12, -76, { feet: KEEP_Y + 0.3 }],
  ["thrall", 12.5, -78, { feet: KEEP_Y + 0.3, shield: true }],
  ["thrall", -14, -94, { feet: KEEP_Y + 0.3, helm: true }],
  ["brute", 0, -79, { feet: KEEP_Y + 0.3, yaw: 0 }],
  ["bat", 8, -90, { alt: 6, feet: KEEP_Y + 0.3 }],
  // the wooded ridge east of the hill
  ["thrall", 36, -42, { helm: true }],
];
