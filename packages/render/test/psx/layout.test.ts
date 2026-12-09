// The frame's view box: the largest 4:3 that fits, centred, and the upright (tall) growth into the reserved room.
import { expect, test } from "bun:test";
import { fitView } from "../../src/psx/passes/layout.ts";

test("a wide box pillarboxes the 4:3 picture, centred", () => {
  expect(fitView(1920, 1080, 1, null)).toEqual({
    x: 240,
    y: 0,
    w: 1440,
    h: 1080,
  });
});

test("a 4:3 box fills exactly", () => {
  expect(fitView(640, 480, 1, null)).toEqual({ x: 0, y: 0, w: 640, h: 480 });
});

test("upright, tall off: letterboxed 4:3, centred", () => {
  expect(fitView(400, 800, 0, null)).toEqual({ x: 0, y: 250, w: 400, h: 300 });
});

test("upright, tall on: grows toward square inside the reserved room", () => {
  const reserve = () => ({ top: 100, bottom: 200 });
  expect(fitView(400, 800, 1, reserve)).toEqual({
    x: 0,
    y: 250,
    w: 400,
    h: 400,
  });
});

test("the reserve is only asked when the box is upright and tall is on", () => {
  let asked = 0;
  const reserve = () => {
    asked += 1;
    return { top: 0, bottom: 0 };
  };
  fitView(1920, 1080, 1, reserve);
  fitView(400, 800, 0, reserve);
  expect(asked).toBe(0);
  fitView(400, 800, 1, reserve);
  expect(asked).toBe(1);
});
