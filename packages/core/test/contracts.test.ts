// The three-free contracts are the engine's promise to every title: plain
// data in, plain data out. These tests pin their behaviour so the package
// re-cut can move them without changing what they do.
import { describe, expect, test } from "bun:test";
import type { KeyActions } from "../src/input/bindings.ts";
import type { EnvState } from "../src/env/env.ts";
import { mixEnv, sampleEnv } from "../src/env/env.ts";
import { EventRouter } from "../src/time/events.ts";
import { decay, jolt, kick } from "../src/anim/feel.ts";
import type { InputMap } from "../src/input/intents.ts";
import { axis, composeIntents, held, hit } from "../src/input/intents.ts";
import {
  accelToward,
  contactBand,
  jumpGate,
  stickWish,
  turnAt,
  turnToward,
} from "../src/motion/locomotion.ts";
import { damp, lerp, wrapA } from "../src/math/scalar.ts";
import { Timer } from "../src/time/timer.ts";
import { Waypath } from "../src/motion/paths.ts";
import { cycle, mixPose, prepareClip, sampleClip } from "../src/anim/pose.ts";
import { ease } from "../src/math/scalar.ts";
import { Clock } from "../src/time/clock.ts";
import { Scheduler } from "../src/time/scheduler.ts";
import { envelope, Timeline } from "../src/time/timeline.ts";
import {
  add,
  cross,
  dot,
  len,
  lerp3,
  mul,
  norm,
  sub,
} from "../src/math/vec3.ts";
import { smoothstep } from "../src/math/scalar.ts";
import { clamp } from "../src/math/scalar.ts";
import {
  contains,
  crosses,
  nearest,
  VolumeField,
} from "../src/volumes/volumes.ts";

describe("v3 and motion maths", () => {
  test("vector helpers", () => {
    expect(sub([3, 2, 1], [1, 1, 1])).toEqual([2, 1, 0]);
    expect(add([1, 2, 3], [1, 1, 1])).toEqual([2, 3, 4]);
    expect(mul([1, 2, 3], 2)).toEqual([2, 4, 6]);
    expect(dot([1, 0, 0], [0, 1, 0])).toBe(0);
    expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(len([3, 4, 0])).toBe(5);
    expect(norm([0, 0, 0])).toEqual([0, 0, 0]);
    expect(norm([0, 2, 0])).toEqual([0, 1, 0]);
    expect(lerp3([0, 0, 0], [2, 4, 6], 0.5)).toEqual([1, 2, 3]);
  });

  test("scalars", () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(lerp(2, 4, 0.25)).toBe(2.5);
    expect(damp(0, 1)).toBe(0);
    expect(damp(10, 1)).toBeCloseTo(1 - Math.exp(-10));
    expect(wrapA(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(ease(0.5)).toBe(0.5);
  });

  test("Timer fires on expiry and rearms", () => {
    const timer = new Timer(1, 0.5);
    expect(timer.tick(0.25)).toBe(false);
    expect(timer.tick(0.25)).toBe(true);
    expect(timer.t).toBe(1);
  });
});

describe("clock", () => {
  // the frame loop main.ts ran before the clock existed, verbatim
  function legacyLoop(start: number) {
    const DT = 1 / 60;
    let last = start,
      acc = DT,
      racc = 1;
    return (now: number, fps30: boolean) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      acc += dt;
      racc += dt;
      let steps = 0;
      while (acc >= DT && steps < 6) {
        acc -= DT;
        steps += 1;
      }
      if (steps === 6) {
        acc = 0;
      }
      const every = fps30 ? 1 / 30 - 0.004 : 0;
      let render = false;
      if (racc >= every) {
        racc = fps30 ? Math.min(racc - 1 / 30, 1 / 30) : 0;
        if (racc < 0) {
          racc = 0;
        }
        render = true;
      }
      return { steps, render };
    };
  }

  test("matches the legacy loop frame for frame, 30 and 60 fps, through a stall", () => {
    const legacy = legacyLoop(1000);
    const clock = new Clock(1000);
    let now = 1000;
    let seed = 7;
    const jitter = () => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
    for (let frame = 0; frame < 2000; frame += 1) {
      now += frame === 900 ? 750 : 12 + jitter() * 10;
      const fps30 = frame % 600 < 300;
      clock.renderEvery = fps30 ? 1 / 30 : 0;
      expect(clock.advance(now)).toEqual(legacy(now, fps30));
    }
  });

  test("the first frame always updates and draws", () => {
    expect(new Clock(0, { renderEvery: 1 / 30 }).advance(0)).toEqual({
      steps: 1,
      render: true,
    });
  });

  test("a stall is capped and its debt forgiven", () => {
    const clock = new Clock(0);
    clock.advance(0);
    expect(clock.advance(5000).steps).toBe(6);
    expect(clock.advance(5001).steps).toBe(0);
  });
});

describe("feel", () => {
  test("kick never cuts a stronger meter short; decay floors at 0", () => {
    expect(kick(0.8, 0.3)).toBe(0.8);
    expect(kick(0.2, 0.3)).toBe(0.3);
    expect(decay(0.5, 2, 1)).toBe(0);
  });

  test("jolt scatters in place by up to half the amount", () => {
    const point = { x: 0, y: 0, z: 0 };
    jolt(point, 2, () => 1);
    expect(point).toEqual({ x: 1, y: 1, z: 1 });
  });
});

describe("time", () => {
  test("Scheduler runs systems in order, honouring when", () => {
    const ran: string[] = [];
    new Scheduler()
      .add({ update: () => ran.push("a") })
      .add({ when: (ctx) => ctx.playing, update: () => ran.push("b") })
      .run({ dt: 1 / 60, t: 0, playing: false });
    expect(ran).toEqual(["a"]);
  });

  test("Timeline fires cues once, runs spans, then ends", () => {
    const log: string[] = [];
    let k = -1;
    let ended = 0;
    const timeline = new Timeline(
      [
        { at: 0.5, fire: () => log.push("cue") },
        {
          from: 0,
          to: 2,
          run: (progress) => {
            k = progress;
          },
        },
      ],
      {
        end: 2,
        onEnd: () => {
          ended += 1;
        },
      }
    );
    expect(timeline.started).toBe(false);
    expect(timeline.start()).toBe(true);
    expect(timeline.start()).toBe(false);
    expect(timeline.started).toBe(true);
    timeline.update(1);
    timeline.update(0.5);
    expect(log).toEqual(["cue"]);
    expect(k).toBe(0.75);
    expect(timeline.ended).toBe(false);
    timeline.update(0.5);
    expect(ended).toBe(1);
    expect(timeline.ended).toBe(true);
    expect(timeline.started).toBe(true);
  });

  test("envelope rises, holds and falls back to 0", () => {
    expect(envelope(0, 1, 1, 1)).toBe(0);
    expect(envelope(1.5, 1, 1, 1)).toBe(1);
    expect(envelope(3, 1, 1, 1)).toBe(0);
  });

  test("EventRouter routes records by flag and empties the queue", () => {
    const seen: string[] = [];
    const queue = [{ hit: true }, { died: true }, { hit: true, died: true }];
    new EventRouter<{ hit?: boolean; died?: boolean }>()
      .on("hit", () => seen.push("hit"))
      .on("died", () => seen.push("died"))
      .drain(queue);
    expect(seen).toEqual(["hit", "died", "hit", "died"]);
    expect(queue).toHaveLength(0);
  });
});

describe("volumes", () => {
  const box = { name: "room", x0: 0, x1: 2, z0: 0, z1: 2, y1: 3 };

  test("contains: box, disc and height band", () => {
    expect(contains(box, { x: 1, y: 0, z: 1 })).toBe(true);
    expect(contains(box, { x: 1, y: 4, z: 1 })).toBe(false);
    expect(
      contains({ round: { x: 0, z: 0, r: 1 } }, { x: 0.5, y: 0, z: 0 })
    ).toBe(true);
    expect(contains({ x0: 0, x1: 1 }, { x: 0.5, y: 0, z: 0.5 })).toBe(false);
  });

  test("crosses samples the interior of a segment", () => {
    expect(crosses(box, { x: -1, y: 1, z: 1 }, { x: 3, y: 1, z: 1 })).toBe(
      true
    );
    expect(crosses(box, { x: -1, y: 1, z: 5 }, { x: 3, y: 1, z: 5 })).toBe(
      false
    );
  });

  test("VolumeField reports edges and eases weights", () => {
    const field = new VolumeField([box]);
    const enter = field.update({ x: 1, y: 0, z: 1 }, 1);
    expect(enter.entered).toEqual([box]);
    expect(enter.best).toBe(box);
    const leave = field.update({ x: 9, y: 0, z: 9 }, 0);
    expect(leave.exited).toEqual([box]);
  });

  test("nearest picks the closest eligible candidate within reach", () => {
    const spots = [
      { x: 3, z: 0, open: true },
      { x: 1, z: 0, open: false },
      { x: 2, z: 0, open: true },
    ];
    const pick = nearest(
      { x: 0, z: 0 },
      spots,
      2.5,
      (spot) => spot,
      (spot) => spot.open
    );
    expect(pick).toBe(spots[2]);
  });
});

describe("environment", () => {
  const night: EnvState = {
    sunDir: { x: 0, y: 1, z: 0 },
    sun: { r: 0, g: 0, b: 0 },
    sunK: 0,
    fillDir: { x: 1, y: 0, z: 0 },
    fill: { r: 0, g: 0, b: 0 },
    fillK: 0,
    sky: { r: 0, g: 0, b: 0 },
    skyK: 0,
    fog: { r: 0, g: 0, b: 0 },
    fogFar: 10,
  };
  const day: EnvState = {
    ...night,
    sunDir: { x: 1, y: 0, z: 0 },
    sun: { r: 1, g: 1, b: 1 },
    sunK: 1,
    fogFar: 30,
  };

  test("mixEnv blends numbers and renormalises directions", () => {
    const half = mixEnv(night, day, 0.5);
    expect(half.sunK).toBe(0.5);
    expect(half.fogFar).toBe(20);
    expect(Math.hypot(half.sunDir.x, half.sunDir.y, half.sunDir.z)).toBeCloseTo(
      1
    );
    expect(half.fillDir).toEqual(night.fillDir);
  });

  test("sampleEnv holds past either end", () => {
    const keys: [number, EnvState][] = [
      [0, night],
      [10, day],
    ];
    expect(sampleEnv(keys, -5)).toBe(night);
    expect(sampleEnv(keys, 50)).toBe(day);
    expect(sampleEnv(keys, 5).sunK).toBe(0.5);
  });
});

describe("locomotion", () => {
  test("stickWish turns stick forward into camera forward", () => {
    const wish = stickWish(0, 1, 0);
    expect(wish.x).toBeCloseTo(0);
    expect(wish.z).toBeCloseTo(-1);
    expect(wish.mag).toBe(1);
  });

  test("accelToward is rate limited", () => {
    const vel = { x: 0, y: 0, z: 0 };
    accelToward(vel, 10, 0, 2, 1);
    expect(vel.x).toBe(2);
  });

  test("turnToward eases the heading", () => {
    expect(turnToward(0, 1, 0, 0, 1)).toBe(0);
    expect(turnToward(0, 1, 0, 1e9, 1)).toBeCloseTo(Math.PI / 2);
  });

  test("turnAt turns at most rate·dt, the short way round", () => {
    expect(turnAt(0, 1, 2, 0.1)).toBeCloseTo(0.2);
    expect(turnAt(0, 0.05, 2, 0.1)).toBeCloseTo(0.05);
    expect(turnAt(3, -3, 2, 0.1)).toBeCloseTo(3.2);
  });

  test("contactBand splits feet, side and head", () => {
    expect(contactBand(0.1, 2)).toBe("feet");
    expect(contactBand(1, 2)).toBe("side");
    expect(contactBand(1.9, 2)).toBe("head");
  });

  test("jumpGate buffers presses and remembers ground", () => {
    const gate = { buf: 0, coyote: 0 };
    expect(jumpGate(gate, false, true, 0.016)).toBe(false);
    expect(jumpGate(gate, true, false, 0.016)).toBe(true);
    expect(jumpGate(gate, true, false, 0.016)).toBe(false);
  });
});

describe("pose", () => {
  test("cycle passes through its keys and wraps", () => {
    const keys: [number, number][] = [
      [0, 0],
      [0.5, 1],
    ];
    expect(cycle(keys, 0)).toBeCloseTo(0);
    expect(cycle(keys, 0.5)).toBeCloseTo(1);
    expect(cycle(keys, 1.5)).toBeCloseTo(1);
  });

  test("mixPose lays one pose over another by weight", () => {
    const base = { arm: 0, leg: 0 };
    mixPose(base, { arm: 1, leg: 1 }, 0.5, ["arm"]);
    expect(base).toEqual({ arm: 0.5, leg: 0 });
  });

  test("prepareClip fills channels and sampleClip eases between keys", () => {
    const clip = prepareClip({
      keys: [
        [0, { arm: 0, leg: null as unknown as number }],
        [1, { arm: 1, leg: 2 }],
      ],
    });
    expect(clip.chans).toEqual(["arm", "leg"]);
    expect(sampleClip(clip, 0.5)).toEqual({ arm: 0.5, leg: 2 });
    expect(sampleClip(clip, 1)).toEqual({ arm: 1, leg: 2 });
  });
});

describe("paths", () => {
  test("Waypath waits, walks, then arrives", () => {
    const path = new Waypath([
      { x: 0, z: 0, wait: 0.1 },
      { x: 1, z: 0, wait: 5 },
    ]);
    const pos = { x: 0, y: 0, z: 0 };
    const ground = () => 0;
    expect(path.step(pos, 0.2, 1, ground).sp).toBe(0);
    const walk = path.step(pos, 0.5, 1, ground);
    expect(walk.sp).toBe(1);
    expect(walk.heading).toBeCloseTo(Math.PI / 2);
    expect(pos.x).toBeCloseTo(0.5);
  });
});

describe("intents", () => {
  const map: InputMap = {
    keys: { KeyW: { axis: ["moveY", 1] }, Space: { press: "jump" } },
    pad: {
      deadzone: 0.2,
      sticks: [{ axis: "moveX", index: 0, scale: 1 }],
      buttons: { 0: { press: "jump", hold: "jog" } },
    },
    touch: {
      stick: ["moveX", "moveY"],
      buttons: {} as InputMap["touch"]["buttons"],
      lookScale: 2,
    },
    unit: [["moveX", "moveY"]],
  };
  const keys = {
    axis: (name: string) => (name === "moveY" ? 1 : 0),
    held: () => false,
    hit: () => false,
  } as unknown as KeyActions;

  test("composeIntents merges keys and pad, unit-limits the stick", () => {
    const padPrev: boolean[] = [];
    const frame = composeIntents(map, {
      keys,
      pad: { axes: [1], pressed: [true] },
      padPrev,
      touch: null,
      mouseX: 3,
      mouseY: 0,
    });
    expect(Math.hypot(axis(frame, "moveX"), axis(frame, "moveY"))).toBeCloseTo(
      1
    );
    expect(hit(frame, "jump")).toBe(true);
    expect(held(frame, "jog")).toBe(true);
    expect(frame.lookX).toBe(3);
    expect(padPrev).toEqual([true]);
  });

  test("a held pad button is not a fresh press", () => {
    const frame = composeIntents(map, {
      keys,
      pad: { axes: [0.1], pressed: [true] },
      padPrev: [true],
      touch: null,
      mouseX: 0,
      mouseY: 0,
    });
    expect(hit(frame, "jump")).toBe(false);
    expect(axis(frame, "moveX")).toBe(0);
  });
});
