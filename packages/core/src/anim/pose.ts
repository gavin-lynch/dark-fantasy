// Poses as data: a pose is a map of named joint channels ("shR.x", "body.y",
// the same names a three.js track would carry) to values. Cycles are keyed
// loops sampled with a Catmull-Rom spline (a walk's hip swing); clips are
// keyed one-shots over f = 0..1, eased between keys (a sword swing); layers
// mix one pose over another by weight. The rig that reads the channels and
// the clips themselves are the title's; this is the maths both share.
// Three.js-free.
import { clamp, ease } from "../math/scalar.ts";

export type PoseMap = Record<string, number>;
/** a looping channel: [phase 0..1, value] keys */
export type CycleKeys = [number, number][];

/** a looping channel at phase `ph` (any real; wrapped), through its keys on a
 * closed Catmull-Rom spline */
export function cycle(keys: CycleKeys, phaseIn: number) {
  const phase = ((phaseIn % 1) + 1) % 1;
  const n = keys.length;
  let i = n - 1;
  for (let k = 0; k < n; k += 1) {
    if (keys[k][0] <= phase) {
      i = k;
    }
  }
  const prevKey = keys[(i - 1 + n) % n],
    key = keys[i],
    nextKey = keys[(i + 1) % n],
    afterKey = keys[(i + 2) % n];
  const [keyT] = key,
    nextT = nextKey[0] <= keyT ? nextKey[0] + 1 : nextKey[0],
    elapsed = (phase < keyT ? phase + 1 : phase) - keyT,
    span = nextT - keyT,
    frac = span > 0 ? elapsed / span : 0;
  const frac2 = frac * frac,
    frac3 = frac2 * frac;
  return (
    0.5 *
    (2 * key[1] +
      (-prevKey[1] + nextKey[1]) * frac +
      (2 * prevKey[1] - 5 * key[1] + 4 * nextKey[1] - afterKey[1]) * frac2 +
      (-prevKey[1] + 3 * key[1] - 3 * nextKey[1] + afterKey[1]) * frac3)
  );
}

/** pull `pose` toward `goal` by u on `keys` (default: the goal's own), in
 * place; a channel the pose lacks starts from 0. No clamp and no early out:
 * u = 0 still writes every key. */
export function easePose<P extends { [K in keyof P]: number }>(
  pose: Partial<P>,
  goal: Readonly<P>,
  u: number,
  keys: readonly (keyof P)[] = Object.keys(goal) as (keyof P)[]
): void {
  for (const k of keys) {
    const from = pose[k] ?? 0;
    pose[k] = (from + (goal[k] - from) * u) as P[keyof P];
  }
}

/** lay `b` over `a` by weight `w` (clamped to 1) on the given channels; in place */
export function mixPose(
  base: PoseMap,
  over: PoseMap,
  weight: number,
  chans: readonly string[]
) {
  if (weight <= 0) {
    return base;
  }
  easePose(base, over, Math.min(1, weight), chans);
  return base;
}

/** a keyed one-shot: poses at f = 0..1. A key may name only the channels it
 * changes (null: take the next key's value); prepareClip fills them in. */
export interface Clip {
  keys: [number, PoseMap][];
  chans?: string[];
}

/** fill every key with every channel the clip uses (carried forward, then
 * back), so keys blend cleanly; records the channel list. Run once. */
export function prepareClip(clip: Clip) {
  const all = new Set<string>(clip.keys.flatMap((key) => Object.keys(key[1])));
  for (let i = 1; i < clip.keys.length; i += 1) {
    clip.keys[i][1] = { ...clip.keys[i - 1][1], ...clip.keys[i][1] };
  }
  for (let i = clip.keys.length - 2; i >= 0; i -= 1) {
    for (const chan of all) {
      if (clip.keys[i][1][chan] === null) {
        clip.keys[i][1][chan] = clip.keys[i + 1][1][chan];
      }
    }
  }
  clip.chans = [...all];
  return clip;
}

/** a prepared clip at f, eased between its keys */
export function sampleClip(clip: Clip, progress: number): PoseMap {
  let i = 0;
  while (i < clip.keys.length - 2 && clip.keys[i + 1][0] <= progress) {
    i += 1;
  }
  const [fromF, fromPose] = clip.keys[i],
    [toF, toPose] = clip.keys[i + 1],
    blend = ease(clamp((progress - fromF) / Math.max(1e-4, toF - fromF), 0, 1)),
    pose: PoseMap = {};
  for (const chan of clip.chans ?? []) {
    pose[chan] = fromPose[chan] + (toPose[chan] - fromPose[chan]) * blend;
  }
  return pose;
}

/** the legs of a sine walk at `phase`, scaled by `k` (the stride, or how far into a walk): the thighs swing by
 * ±`amp`, each knee bends from `knee0` as its foot comes through, and the body bobs by `bob`, lowest mid-stride */
export function legGait(
  phase: number,
  amp: number,
  knee0: number,
  bob: number,
  k: number
) {
  const sinPhase = Math.sin(phase),
    cosPhase = Math.cos(phase);
  return {
    thighL: -sinPhase * amp * k,
    thighR: sinPhase * amp * k,
    kneeL: knee0 + Math.max(0, cosPhase) * 0.85 * k,
    kneeR: knee0 + Math.max(0, -cosPhase) * 0.85 * k,
    bob: (Math.abs(cosPhase) - 0.6) * bob * k,
  };
}
