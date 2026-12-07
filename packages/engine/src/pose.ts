// Poses as data: a pose is a map of named joint channels ("shR.x", "body.y",
// the same names a three.js track would carry) to values. Cycles are keyed
// loops sampled with a Catmull-Rom spline (a walk's hip swing); clips are
// keyed one-shots over f = 0..1, eased between keys (a sword swing); layers
// mix one pose over another by weight. The rig that reads the channels and
// the clips themselves are the title's; this is the maths both share.
// Three.js-free.
import { clamp } from "./v3.ts";

export type PoseMap = Record<string, number>;
/** a looping channel: [phase 0..1, value] keys */
export type CycleKeys = [number, number][];

export const ease = (x: number) => x * x * (3 - 2 * x);

/** a looping channel at phase `ph` (any real; wrapped), through its keys on a
 * closed Catmull-Rom spline */
export function cycle(keys: CycleKeys, ph: number) {
  const phase = ((ph % 1) + 1) % 1;
  const n = keys.length;
  let i = n - 1;
  for (let k = 0; k < n; k += 1) {
    if (keys[k][0] <= phase) {
      i = k;
    }
  }
  const k0 = keys[(i - 1 + n) % n],
    k1 = keys[i],
    k2 = keys[(i + 1) % n],
    k3 = keys[(i + 2) % n];
  const [t1] = k1,
    t2 = k2[0] <= t1 ? k2[0] + 1 : k2[0],
    u = (phase < t1 ? phase + 1 : phase) - t1,
    d = t2 - t1,
    s = d > 0 ? u / d : 0;
  const s2 = s * s,
    s3 = s2 * s;
  return (
    0.5 *
    (2 * k1[1] +
      (-k0[1] + k2[1]) * s +
      (2 * k0[1] - 5 * k1[1] + 4 * k2[1] - k3[1]) * s2 +
      (-k0[1] + 3 * k1[1] - 3 * k2[1] + k3[1]) * s3)
  );
}

/** lay `b` over `a` by weight `w` (clamped to 1) on the given channels; in place */
export function mixPose(
  a: PoseMap,
  b: PoseMap,
  w: number,
  chans: readonly string[]
) {
  if (w <= 0) {
    return a;
  }
  const wt = Math.min(1, w);
  for (const k of chans) {
    a[k] += (b[k] - a[k]) * wt;
  }
  return a;
}

/** a keyed one-shot: poses at f = 0..1. A key may name only the channels it
 * changes (null: take the next key's value); prepareClip fills them in. */
export interface Clip {
  keys: [number, PoseMap][];
  chans?: string[];
}

/** fill every key with every channel the clip uses (carried forward, then
 * back), so keys blend cleanly; records the channel list. Run once. */
export function prepareClip(c: Clip) {
  const all = new Set<string>(c.keys.flatMap((key) => Object.keys(key[1])));
  for (let i = 1; i < c.keys.length; i += 1) {
    c.keys[i][1] = { ...c.keys[i - 1][1], ...c.keys[i][1] };
  }
  for (let i = c.keys.length - 2; i >= 0; i -= 1) {
    for (const ch of all) {
      if (c.keys[i][1][ch] === null) {
        c.keys[i][1][ch] = c.keys[i + 1][1][ch];
      }
    }
  }
  c.chans = [...all];
  return c;
}

/** a prepared clip at f, eased between its keys */
export function sampleClip(c: Clip, f: number): PoseMap {
  let i = 0;
  while (i < c.keys.length - 2 && c.keys[i + 1][0] <= f) {
    i += 1;
  }
  const [f0, p0] = c.keys[i],
    [f1, p1] = c.keys[i + 1],
    u = ease(clamp((f - f0) / Math.max(1e-4, f1 - f0), 0, 1)),
    o: PoseMap = {};
  for (const ch of c.chans ?? []) {
    o[ch] = p0[ch] + (p1[ch] - p0[ch]) * u;
  }
  return o;
}
