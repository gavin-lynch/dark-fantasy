// Duskmourne: the far castle on its rock spire, with its towers, its keep and the violet beacon.
import * as THREE from "three";
import { DUSK } from "../../content/far-places.ts";
import type { FarCtx } from "./ctx.ts";
import { keepWindows, spire, tower, windowOn } from "./pieces.ts";
import { ringAngle } from "@df/core/math/ring.ts";

export function duskBase(ctx: FarCtx) {
  const { H, landBuilder, rand } = ctx;
  // --- Duskmourne: a castle on a rock spire to the north-east, a violet beacon burning on its tallest tower ---
  const spireBase = { g: H(DUSK.x, DUSK.z) - 4 };
  spire(landBuilder, DUSK.x, DUSK.z, spireBase.g, DUSK.top, 44, 30, rand);
  const { x, z } = DUSK,
    y = DUSK.top;
  landBuilder.prism(x, z, y - 1, y + 14, 25, 25, 10, {
    tile: "castle",
    scale: 4,
    uRep: 20,
    vRep: 4,
  });
  for (let i = 0; i < 20; i += 1) {
    const a = ringAngle(i, 20, 0.5);
    landBuilder.box(
      x + Math.cos(a) * 24 - 1,
      y + 14,
      z + Math.sin(a) * 24 - 1,
      x + Math.cos(a) * 24 + 1,
      y + 16.5,
      z + Math.sin(a) * 24 + 1,
      { tiles: { side: "castle", top: "castleTop" }, scale: 3 }
    );
  }
}

export function duskTowers(ctx: FarCtx) {
  const { landBuilder } = ctx;
  const { x, z } = DUSK,
    y = DUSK.top;
  for (let i = 0; i < 5; i += 1) {
    const angle = ringAngle(i, 5, 0, 0.3),
      towerX = x + Math.cos(angle) * 24,
      towerZ = z + Math.sin(angle) * 24;
    tower(
      landBuilder,
      towerX,
      towerZ,
      y - 2,
      y + 30 + (i % 2) * 6,
      5,
      8,
      "castle",
      "roofTeal",
      12
    );
    for (const k of [0.4, 0.7]) {
      windowOn(
        landBuilder,
        towerX + Math.cos(angle) * 5.05,
        y + 30 * k,
        towerZ + Math.sin(angle) * 5.05,
        [Math.cos(angle), 0, Math.sin(angle)],
        1.2,
        2.2
      );
    }
  }
}

export function duskKeep(ctx: FarCtx) {
  const { landBuilder } = ctx;
  const { x, z } = DUSK,
    y = DUSK.top;
  landBuilder.box(x - 9, y - 1, z - 9, x + 9, y + 44, z + 9, {
    tiles: { side: "castle", top: "castleTop" },
    scale: 4,
  });
  keepWindows(landBuilder, x, y, z);
  for (const [cx2, cz2] of [
    [-8, -8],
    [8, -8],
    [-8, 8],
    [8, 8],
  ]) {
    tower(
      landBuilder,
      x + cx2,
      z + cz2,
      y + 44,
      y + 52,
      2.4,
      6,
      "castle",
      "roofTeal",
      8
    );
  }
}

export function duskBeacon(ctx: FarCtx) {
  const { landBuilder, lights } = ctx;
  const { x, z } = DUSK,
    y = DUSK.top;
  tower(landBuilder, x, z, y + 44, y + 66, 4.2, 8, "castle", null, 0); // the beacon tower: open on top, the violet fire in it
  for (let i = 0; i < 8; i += 1) {
    const a = ringAngle(i, 8, 0.5);
    landBuilder.box(
      x + Math.cos(a) * 4 - 0.7,
      y + 66,
      z + Math.sin(a) * 4 - 0.7,
      x + Math.cos(a) * 4 + 0.7,
      y + 68.5,
      z + Math.sin(a) * 4 + 0.7,
      { tiles: { side: "castle", top: "castleTop" }, scale: 3 }
    );
  }
  windowOn(landBuilder, x, y + 58, z + 4.3, [0, 0, 1], 1.4, 3);
  windowOn(landBuilder, x - 4.3, y + 58, z, [-1, 0, 0], 1.4, 3);
  windowOn(landBuilder, x, y + 58, z - 4.3, [0, 0, -1], 1.4, 3);
  lights.push({
    p: [x, y + 20, z - 30],
    col: new THREE.Color("#c070ff"),
    k: 0.8,
    r: 40,
  });
}
