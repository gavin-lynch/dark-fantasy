// The camera framing maths and the sine walk's legs: plain numbers in and
// out, pinned so the camera policies and the walk cycles can lean on them.
import { describe, expect, test } from "bun:test";
import { legGait } from "../src/anim/pose.ts";
import {
  applyYawPull,
  boomStep,
  focusOf,
  followStep,
  orbitDir,
} from "../src/camera/framing.ts";

const v = (x = 0, y = 0, z = 0) => ({ x, y, z });

describe("framing", () => {
  test("orbitDir is a unit vector: yaw 0 looks back along +z, pitch lifts it", () => {
    const flat = orbitDir(0, 0, v());
    expect(flat.x).toBeCloseTo(0);
    expect(flat.y).toBeCloseTo(0);
    expect(flat.z).toBeCloseTo(1);
    const up = orbitDir(Math.PI / 2, Math.PI / 4, v());
    expect(Math.hypot(up.x, up.y, up.z)).toBeCloseTo(1);
    expect(up.x).toBeCloseTo(Math.SQRT1_2);
    expect(up.y).toBeCloseTo(Math.SQRT1_2);
  });
  test("a plain yaw pull eases the short way round", () => {
    const state = { yaw: 3, yawVel: 0 };
    applyYawPull(state, { toward: -3, rate: 5 }, 1 / 60);
    expect(state.yaw).toBeGreaterThan(3); // across +pi, not back through 0
    expect(state.yawVel).toBe(0);
  });
  test("a sprung yaw pull builds speed, capped", () => {
    const state = { yaw: 0, yawVel: 0 };
    const pull = {
      toward: 10,
      rate: 0,
      spring: { k: 20, maxSpeed: 2 },
    };
    applyYawPull(state, pull, 0.1);
    expect(state.yawVel).toBe(2);
    expect(state.yaw).toBeCloseTo(0.2);
  });
  test("the boom snaps in to a wall and eases back out", () => {
    expect(boomStep(5, 2, 3, 1 / 60)).toBe(2);
    const out = boomStep(2, 5, 3, 1 / 60);
    expect(out).toBeGreaterThan(2);
    expect(out).toBeLessThan(5);
  });
  test("follow eases toward the target and never trails more than maxDrop", () => {
    const target = v(0, 10, 0);
    followStep(target, v(1, 0, 1), { xz: 10, y: 1, maxDrop: 2 }, 1 / 60);
    expect(target.x).toBeGreaterThan(0);
    expect(target.x).toBe(target.z);
    expect(target.y).toBe(2);
  });
  test("the focus is the followed point plus any lead", () => {
    expect(focusOf(v(1, 2, 3), undefined, v())).toEqual(v(1, 2, 3));
    expect(focusOf(v(1, 2, 3), v(0.5, 0, -1), v())).toEqual(v(1.5, 2, 2));
  });
});

describe("legGait", () => {
  test("the thighs swing opposite; mid-stride the leading knee bends", () => {
    const at0 = legGait(0, 0.5, 0.08, 0.05, 1);
    expect(at0.thighL).toBeCloseTo(0);
    expect(at0.thighR).toBeCloseTo(0);
    expect(at0.kneeL).toBeCloseTo(0.08 + 0.85);
    expect(at0.kneeR).toBeCloseTo(0.08);
    expect(at0.bob).toBeCloseTo(0.4 * 0.05);
    const quarter = legGait(Math.PI / 2, 0.5, 0.08, 0.05, 1);
    expect(quarter.thighL).toBeCloseTo(-0.5);
    expect(quarter.thighR).toBeCloseTo(0.5);
    expect(quarter.bob).toBeCloseTo(-0.6 * 0.05);
  });
  test("k scales the motion; standing still leaves only the knees' rest bend", () => {
    const still = legGait(1.3, 0.5, 0.04, 0.04, 0);
    expect(Math.abs(still.thighL)).toBe(0);
    expect(still.kneeL).toBe(0.04);
    expect(still.kneeR).toBe(0.04);
    expect(Math.abs(still.bob)).toBe(0);
  });
});
