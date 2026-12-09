// How a foe holds itself each frame: the walkers' walk cycle, body and state poses blended toward
// their targets, and the bats' wing beat, fold and sweep.
import { clamp, damp, ease } from "@df/core/math/scalar.ts";
import {
  BRUTE_STRIKE,
  BRUTE_WINDUP,
  STAGGER_POSE,
  THRALL_STRIKE,
  THRALL_WINDUP,
} from "../../content/foe-kinds.ts";
import { wing } from "./geo.ts";
import type { PoseMap } from "@df/core/anim/pose.ts";
import type { BatFoe, FoeState, WalkerFoe, WingPose } from "./types.ts";

// the walk cycle: legs, arm swing, hips
export function manWalkPose(
  foe: WalkerFoe,
  pose: PoseMap,
  brute: boolean,
  stride: number
) {
  const sinPhase = Math.sin(foe.phase),
    cosPhase = Math.cos(foe.phase),
    legSwing = brute ? 0.42 : 0.55;
  pose["thL.x"] = -sinPhase * legSwing * stride;
  pose["thR.x"] = sinPhase * legSwing * stride;
  pose["knL.x"] = 0.08 + Math.max(0, cosPhase) * 0.85 * stride;
  pose["knR.x"] = 0.08 + Math.max(0, -cosPhase) * 0.85 * stride;
  pose["ftL.x"] = -Math.max(0, -cosPhase) * 0.3 * stride;
  pose["ftR.x"] = -Math.max(0, cosPhase) * 0.3 * stride;
  pose["body.y"] = (Math.abs(cosPhase) - 0.6) * (brute ? 0.08 : 0.05) * stride;
  pose["hips.y"] = sinPhase * 0.12 * stride;
  pose["chest.y"] = -sinPhase * 0.16 * stride;
  pose["body.z"] = brute ? cosPhase * 0.07 * stride : 0;
  pose["shL.x"] = sinPhase * 0.35 * stride;
  pose["shR.x"] = -sinPhase * 0.2 * stride - 0.25;
  pose["elL.x"] = -0.3;
  pose["elR.x"] = -0.55;
  pose["shL.z"] = brute ? 0.22 : 0.12;
  pose["shR.z"] = brute ? -0.22 : -0.12;
}

// lean, chest, neck, head and jaw
export function manBodyPose(
  foe: WalkerFoe,
  pose: PoseMap,
  t: number,
  brute: boolean,
  stride: number,
  chase: number,
  state: string
) {
  pose["body.x"] = (brute ? 0.1 : 0.16) * chase * stride;
  pose["chest.x"] = brute
    ? 0.24 + Math.sin(t * 1.6 + foe.seed) * 0.04
    : 0.08 + Math.sin(t * 1.9 + foe.seed) * 0.03;
  pose["neck.x"] = brute ? -0.2 : 0;
  pose["head.y"] = state === "idle" ? Math.sin(t * 0.5 + foe.seed) * 0.6 : 0;
  if (brute) {
    pose["head.z"] = 0;
  } else if (Math.sin(t * 7.3 + foe.seed) > 0.93) {
    pose["head.z"] = 0.35;
  } else {
    pose["head.z"] = 0;
  }
  pose["jaw.x"] = brute
    ? 0
    : 0.12 +
      (state === "idle" ? 0.05 : 0.28) *
        Math.max(0, Math.sin(t * 19 + foe.seed));
}

// pull the pose toward a state's pose by u
function blendPose(pose: PoseMap, goal: PoseMap, u: number) {
  for (const [key, v] of Object.entries(goal)) {
    pose[key] = (pose[key] ?? 0) + (v - (pose[key] ?? 0)) * u;
  }
}

export function manStatePose(
  foe: WalkerFoe,
  pose: PoseMap,
  brute: boolean,
  state: FoeState
) {
  const { K: stats } = foe;
  switch (state) {
    case "windup":
      blendPose(pose, brute ? BRUTE_WINDUP : THRALL_WINDUP, 1);
      return;
    case "strike":
    case "recover":
      blendPose(
        pose,
        brute ? BRUTE_STRIKE : THRALL_STRIKE,
        state === "recover"
          ? 1 -
              ease(clamp((foe.st - stats.rec * 0.4) / (stats.rec * 0.6), 0, 1))
          : 1
      );
      return;
    case "stagger":
      blendPose(pose, STAGGER_POSE, 1 - clamp(foe.st / stats.stag - 0.5, 0, 1));
      return;
    case "alert":
      blendPose(
        pose,
        {
          "head.x": -0.2,
          "jaw.x": 0.55,
          "chest.x": brute ? 0.05 : -0.1,
          "shL.z": brute ? 0.5 : 0.35,
          "shR.z": brute ? -0.5 : -0.35,
        },
        Math.sin(clamp(foe.st / 0.5, 0, 1) * Math.PI)
      );
      return;
    case "rise": {
      const elapsed = foe.st;
      pose["shL.x"] = -2.7 + Math.sin(elapsed * 9) * 0.3;
      pose["shR.x"] = -2.7 + Math.sin(elapsed * 9 + 2) * 0.3;
      pose["elL.x"] = -0.3;
      pose["elR.x"] = -0.3;
      pose["spine.x"] = 0.25;
      pose["head.x"] = -0.3;
      pose["jaw.x"] = 0.5;
      pose["thL.x"] = -0.3;
      pose["knL.x"] = 0.6;
      return;
    }
    case "buried":
      pose["shL.x"] = -2.9;
      pose["shR.x"] = -2.9;
      return;
    default:
  }
}

// the beat: a quick, fully spread downstroke (40% of it), a slower upstroke with the wing half folded; the hand
// follows the arm a moment late
export function batWings(
  foe: BatFoe,
  dt: number,
  swoop: boolean,
  climb: boolean,
  calm: boolean
) {
  let beatRate = 2.5;
  if (swoop) {
    beatRate = 0.6;
  } else if (climb) {
    beatRate = 3.0;
  } else if (calm) {
    beatRate = 2.0;
  }
  foe.phase += dt * Math.PI * 2 * beatRate;
  const wingStroke = (phaseU: number) => {
    const beat = ((phaseU % 1) + 1) % 1;
    if (beat < 0.4) {
      return 1.05 - 1.85 * ease(beat / 0.4);
    }
    return -0.8 + 1.85 * ease((beat - 0.4) / 0.6);
  };
  const cycles = foe.phase / (Math.PI * 2),
    beat = ((cycles % 1) + 1) % 1,
    down = beat < 0.4;
  const want: WingPose = swoop
    ? { a: 0.25, ao: -0.05, fold: 0.72, sweep: 0.55 }
    : {
        a: wingStroke(cycles),
        ao: wingStroke(cycles - 0.09) * 1.1,
        fold: down ? 0.04 : 0.55 * Math.sin(((beat - 0.4) / 0.6) * Math.PI),
        sweep: climb ? 0.15 : 0,
      };
  const blend = damp(swoop ? 8 : 30, dt);
  for (const key of ["a", "ao", "fold", "sweep"] as const) {
    foe.wp[key] += (want[key] - foe.wp[key]) * blend;
  }
  for (const w of foe.wings) {
    wing(w, foe.wp);
  }
  return { uu: beat, down };
}
