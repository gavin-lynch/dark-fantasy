// The psx renderer keeps its own copy of the seeded generator (it imports
// nothing, not even core); every other painter and builder draws from core's.
// The two must be one stream, or a texture painted on either side would diff.
import { expect, test } from "bun:test";
import { rng as coreRng } from "@df/core/math/random.ts";
import { rng as psxRng } from "../../src/psx/authoring/clut.ts";

test("psx's rng and core's rng are the same stream", () => {
  for (const seed of [0, 1, 7, 808, 2024, 0xff_ff_ff_ff, -3, 1.5]) {
    const a = coreRng(seed),
      b = psxRng(seed);
    for (let i = 0; i < 500; i += 1) {
      expect(a()).toBe(b());
    }
  }
});
