// The mode stack and the hit-feel meters: small state machines the shell and
// the HUD read every frame, pinned so a title can rely on their order.
import { describe, expect, test } from "bun:test";
import { Feedback } from "@df/core/fx/feedback.ts";
import { ModeStack } from "@df/core/shell/modes.ts";

type Mode = "title" | "play" | "paused" | "finale";

describe("ModeStack", () => {
  test("push and pop come back to the mode underneath, telling onChange", () => {
    const heard: [Mode, Mode][] = [];
    const modes = new ModeStack<Mode>("play", (top, prev) =>
      heard.push([top, prev])
    );
    modes.push("paused");
    expect(modes.top).toBe("paused");
    expect(modes.depth).toBe(2);
    modes.pop();
    expect(modes.is("play")).toBe(true);
    expect(heard).toEqual([
      ["paused", "play"],
      ["play", "paused"],
    ]);
  });
  test("the bottom mode never pops", () => {
    const heard: Mode[] = [];
    const modes = new ModeStack<Mode>("title", (top) => heard.push(top));
    modes.pop();
    expect(modes.top).toBe("title");
    expect(heard).toEqual([]);
  });
  test("reset leaves one mode, alone", () => {
    const modes = new ModeStack<Mode>("play");
    modes.push("paused");
    modes.reset("finale");
    expect(modes.depth).toBe(1);
    expect(modes.top).toBe("finale");
  });
});

describe("Feedback", () => {
  const rates = { shake: 2, pickup: 1, hurt: 3, heal: 1.5 };
  test("a hit freezes the world for its seconds, counted on the steps that simulate", () => {
    const feedback = new Feedback(rates);
    feedback.hit(0.04);
    expect(feedback.freezeTick(1 / 60)).toBe(true);
    expect(feedback.freezeTick(1 / 60)).toBe(true);
    expect(feedback.freezeTick(1 / 60)).toBe(true);
    expect(feedback.freezeTick(1 / 60)).toBe(false);
  });
  test("a stop of exactly n frames freezes n, not n + 1", () => {
    const feedback = new Feedback(rates);
    feedback.hit(0.05);
    expect(feedback.freezeTick(1 / 60)).toBe(true);
    expect(feedback.freezeTick(1 / 60)).toBe(true);
    expect(feedback.freezeTick(1 / 60)).toBe(true);
    expect(feedback.freezeTick(1 / 60)).toBe(false);
  });
  test("a weaker shake never cuts a stronger one short", () => {
    const feedback = new Feedback(rates);
    feedback.hit(0, 0.3);
    feedback.shakeBy(0.1);
    expect(feedback.shake).toBe(0.3);
  });
  test("jitter moves the camera only while there is shake, which then falls", () => {
    const feedback = new Feedback(rates);
    const still = { x: 1, y: 2, z: 3 };
    feedback.jitter(still, 0.1);
    expect(still).toEqual({ x: 1, y: 2, z: 3 });
    feedback.shakeBy(0.4);
    feedback.jitter(still, 0.1);
    expect(feedback.shake).toBeCloseTo(0.2);
  });
  test("the meters fall at their own rates, and not below 0", () => {
    const feedback = new Feedback(rates);
    feedback.flash("pickup");
    feedback.flash("hurt", 0.6);
    feedback.flash("heal");
    feedback.tick(0.5);
    feedback.tickMeters(0.5);
    expect(feedback.pickup).toBeCloseTo(0.5);
    expect(feedback.hurt).toBe(0);
    expect(feedback.heal).toBeCloseTo(0.25);
  });
});
