// A second walker on kit's kinematic mover: a squad captain in Hon-Meo's
// manner, not the knight. It walks or jogs at an even pace, turns smoothly
// toward the stick, hops a little (not while carrying), and slows under a
// load. No roll, no sword, no water: the same mover, a different policy.
import { G, GRAVITY, groups } from "@df/engine/physics.ts";
import type { Vec3 } from "@df/engine/camera.ts";
import type {
  JumpGate,
  LocomotionPolicy,
  MoverState,
} from "@df/engine/locomotion.ts";
import {
  accelToward,
  jumpGate,
  stickWish,
  turnToward,
} from "@df/engine/locomotion.ts";
import type { IntentFrame } from "@df/engine/intents.ts";
import { axis, held, hit } from "@df/engine/intents.ts";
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

export function walkerInput(f: IntentFrame): WalkerInput {
  return {
    x: axis(f, "moveX"),
    y: axis(f, "moveY"),
    jog: held(f, "jog"),
    hop: hit(f, "hop"),
    carry: hit(f, "carry"),
    use: hit(f, "use"),
  };
}

export interface Walker extends MoverState {
  gate: JumpGate;
  carrying: boolean;
}

export function makeWalker(at: Vec3, facing = 0): Walker {
  return {
    pos: { ...at },
    vel: { x: 0, y: 0, z: 0 },
    carry: { x: 0, y: 0, z: 0 },
    facing,
    grounded: true,
    floating: false,
    fallFrom: at.y,
    groundBody: null,
    gate: { buf: 0, coyote: 0 },
    carrying: false,
  };
}

export const WALKER_MOVER: MoverSpec = {
  radius: 0.3,
  half: 0.5,
  filter: groups(G.CHAR, 0xff_ff),
  rayFilter: groups(G.CHAR, G.STATIC),
  maxClimb: 40,
  minSlide: 46,
  step: { height: 0.35, width: 0.1 },
  snap: 0.3,
  mass: 70,
  gravity: GRAVITY,
  press: 0.5,
};

export const FIELD_LOCOMOTION: LocomotionPolicy<Walker, WalkerInput> = {
  before: (s, inp, camYaw, dt) => {
    if (inp.carry) {
      s.carrying = !s.carrying;
    }
    const w = stickWish(inp.x, inp.y, camYaw);
    const pace = (inp.jog ? JOG : WALK) * (s.carrying ? LOADED : 1) * w.mag;
    accelToward(s.vel, w.x * pace, w.z * pace, s.grounded ? ACC : AIR, dt);
    if (w.mag > 0.1) {
      s.facing = turnToward(s.facing, w.x, w.z, TURN, dt);
    }
    if (jumpGate(s.gate, inp.hop && !s.carrying, s.grounded, dt)) {
      s.vel.y = HOP_V;
      s.grounded = false;
    }
    s.vel.y = Math.max(-30, s.vel.y - GRAVITY * dt);
    return true;
  },
};
