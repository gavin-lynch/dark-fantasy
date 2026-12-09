// Buoyancy against the waves: a point is lifted only under the surface, and the surface rests at the level the
// world gives it (not at 0).
import { expect, test } from "bun:test";
import type * as RapierNS from "@dimforge/rapier3d-compat";
import { buoy } from "../src/water.ts";

const spec = { pts: [[0, 0, 0]], k: 1, h: 0.5 };
const bodyAt = (y: number) => {
  const lifts: number[] = [];
  const body = {
    translation: () => ({ x: 0, y, z: 0 }),
    rotation: () => ({ x: 0, y: 0, z: 0, w: 1 }),
    mass: () => 1,
    applyImpulseAtPoint: (impulse: { y: number }) => lifts.push(impulse.y),
  } as unknown as RapierNS.RigidBody;
  return { body, lifts };
};

test("a point well above the waves is not lifted; one well under is", () => {
  const above = bodyAt(1);
  expect(buoy(above.body, spec, 1 / 60, 0)).toBe(0);
  const under = bodyAt(-1);
  expect(buoy(under.body, spec, 1 / 60, 0)).toBe(1);
  expect(under.lifts[0]).toBeGreaterThan(0);
});

test("the surface rests at the given level", () => {
  const raised = bodyAt(4);
  expect(buoy(raised.body, spec, 1 / 60, 0)).toBe(0);
  expect(buoy(raised.body, spec, 1 / 60, 0, 5)).toBe(1);
});
