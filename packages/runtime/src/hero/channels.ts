// The hero's animation contract: the joint channels every pose names, a gait's and a title's clips, the state the
// animation reads each frame, and the face's expression slots (2 columns x 3 rows of 64x32 on the head page: the
// atlas contract a head painter must honour). A title writes its clips against these; HeroAnim plays them.
import type { Clip, CycleKeys, PoseMap } from "@df/core/anim/pose.ts";

/** the biped rig's joint channels: every pose this rig mixes names these */
export const CHANNELS = [
  "hips.x",
  "hips.y",
  "hips.z",
  "torso.x",
  "torso.y",
  "torso.z",
  "head.x",
  "head.y",
  "head.z",
  "body.y",
  "body.x",
  "body.rz",
  "body.ry",
  "spin.x",
  "sq",
  "cap.x",
  "cap.z",
  "shL.x",
  "shL.z",
  "shL.y",
  "elL.x",
  "wrL.x",
  "shR.x",
  "shR.z",
  "shR.y",
  "elR.x",
  "wrR.x",
  "thL.x",
  "thL.z",
  "knL.x",
  "ankL.x",
  "thR.x",
  "thR.z",
  "knR.x",
  "ankR.x",
];
/** a gait: per-limb looping channels (phase 0..1 over one stride) */
export interface Gait {
  hip: CycleKeys;
  knee: CycleKeys;
  ank: CycleKeys;
  bob: CycleKeys;
  sh?: CycleKeys;
  el?: CycleKeys;
}
/** an attack clip: when in its f the blade can hit */
export interface AttackClip extends Clip {
  win: [number, number];
}
/** the title's motion content for this rig: the gaits it blends by speed,
 * the attack clips it lays over the joints, and its reaction poses */
export interface HeroClips {
  walk: Gait;
  run: Gait & { sh: CycleKeys; el: CycleKeys };
  attacks: AttackClip[];
  hurt: PoseMap;
  down: PoseMap;
  guard: PoseMap;
}

export type SideLR = "L" | "R";
export const SIDES: [number, SideLR][] = [
  [1, "L"],
  [-1, "R"],
];

export interface AnimState {
  t: number;
  speed: number;
  accel?: number;
  grounded: boolean;
  swim: boolean;
  talking?: boolean;
  push?: boolean;
  bank?: number;
  vy: number;
  dash: number;
  mantle: number | null;
  skid: number;
  land: number;
  hurt: number;
  down: number;
  lookYaw: number | null;
  lookPitch?: number | null;
  drawn?: boolean;
  attack?: { step: number; f: number; w: number } | null;
  dive?: boolean;
  divePitch?: number;
  strokePhase?: number;
  surprise: number;
}

export const EXPR = {
  neutral: 0,
  blink: 1,
  determined: 2,
  surprised: 3,
  joy: 4,
  effort: 5,
};
