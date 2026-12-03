// The chunks the game's features land in must be invisible until switched
// on — that is what keeps the parity contract (default = three-psx) while
// dark-fantasy's model accumulates. These tests pin the gating itself.
import { expect, test } from "bun:test";
import type { Features } from "../src/shaders.ts";
import {
  composeFragment,
  composeVertex,
  DEFAULT_FEATURES,
} from "../src/shaders.ts";

const norm = (s: string) => s.replace(/\s+/g, " ");
const withOn = (more: Partial<Features>): Features => ({
  ...DEFAULT_FEATURES,
  ...more,
});

test("blend stays out of the default fragment shader", () => {
  const src = composeFragment(DEFAULT_FEATURES);
  expect(src).not.toContain("uFogToBlack");
  expect(src).not.toContain("uOut");
});

test("blend adds the hardware alpha and the fog-to-black variant", () => {
  const src = norm(composeFragment(withOn({ blend: true })));
  expect(src).toContain("uniform float uOut;");
  expect(src).toContain("uniform float uFogToBlack;");
  expect(src).toContain("uFogToBlack > 0.5");
  expect(src).toContain("gl_FragColor = vec4(color, uOut);");
  // the plain-mode final alpha is gone, replaced — not appended to
  expect(src).not.toContain("uOpacity * tex.a");
});

test("fogTail stays out of the default vertex shader", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uFogTail");
});

test("fogTail swaps the single band for the two-band fade", () => {
  const src = norm(composeVertex(withOn({ fogTail: true })));
  expect(src).toContain("uniform vec3 uFogTail;");
  expect(src).toContain("(1.0 - uFogTail.x)");
  // the tail variant uses linear screen depth, and replaces the radial one
  expect(src).not.toContain("length((viewMatrix * worldPos).xyz)");
});

test("gte3 stays out of the default shaders", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uGteDir");
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uAmbFloor");
});

test("gte3 replaces the single light and the point light", () => {
  const src = norm(composeVertex(withOn({ gte3: true })));
  expect(src).toContain("uGteCol[0] * max(dot(gteNormal, uGteDir[0]), 0.0)");
  expect(src).toContain("vec3(uAmbFloor)");
  // the gouraud path it replaces is gone entirely — not appended to
  expect(src).not.toContain("uLightColor * diff");
  expect(src).not.toContain("uPointRange > 0.0");
  // and the varying it shares is declared exactly once
  expect(src.match(/varying vec3 vLight;/g)?.length).toBe(1);
});
