// The draw flags are pure GL state — a headless ShaderMaterial can hold
// them, so this needs no renderer, no canvas, no browser.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { applyDrawFlags } from "../../src/psx/context/context.ts";

const flags = (opts: Parameters<typeof applyDrawFlags>[1]) => {
  const material = new THREE.ShaderMaterial();
  applyDrawFlags(material, opts);
  return material;
};

test("decal polygon-offsets into the wall, scaled by strength", () => {
  const decal = flags({ decal: true });
  expect(decal.polygonOffset).toBe(true);
  expect(decal.polygonOffsetFactor).toBe(-2);
  expect(decal.polygonOffsetUnits).toBe(-8);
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
