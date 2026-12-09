// The water's two homes agree: psx's "wave" vertex chunk moves the water by
// the same sines core's WATER_WAVE gives the simulation (what the knight
// swims in and the boats float on). Read as text, so psx stays walled and
// the shader's bytes are untouched.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WATER_WAVE } from "@df/core/env/wave.ts";

const chunk = readFileSync(
  join(import.meta.dir, "../../src/psx/shaders/material.ts"),
  "utf8"
);
const glsl = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

describe("wave", () => {
  test("the shader's sines are WATER_WAVE's", () => {
    const { a, b } = WATER_WAVE;
    const first = `sin(uTime * ${glsl(a.t)} + worldPos.x * ${glsl(a.x)} + worldPos.z * ${glsl(a.z)})`,
      second = `sin(uTime * ${glsl(b.t)} - worldPos.x * ${glsl(-b.x)} + worldPos.z * ${glsl(b.z)}) * ${glsl(b.w)}`;
    expect(chunk).toContain(first);
    expect(chunk).toContain(second);
  });
});
