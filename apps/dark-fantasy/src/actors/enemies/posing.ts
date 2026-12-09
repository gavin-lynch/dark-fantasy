// Each foe's pose, every frame: the walkers' and the bats' (the blends
// themselves are pose.ts's).
import type { Enemies } from "./enemies.ts";
import type { PoseMap } from "@df/core/anim/pose.ts";
import { clamp, damp, ease, wrapA } from "@df/core/math/scalar.ts";
import { batWings, manBodyPose, manStatePose, manWalkPose } from "./pose.ts";
import type { Axis, BatFoe, Foe, FoeState, WalkerFoe } from "./types.ts";
import { yawRate } from "@df/core/motion/steer.ts";

// set a foe's root where it stands and the way it faces, sunk into the ground while buried and rising out of it
export function placeFoe(foe: Foe) {
  foe.root.position.copy(foe.pos);
  foe.root.rotation.y = foe.yaw;
  if (foe.state === "buried") {
    foe.root.position.y -= 1.95;
  }
  if (foe.state === "rise") {
    foe.root.position.y -= 1.95 * (1 - ease(clamp(foe.st / 1.3, 0, 1)));
  }
}

// ---- poses ----
export function poseFoe(foes: Enemies, foe: Foe, dt: number, t: number) {
  const goal =
    foe.kind === "bat" ? batPose(foes, foe, dt, t) : manPose(foes, foe, dt, t);
  const poseRates: Partial<Record<FoeState, number>> = {
    strike: 30,
    windup: 9,
    stagger: 22,
    rise: 6,
    recover: 7,
  };
  const fast = poseRates[foe.state] ?? 12,
    blend = damp(fast, dt);
  for (const key of new Set([...Object.keys(goal), ...Object.keys(foe.cur)])) {
    const v = goal[key] ?? 0;
    foe.cur[key] = (foe.cur[key] ?? 0) + (v - (foe.cur[key] ?? 0)) * blend;
    const [jointName, axis] = key.split(".") as [string, Axis],
      joint = foe.J[jointName];
    if (!joint) {
      continue;
    }
    if (jointName === "body" && axis === "y") {
      joint.position.y = foe.cur[key];
    } else {
      joint.rotation[axis] = foe.cur[key];
    }
  }
  const eye = foe.eyeMat.uniforms.uColor.value,
    glow =
      foe.state === "windup" || foe.state === "swoop"
        ? 1.6 + Math.sin(t * 40) * 0.4
        : 1;
  eye.set(foe.eyeCol.r * glow, foe.eyeCol.g * glow, foe.eyeCol.b * glow);
}

export function manPose(foes: Enemies, foe: WalkerFoe, dt: number, t: number) {
  void foes.list;
  const pose: PoseMap = {},
    brute = foe.kind === "brute",
    { K } = foe,
    { state } = foe;
  const stride = clamp(foe.speed / K.run, 0, 1.2);
  foe.phase += dt * foe.speed * (brute ? 2.0 : 3.0);
  manWalkPose(foe, pose, brute, stride);
  const chase = state === "chase" ? 1 : 0;
  manBodyPose(foe, pose, t, brute, stride, chase, state);
  if (!brute && chase) {
    pose["shL.x"] -= 0.75;
    pose["elL.x"] = -0.2;
  } // the free hand reaches for you
  pose["cape.x"] = 0.1 + 0.4 * stride + Math.sin(t * 2.3 + foe.seed) * 0.05; // the shroud streams back as it moves
  manStatePose(foe, pose, brute, state);
  return pose;
}

export function batPose(foes: Enemies, foe: BatFoe, dt: number, t: number) {
  const pose: PoseMap = {},
    { state } = foe,
    swoop = state === "swoop",
    climb = state === "climb",
    calm = state === "hover" || state === "return";
  const { uu: beat, down } = batWings(foe, dt, swoop, climb, calm);
  // the body rides each beat; it pitches into a dive, back for a climb, and banks into turns
  const lift = down ? ease(beat / 0.4) : 1 - ease((beat - 0.4) / 0.6);
  pose["body.y"] = swoop ? 0 : (lift - 0.5) * 0.09;
  const turn = yawRate(foe.yaw, foe.prevYaw ?? foe.yaw, dt);
  foe.prevYaw = foe.yaw;
  if (swoop) {
    pose["torso.x"] = 0.55;
  } else if (climb) {
    pose["torso.x"] = -0.55;
  } else {
    pose["torso.x"] = -0.12 + (lift - 0.5) * 0.12;
  }
  pose["torso.z"] = clamp(-turn * 0.16, -0.75, 0.75);
  batHeadPose(foes, foe, pose, t, state, swoop, calm);
  const legX = 0.5 + (swoop ? 0.6 : 0.15 * Math.sin(foe.phase + 1));
  pose["legL.x"] = legX;
  pose["legR.x"] = legX;
  pose["tail.x"] = -0.2 + (lift - 0.5) * 0.3;
  if (state === "stagger") {
    pose["torso.z"] = 1.1;
    pose["head.x"] = 0.5;
  }
  return pose;
}

// the head keeps level and watches the knight; the jaw opens to screech and to bite
export function batHeadPose(
  foes: Enemies,
  foe: BatFoe,
  pose: PoseMap,
  t: number,
  state: FoeState,
  swoop: boolean,
  calm: boolean
) {
  const playerPos = foes.player.pos,
    look = wrapA(
      Math.atan2(playerPos.x - foe.pos.x, playerPos.z - foe.pos.z) - foe.yaw
    );
  pose["head.x"] = -pose["torso.x"] * 0.65 + (state === "alert" ? -0.3 : 0);
  pose["head.y"] = calm
    ? Math.sin(t * 0.9 + foe.seed) * 0.4
    : clamp(look, -0.9, 0.9);
  if (state === "alert") {
    pose["jaw.x"] = 0.7;
  } else if (swoop) {
    pose["jaw.x"] = 0.55;
  } else {
    pose["jaw.x"] = 0.08 + 0.08 * Math.max(0, Math.sin(t * 13 + foe.seed));
  }
}
