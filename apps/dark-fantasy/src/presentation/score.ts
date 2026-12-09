// Hollowmere's score as data: the dusk song and its dawn transposition, the keep's cracked bell, the
// drone under it all and the fanfare for the last shard.
import type { Song, BellPartial, BellVoice } from "@df/runtime/audio/song.ts";

// the dusk's phrase: mostly steps of the scale, a fall to the low A now and then
export const DUSK_SONG: Song = {
  notes: [293.7, 349.2, 392.0, 440.0, 523.3, 587.3, 466.2, 220.0],
  melody: [0, 2, 3, 1, 0, 4, 3, 6, 5, 3, 2, 7],
  rhythm: [2.4, 2.4, 3.6, 4.8],
  voice: { dur: 3.6, ratio: 3.5, index: 2.5, vol: 0.032 },
  echo: { every: 3, div: 2, vol: 0.02 },
};

// after the finale the same phrase comes back in D major
export const DAWN_SONG: Song = {
  ...DUSK_SONG,
  notes: [293.7, 370.0, 392.0, 440.0, 554.4, 587.3, 493.9, 220.0],
};

// the cracked bell: inharmonic partials, long and low
export const KEEP_BELL: BellPartial[] = [
  { ratio: 1, gain: 1 },
  { ratio: 2.02, gain: 0.5 },
  { ratio: 2.74, gain: 0.45 },
  { ratio: 3.93, gain: 0.3 },
  { ratio: 5.38, gain: 0.2 },
];

export const BELL_VOICE: BellVoice = { dur: 7, ratio: 1.41, index: 0.6 };

// the score's drone: D and A, detuned
export const DRONE: [number, number][] = [
  [73.4, -6],
  [73.4, 5],
  [110, 3],
  [146.8, -4],
];

// every shard found
export const FANFARE: [number, number][] = [
  [293.7, 0],
  [370, 1],
  [440, 2],
  [587.3, 3],
  [740, 4],
  [880, 5],
];
