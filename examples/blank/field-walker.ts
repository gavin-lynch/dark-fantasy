// A second walker on kit's kinematic mover: a squad captain in Hon-Meo's
// manner, not the knight. It walks or jogs at an even pace, turns smoothly
// toward the stick, hops a little (not while carrying), and slows under a
// load. No roll, no sword, no water: the same mover, a different policy.
import { GROUP, GRAVITY, groups } from "@df/engine/physics.ts";
import type { Vec3 } from "@df/core/camera/framing.ts";
import type {
  JumpGate,
  LocomotionPolicy,
  MoverState,
} from "@df/core/motion/locomotion.ts";
import {
  accelToward,
  jumpGate,
  stickWish,
  turnToward,
} from "@df/core/motion/locomotion.ts";
import type { IntentFrame } from "@df/core/input/intents.ts";
import { axis, held, hit } from "@df/core/input/intents.ts";
import type { MoverSpec } from "@df/kit/mover.ts";

const WALK = 2.6,
  JOG = 5,
  LOADED = 0.6,
  ACC = 28,
  AIR = 6,
  TURN = 10,
  HOP_V = 5.2;

export interface WalkerInput {
  x: number;
  y: number;
  jog: boolean;
  hop: boolean;
  carry: boolean;
  use: boolean;
}

export function walkerInput(frame: IntentFrame): WalkerInput {
  return {
    x: axis(frame, "moveX"),
    y: axis(frame, "moveY"),
    jog: held(frame, "jog"),
    hop: hit(frame, "hop"),
    carry: hit(frame, "carry"),
    use: hit(frame, "use"),
  };
}

export interface Walker extends MoverState {
  gate: JumpGate;
  carrying: boolean;
}

export function makeWalker(spawn: Vec3, facing = 0): Walker {
  return {
    pos: { ...spawn },
    vel: { x: 0, y: 0, z: 0 },
    carry: { x: 0, y: 0, z: 0 },
    facing,
    grounded: true,
    floating: false,
    fallFrom: spawn.y,
    groundBody: null,
    gate: { buf: 0, coyote: 0 },
    carrying: false,
  };
}

export const WALKER_MOVER: MoverSpec = {
  radius: 0.3,
  half: 0.5,
  filter: groups(GROUP.CHAR, 0xff_ff),
  rayFilter: groups(GROUP.CHAR, GROUP.STATIC),
  maxClimb: 40,
  minSlide: 46,
  step: { height: 0.35, width: 0.1 },
  snap: 0.3,
  mass: 70,
  gravity: GRAVITY,
  press: 0.5,
};

export const FIELD_LOCOMOTION: LocomotionPolicy<Walker, WalkerInput> = {
  before: (state, inp, camYaw, dt) => {
    if (inp.carry) {
      state.carrying = !state.carrying;
    }
    const wish = stickWish(inp.x, inp.y, camYaw);
    const pace =
      (inp.jog ? JOG : WALK) * (state.carrying ? LOADED : 1) * wish.mag;
    accelToward(
      state.vel,
      wish.x * pace,
      wish.z * pace,
      state.grounded ? ACC : AIR,
      dt
    );
    if (wish.mag > 0.1) {
      state.facing = turnToward(state.facing, wish.x, wish.z, TURN, dt);
    }
    if (jumpGate(state.gate, inp.hop && !state.carrying, state.grounded, dt)) {
      state.vel.y = HOP_V;
      state.grounded = false;
    }
    state.vel.y = Math.max(-30, state.vel.y - GRAVITY * dt);
    return true;
  },
};
