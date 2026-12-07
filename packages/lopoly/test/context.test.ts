// The draw flags are pure GL state — a headless ShaderMaterial can hold
// them, so this needs no renderer, no canvas, no browser.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { applyDrawFlags } from "../src/context/context.ts";

const flags = (opts: Parameters<typeof applyDrawFlags>[1]) => {
  const m = new THREE.ShaderMaterial();
  applyDrawFlags(m, opts);
  return m;
};

test("decal polygon-offsets into the wall, scaled by strength", () => {
  const on = flags({ decal: true });
  expect(on.polygonOffset).toBe(true);
  expect(on.polygonOffsetFactor).toBe(-2);
  expect(on.polygonOffsetUnits).toBe(-8);
  // a thicker surface sinks deeper — the game's numeric form
  expect(flags({ decal: 2 }).polygonOffsetUnits).toBe(-16);
  // and absent, three's defaults stand
  const plain = flags({});
  expect(plain.polygonOffset).toBe(false);
  expect(plain.depthTest).toBe(true);
  expect(plain.depthWrite).toBe(true);
});

test("the depth opt-outs only ever turn off", () => {
  expect(flags({ depthTest: false }).depthTest).toBe(false);
  expect(flags({ depthTest: true }).depthTest).toBe(true);
  expect(flags({ depthWrite: false }).depthWrite).toBe(false);
  expect(flags({ depthWrite: true }).depthWrite).toBe(true);
});
