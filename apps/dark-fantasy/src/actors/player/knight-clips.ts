// The knight's motion content for the runtime biped rig (HeroClips): the walk
// and run gaits, the sword's ATTACKS choreography, and the hurt / downed /
// guard reactions. Pure data plus the K key helper; the rig channels it
// names are @df/runtime/hero/channels.ts CHANNELS, the sampling maths is
// @df/core/anim/pose.ts.
import { prepareClip } from "@df/core/anim/pose.ts";
import type { PoseMap } from "@df/core/anim/pose.ts";
import type { Gait, HeroClips } from "@df/core/hero/channels.ts";

export type AttackKey = [number, PoseMap];
export interface AttackDef {
  name: string;
  dur: number;
  win: [number, number];
  reach: number;
  arc: number;
  power: number;
  keys: AttackKey[];
  chans?: string[];
}

export const RUN: HeroClips["run"] = {
  hip: [
    [0, -0.62],
    [0.15, -0.25],
    [0.35, 0.35],
    [0.5, 0.62],
    [0.62, 0.1],
    [0.8, -0.95],
    [0.92, -0.85],
  ],
  knee: [
    [0, 0.25],
    [0.1, 0.55],
    [0.3, 0.35],
    [0.5, 0.5],
    [0.62, 1.75],
    [0.75, 2.0],
    [0.88, 0.9],
  ],
  ank: [
    [0, -0.25],
    [0.1, 0.1],
    [0.4, 0.45],
    [0.5, 0.65],
    [0.65, 0.35],
    [0.85, -0.15],
  ],
  sh: [
    [0, 0.7],
    [0.25, 0.1],
    [0.5, -0.9],
    [0.75, -0.1],
  ],
  el: [
    [0, -1.1],
    [0.25, -1.4],
    [0.5, -1.7],
    [0.75, -1.4],
  ],
  bob: [
    [0, -0.025],
    [0.12, -0.065],
    [0.3, 0.035],
    [0.42, 0.05],
  ],
};
export const WALK: Gait = {
  hip: [
    [0, -0.42],
    [0.25, 0.02],
    [0.5, 0.38],
    [0.75, -0.06],
  ],
  knee: [
    [0, 0.08],
    [0.12, 0.3],
    [0.35, 0.1],
    [0.55, 0.28],
    [0.7, 1.05],
    [0.85, 0.5],
  ],
  ank: [
    [0, -0.22],
    [0.15, 0.05],
    [0.5, 0.35],
    [0.7, 0.1],
    [0.9, -0.15],
  ],
  bob: [
    [0, -0.006],
    [0.12, -0.026],
    [0.3, 0.012],
    [0.42, 0.02],
  ],
};

// ---------- the sword's moves ----------
// Each attack is a few key poses over its length (f from 0 to 1), eased between, laid straight over the joints
// so the swing is crisp. With the wrist turned down (wrR.x near pi/2) the blade runs on along the arm, so a
// sweep of the arm out at the side (shR.z) round the body (shR.y) cuts a wide flat arc. win: when it can hit;
// reach, arc (half-angle) and power are read by player-swing.ts.
const keyPose = (f: number, pose: PoseMap): AttackKey => [f, pose];
export const ATTACKS: AttackDef[] = [
  {
    name: "forehand",
    dur: 0.44,
    win: [0.28, 0.58],
    reach: 2.4,
    arc: 1.45,
    power: 1.0,
    keys: [
      keyPose(0, {
        "shR.z": 1.15,
        "shR.y": 0.6,
        "shR.x": -0.35,
        "elR.x": -1.0,
        "wrR.x": 0.7,
        "torso.y": -0.6,
        "torso.x": 0.08,
        "hips.y": -0.2,
        "shL.x": -0.4,
        "shL.z": 0.45,
        "elL.x": -0.9,
        "thL.x": -0.25,
        "knL.x": 0.35,
        "thR.x": 0.2,
        "knR.x": 0.25,
        "body.y": -0.04,
        "head.y": 0.3,
      }),
      keyPose(0.3, {
        "shR.z": 1.45,
        "shR.y": -0.5,
        "shR.x": -0.12,
        "elR.x": -0.35,
        "wrR.x": 1.3,
        "torso.y": -0.15,
      }),
      keyPose(0.55, {
        "shR.z": 1.42,
        "shR.y": -2.35,
        "shR.x": -0.02,
        "elR.x": -0.18,
        "wrR.x": 1.45,
        "torso.y": 0.65,
        "hips.y": 0.25,
        "thL.x": -0.6,
        "knL.x": 0.65,
        "thR.x": 0.45,
        "knR.x": 0.4,
        "body.y": -0.13,
        "shL.x": 0.5,
        "shL.z": 0.6,
        "head.y": -0.25,
      }),
      keyPose(1, {
        "shR.z": 0.95,
        "shR.y": -2.0,
        "shR.x": -0.35,
        "elR.x": -0.85,
        "wrR.x": 0.7,
        "torso.y": 0.35,
        "body.y": -0.05,
      }),
    ],
  },
  {
    name: "backhand",
    dur: 0.44,
    win: [0.28, 0.58],
    reach: 2.4,
    arc: 1.45,
    power: 1.0,
    keys: [
      keyPose(0, {
        "shR.z": 1.2,
        "shR.y": -2.3,
        "shR.x": -0.3,
        "elR.x": -1.0,
        "wrR.x": 0.8,
        "torso.y": 0.7,
        "hips.y": 0.25,
        "shL.x": 0.3,
        "shL.z": 0.55,
        "elL.x": -0.8,
        "thL.x": 0.2,
        "knL.x": 0.3,
        "thR.x": -0.2,
        "knR.x": 0.3,
        "body.y": -0.05,
        "head.y": -0.2,
      }),
      keyPose(0.3, {
        "shR.z": 1.45,
        "shR.y": -1.7,
        "shR.x": -0.1,
        "elR.x": -0.3,
        "wrR.x": 1.35,
        "torso.y": 0.35,
      }),
      keyPose(0.55, {
        "shR.z": 1.4,
        "shR.y": 0.75,
        "shR.x": -0.05,
        "elR.x": -0.15,
        "wrR.x": 1.45,
        "torso.y": -0.75,
        "hips.y": -0.3,
        "thR.x": -0.6,
        "knR.x": 0.65,
        "thL.x": 0.45,
        "knL.x": 0.4,
        "body.y": -0.13,
        "shL.x": -0.5,
        "shL.z": 0.7,
        "head.y": 0.3,
      }),
      keyPose(1, {
        "shR.z": 0.95,
        "shR.y": 0.4,
        "shR.x": -0.4,
        "elR.x": -0.8,
        "wrR.x": 0.7,
        "torso.y": -0.35,
        "body.y": -0.05,
      }),
    ],
  },
  {
    name: "overhead",
    dur: 0.62,
    win: [0.48, 0.66],
    reach: 2.8,
    arc: 0.95,
    power: 1.9,
    keys: [
      keyPose(0, {
        "shR.x": -0.6,
        "shR.z": 0.35,
        "shR.y": -0.2,
        "elR.x": -1.1,
        "wrR.x": 0.6,
        "torso.x": 0.05,
        "torso.y": -0.2,
        "shL.x": -0.5,
        "shL.z": 0.3,
        "elL.x": -1.0,
        "body.y": -0.02,
        sq: 1,
        "thL.x": 0,
        "knL.x": 0.2,
        "thR.x": 0,
        "knR.x": 0.2,
        "head.x": 0,
      }),
      keyPose(0.38, {
        "shR.x": -3.0,
        "shR.z": 0.2,
        "shR.y": -0.35,
        "elR.x": -0.55,
        "wrR.x": 1.1,
        "shL.x": -2.7,
        "shL.z": 0.25,
        "elL.x": -0.7,
        "torso.x": -0.3,
        "torso.y": -0.1,
        "body.y": 0.06,
        sq: 1.04,
        "head.x": -0.2,
      }),
      keyPose(0.56, {
        "shR.x": -0.5,
        "shR.z": 0.25,
        "shR.y": -0.3,
        "elR.x": -0.05,
        "wrR.x": 1.5,
        "shL.x": -0.6,
        "shL.z": 0.2,
        "elL.x": -0.3,
        "torso.x": 0.6,
        "torso.y": 0.0,
        "body.y": -0.24,
        sq: 0.93,
        "head.x": 0.2,
        "thL.x": -0.75,
        "knL.x": 0.95,
        "thR.x": 0.55,
        "knR.x": 0.55,
      }),
      keyPose(1, {
        "shR.x": -0.45,
        "elR.x": -0.7,
        "wrR.x": 0.8,
        "shL.x": -0.2,
        "elL.x": -0.6,
        "torso.x": 0.25,
        "body.y": -0.08,
        sq: 1,
        "head.x": 0,
      }),
    ],
  },
  {
    name: "spin",
    dur: 0.5,
    win: [0.12, 0.85],
    reach: 2.5,
    arc: Math.PI,
    power: 1.2,
    keys: [
      keyPose(0, {
        "shR.z": 1.2,
        "shR.y": 0.4,
        "shR.x": -0.3,
        "elR.x": -0.8,
        "wrR.x": 0.9,
        "body.ry": 0,
        "shL.z": 1.0,
        "shL.x": 0.2,
        "elL.x": -0.4,
        "thL.x": -0.9,
        "knL.x": 1.4,
        "thR.x": -0.5,
        "knR.x": 1.1,
        "torso.x": 0.15,
      }),
      keyPose(0.15, {
        "shR.z": 1.5,
        "shR.y": -1.0,
        "shR.x": -0.05,
        "elR.x": -0.15,
        "wrR.x": 1.45,
        "body.ry": -0.4,
      }),
      keyPose(0.85, { "body.ry": -5.9 }),
      keyPose(1, {
        "body.ry": -6.283,
        "shR.z": 1.1,
        "shR.y": -1.2,
        "elR.x": -0.5,
        "wrR.x": 1.0,
      }),
    ],
  },
];
// struck: thrown back, head snapped, arms flung out; down: on one knee, slumped over
export const HURT = {
  "torso.x": -0.38,
  "head.x": -0.45,
  "shL.z": 0.75,
  "shR.z": 0.75,
  "shL.x": -0.45,
  "shR.x": -0.45,
  "elL.x": -0.5,
  "elR.x": -0.5,
  "body.y": -0.05,
  "hips.x": -0.12,
  "thL.x": -0.3,
  "knL.x": 0.35,
  "thR.x": 0.15,
  "knR.x": 0.2,
};
export const DOWN = {
  "body.y": -0.5,
  "thL.x": -1.45,
  "knL.x": 1.5,
  "ankL.x": 0,
  "thR.x": 0.12,
  "knR.x": 1.75,
  "ankR.x": 0.6,
  "torso.x": 0.5,
  "head.x": 0.55,
  "shR.x": -0.55,
  "elR.x": -0.5,
  "shL.x": 0.15,
  "shL.z": 0.12,
  "elL.x": -0.2,
  "hips.x": 0.15,
};
// holding the drawn sword: the blade up and forward, ready
export const GUARD = {
  "shR.x": -0.35,
  "shR.z": 0.25,
  "shR.y": -0.2,
  "elR.x": -1.05,
  "wrR.x": 0.35,
};
// fill every key with every channel the attack uses, so poses blend cleanly
for (const attack of ATTACKS) {
  prepareClip(attack);
}

export const KNIGHT_CLIPS: HeroClips = {
  walk: WALK,
  run: RUN,
  attacks: ATTACKS,
  hurt: HURT,
  down: DOWN,
  guard: GUARD,
};
