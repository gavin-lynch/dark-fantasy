// The chunks the game's features land in must be invisible until switched
// on — that is what keeps the parity contract (default = three-psx) while
// dark-fantasy's model accumulates. These tests pin the gating itself.
import { expect, test } from "bun:test";
import type { Features } from "../src/shaders.ts";
import { composeFragment, DEFAULT_FEATURES } from "../src/shaders.ts";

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
