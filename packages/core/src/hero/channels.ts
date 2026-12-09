// The hero's animation contract: the joint channels every pose names, a gait's and a title's clips, the state the
// animation reads each frame, and the face's expression slots (2 columns x 3 rows of 64x32 on the head page: the
// atlas contract a head painter must honour). A title writes its clips against these; HeroAnim plays them.
import type { Clip, CycleKeys, PoseMap } from "../anim/pose.ts";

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
/** a swing as a title defines it: its clip, its length in seconds, how far
 * and how wide (half-angle) it reaches and how hard it hits */
export interface AttackSpec extends AttackClip {
  name: string;
  dur: number;
  reach: number;
  arc: number;
  power: number;
}
/** a blade's hit envelope in the hand's space: the hilt end and the point */
export interface SwordEnvelope {
  base: number[];
  tip: number[];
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

/** A hero standing still on the ground, doing nothing: the state a title
 *  spreads its own few fields over. The two "not now" clocks are -1 (a
 *  `dash` of 0 is the first frame of a roll). */
export function restAnimState(t = 0): AnimState {
  return {
    t,
    speed: 0,
    accel: 0,
    grounded: true,
    swim: false,
    talking: false,
    push: false,
    bank: 0,
    vy: 0,
    dash: -1,
    mantle: -1,
    skid: 0,
    land: 0,
    hurt: 0,
    down: 0,
    lookYaw: null,
    lookPitch: null,
    drawn: false,
    attack: null,
    dive: false,
    divePitch: 0,
    strokePhase: 0,
    surprise: 0,
  };
}

export const EXPR = {
  neutral: 0,
  blink: 1,
  determined: 2,
  surprised: 3,
  joy: 4,
  effort: 5,
};
