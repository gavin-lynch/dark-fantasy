// The hero's poses as plain functions of the state: the walk/run cycle blended by speed, the idle actions, the roll,
// pushing, the skid, landings, and the ground pose they make together. HeroAnim (anim.ts) eases the joints toward them.
import type { CycleKeys, PoseMap } from "@df/core/anim/pose.ts";
import { cycle, mixPose } from "@df/core/anim/pose.ts";
import type { AnimState, Gait, HeroClips } from "./channels.ts";
import { CHANNELS, SIDES } from "./channels.ts";

export const zero = () =>
  Object.fromEntries(
    CHANNELS.map((channel) => [channel, channel === "sq" ? 1 : 0])
  );
export const mix = (a: PoseMap, b: PoseMap, w: number) =>
  mixPose(a, b, w, CHANNELS);

// the walk/run cycle blended by speed
export function locoPose(
  { walk: WALK, run: RUN }: HeroClips,
  phase: number,
  runW: number,
  move: number,
  accel: number
) {
  const limbCycle = <K extends keyof Gait>(
    side: number,
    tbl: Record<NoInfer<K>, CycleKeys>,
    key: K
  ) => cycle(tbl[key], phase + (side > 0 ? 0 : 0.5));
  const loco = zero();
  for (const [side, sideKey] of SIDES) {
    loco[`th${sideKey}.x`] =
      (limbCycle(side, WALK, "hip") * (1 - runW) +
        limbCycle(side, RUN, "hip") * runW) *
      move;
    loco[`kn${sideKey}.x`] =
      (limbCycle(side, WALK, "knee") * (1 - runW) +
        limbCycle(side, RUN, "knee") * runW) *
        move +
      0.04;
    loco[`ank${sideKey}.x`] =
      (limbCycle(side, WALK, "ank") * (1 - runW) +
        limbCycle(side, RUN, "ank") * runW) *
      move;
    const wSh = 0.34 * Math.cos(6.283 * (phase + (side > 0 ? 0 : 0.5)));
    loco[`sh${sideKey}.x`] =
      (wSh * (1 - runW) + limbCycle(side, RUN, "sh") * runW) * move;
    loco[`el${sideKey}.x`] =
      (-0.25 - 0.12 * Math.max(0, -wSh)) * (1 - runW) +
      limbCycle(side, RUN, "el") * runW;
    loco[`sh${sideKey}.z`] = 0.1 + 0.04 * runW;
    loco[`th${sideKey}.z`] = 0.02;
  }
  const sway = Math.cos(6.283 * phase);
  loco["body.y"] =
    (cycle(WALK.bob, phase * 2) * (1 - runW) +
      cycle(RUN.bob, phase * 2) * runW) *
    move;
  loco["hips.y"] = -(0.1 + 0.08 * runW) * sway * move;
  loco["torso.y"] = (0.12 + 0.12 * runW) * sway * move;
  loco["hips.z"] = 0.05 * Math.sin(6.283 * phase) * move;
  loco["torso.x"] =
    (0.05 + 0.17 * runW + 0.04 * runW * Math.cos(12.566 * phase)) * move +
    accel;
  loco["head.x"] = -0.1 * runW * move - accel * 0.6;
  loco["head.y"] = -loco["torso.y"] * 0.7;
  return loco;
}
// standing: breathing, weight shifts, the left hand on the hilt
export function idlePose(time: number) {
  const idle = zero(),
    breath = Math.sin(time * 1.9),
    shift = Math.sin(time * 0.5);
  idle["torso.x"] = -0.02 * breath;
  idle["shL.z"] = 0.12 + 0.02 * breath;
  idle["shR.z"] = 0.12 + 0.02 * breath;
  idle["elL.x"] = -0.22;
  idle["elR.x"] = -0.22;
  idle["hips.z"] = 0.045 * shift;
  idle["body.x"] = 0.02 * shift;
  idle["torso.z"] = -0.035 * shift;
  idle["knL.x"] = 0.06 + Math.max(0, -shift) * 0.16;
  idle["knR.x"] = 0.06 + Math.max(0, shift) * 0.16;
  idle["thL.x"] = -Math.max(0, -shift) * 0.08;
  idle["thR.x"] = -Math.max(0, shift) * 0.08;
  idle["body.y"] = -0.01 - 0.014 * Math.abs(shift);
  idle["shL.x"] = 0.82;
  idle["shL.y"] = -0.21;
  idle["shL.z"] = 0.57;
  idle["elL.x"] = -1.85;
  idle["wrL.x"] = -0.64; // left hand on the sword hilt, elbow out
  return idle;
}
// the idle actions, each laid over the idle pose
export function actionPose(
  action: string,
  idle: PoseMap,
  actT: number
): PoseMap {
  const pose = { ...idle };
  switch (action) {
    case "stretch": {
      pose["shL.x"] = -2.9;
      pose["shR.x"] = -2.9;
      pose["shL.z"] = 0.35;
      pose["shR.z"] = 0.35;
      pose["elL.x"] = -0.4;
      pose["elR.x"] = -0.4;
      pose["torso.x"] = -0.2;
      pose["head.x"] = -0.3;
      pose["ankL.x"] = 0.2;
      pose["ankR.x"] = 0.2;
      return pose;
    }
    case "shade": {
      pose["shR.x"] = -2.3;
      pose["shR.z"] = 0.5;
      pose["elR.x"] = -1.9;
      pose["head.y"] = Math.sin(actT * 1.6) * 0.6;
      pose["head.x"] = -0.1;
      pose["torso.y"] = pose["head.y"] * 0.3;
      return pose;
    }
    case "tap": {
      pose["shR.z"] = 0.7;
      pose["elR.x"] = -1.7;
      pose["shR.x"] = 0.2;
      pose["ankR.x"] = Math.max(0, Math.sin(actT * 12)) * 0.4;
      pose["knR.x"] = 0.22;
      pose["thR.x"] = -0.14;
      return pose;
    }
    case "gauntlet": {
      const fidget = Math.sin(actT * 7) * 0.15;
      pose["shR.x"] = -1.0;
      pose["shR.z"] = -0.15;
      pose["elR.x"] = -1.75 + fidget;
      pose["shL.x"] = -0.95;
      pose["shL.z"] = 0.1;
      pose["elL.x"] = -1.3;
      pose["head.x"] = 0.35;
      pose["head.y"] = 0.15;
      return pose;
    }
    case "shrug": {
      const lift = Math.sin(Math.min(1, actT / 0.9) * Math.PI);
      pose["shL.z"] = 0.45 * lift + 0.12;
      pose["shR.z"] = 0.45 * lift + 0.12;
      pose["elL.x"] = -1.2 * lift - 0.2;
      pose["elR.x"] = -1.2 * lift - 0.2;
      pose["shL.x"] = -0.4 * lift;
      pose["shR.x"] = -0.4 * lift;
      pose["head.z"] = 0.18 * lift;
      pose["body.y"] = 0.015 * lift;
      return pose;
    }
    default:
      return pose;
  }
}
export function dashPose(state: AnimState): PoseMap {
  const base = zero();
  const tuck = Math.sin(Math.min(1, state.dash) * Math.PI);
  for (const side of ["L", "R"]) {
    base[`th${side}.x`] = -2.0 * tuck;
    base[`kn${side}.x`] = 2.4 * tuck;
    base[`sh${side}.x`] = -1.3 * tuck;
    base[`el${side}.x`] = -1.6 * tuck;
    base[`sh${side}.z`] = 0.3;
  }
  base["torso.x"] = 0.7 * tuck;
  base["head.x"] = 0.5 * tuck;
  base["spin.x"] = state.dash * Math.PI * 2;
  base["body.y"] = 0.2 * tuck;
  return base;
}
export function pushOverlay(base: PoseMap, time: number) {
  const push = zero(),
    stride = Math.sin(time * 7);
  for (const [side, sideKey] of SIDES) {
    push[`sh${sideKey}.x`] = -1.45;
    push[`sh${sideKey}.z`] = 0.18;
    push[`el${sideKey}.x`] = -0.55;
    push[`th${sideKey}.x`] = (side * stride > 0 ? -0.55 : 0.45) * 0.7;
    push[`kn${sideKey}.x`] = side * stride > 0 ? 0.9 : 0.25;
    push[`ank${sideKey}.x`] = side * stride > 0 ? 0 : 0.5;
  }
  push["torso.x"] = 0.5;
  push["hips.x"] = 0.15;
  push["head.x"] = -0.35;
  push["body.y"] = -0.06;
  mix(base, push, 0.9);
}
export function skidOverlay(base: PoseMap, state: AnimState) {
  const skid = zero();
  skid["torso.x"] = -0.35;
  skid["thL.x"] = -0.9;
  skid["knL.x"] = 0.3;
  skid["ankL.x"] = -0.4;
  skid["thR.x"] = 0.25;
  skid["knR.x"] = 1.2;
  skid["shL.x"] = 0.9;
  skid["shR.x"] = 0.7;
  skid["shL.z"] = 0.9;
  skid["shR.z"] = 0.9;
  skid["elL.x"] = -0.5;
  skid["elR.x"] = -0.5;
  skid["body.y"] = -0.15;
  skid["head.x"] = 0.2;
  mix(base, skid, Math.min(1, state.skid * 4));
}
export function landPose(base: PoseMap, state: AnimState): PoseMap {
  const impact = state.land,
    pose = { ...base };
  pose["body.y"] -= 0.2 * impact;
  pose["torso.x"] += 0.35 * impact;
  pose.sq = 1 - 0.1 * impact;
  pose["head.x"] += 0.15 * impact;
  for (const side of ["L", "R"]) {
    pose[`th${side}.x`] -= 0.8 * impact;
    pose[`kn${side}.x`] += 1.5 * impact;
    pose[`ank${side}.x`] -= 0.6 * impact;
    pose[`sh${side}.z`] += 0.7 * impact;
    pose[`sh${side}.x`] -= 0.4 * impact;
  }
  return pose;
}
export function groundPose(
  state: AnimState,
  time: number,
  speed: number,
  idle: PoseMap,
  loco: PoseMap
): PoseMap {
  const base = mix(idle, loco, Math.min(1, speed / 0.6));
  if (state.push) {
    pushOverlay(base, time);
  }
  if (state.skid > 0) {
    skidOverlay(base, state);
  }
  if (state.land > 0) {
    return landPose(base, state);
  }
  return base;
}
