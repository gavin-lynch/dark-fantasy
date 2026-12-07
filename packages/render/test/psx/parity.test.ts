// Parity: the default feature set must assemble what three-psx ships —
// modulo comments and whitespace, since the chunks carry their own prose.
// This is the port's contract: faithful first, then dark-fantasy features
// are added as new fragments, and everything after this line is divergence
// by deliberate choice, never drift by accident.
import { existsSync } from "node:fs";
import { expect, test } from "bun:test";
import {
  composeBlitFragment,
  composeBlitVertex,
  composeFragment,
  composeVertex,
} from "../../src/psx/compose/glsl/compose.ts";

// the sibling checkout of the upstream library (~/projects/games/three-psx)
const upstream = `${import.meta.dir}/../../../../../three-psx/src/shaders.ts`;
const have = existsSync(upstream);

const norm = (shader: string) =>
  shader
    .split("\n")
    .map((line) => line.replace(/\/\/.*$/, "").trim())
    .filter((line) => line !== "")
    .join(" ");

// the upstream module exports the shipped shader strings; importing a .ts
// outside this package is fine here (bun runs it directly; tsc only sees it
// through the dynamic import's `any`)
const src = have ? ((await import(upstream)) as Record<string, string>) : null;

const cases: [string, () => string, string][] = src
  ? [
      ["PSX_VERTEX", composeVertex, "PSX_VERTEX"],
      ["PSX_FRAGMENT", composeFragment, "PSX_FRAGMENT"],
      ["BLIT_VERTEX", composeBlitVertex, "BLIT_VERTEX"],
      ["BLIT_FRAGMENT", composeBlitFragment, "BLIT_FRAGMENT"],
    ]
  : [];

for (const [name, mine, theirs] of cases) {
  test(`lopoly default assembly matches three-psx: ${name}`, () => {
    const theirsSrc = src?.[theirs] ?? "";
    expect(norm(mine())).toBe(norm(theirsSrc));
  });
}

test("upstream three-psx checkout present for parity", () => {
  // not a failure — just loud, so CI without the sibling knows what it skipped
  if (!have) {
    console.log("(no three-psx sibling checkout: parity cases skipped)");
  }
  expect(true).toBe(true);
});
