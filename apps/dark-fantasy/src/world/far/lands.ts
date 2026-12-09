// The far lands' ground and growth: the ground rings round the valley, the woods, the far water,
// the high moor with its ruined watchtower and standing stones, and the Weeping Falls.
import * as THREE from "three";
import { CASTLE_STONE } from "../shared/masonry.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import type { MatMesh } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import { DUSK, FALLS, STONES, TARN, WATCH } from "../../content/far-places.ts";
import { rbox } from "@df/render/mesh/shapes.ts";
import type { FarCtx } from "./ctx.ts";
import { farmland, forest, lakeK, outside } from "./heights.ts";
import { groundQuad, ringPoint, spire } from "./pieces.ts";
import { ringAngle } from "@df/core/math/ring.ts";
import { pushLight } from "@df/runtime/rooms/kit.ts";

export function ground(ctx: FarCtx) {
  const { H, landBuilder, rand } = ctx;
  // --- the ground: rings round the valley ---
  const RINGS = [
      -4, 3, 10, 18, 28, 40, 54, 70, 88, 108, 130, 155, 182, 212, 246, 285, 330,
      385, 450, 530, 630, 760, 920,
    ],
    bearings = 256;
  const ring = RINGS.map((dist) =>
    Array.from({ length: bearings }, (_, i) => ringPoint(dist, i, bearings, H))
  );
  for (let k = 0; k < RINGS.length - 1; k += 1) {
    for (let i = 0; i < bearings; i += 1) {
      groundQuad(
        landBuilder,
        rand,
        ring[k][i],
        ring[k][(i + 1) % bearings],
        ring[k + 1][(i + 1) % bearings],
        ring[k + 1][i]
      );
    }
  }
}

export function woods(ctx: FarCtx) {
  const { H, landBuilder, rand } = ctx;
  // --- the woods: low-poly firs, thick behind the keep and across the hills ---
  for (let gridX = -760; gridX < 820; gridX += 10) {
    for (let gridZ = -760; gridZ < 760; gridZ += 10) {
      const x = gridX + (rand() - 0.5) * 8,
        z = gridZ + (rand() - 0.5) * 8,
        dist = outside(x, z);
      if (
        dist < 4 ||
        dist > 360 ||
        forest(x, z) < 0.55 ||
        farmland(x, z) ||
        lakeK(x, z) > 0.05
      ) {
        continue;
      }
      const y = H(x, z);
      if (
        y < 2 ||
        y > 92 ||
        Math.hypot(x - DUSK.x, z - DUSK.z) < 60 ||
        Math.hypot(x - TARN.x, z - TARN.z) < 30
      ) {
        continue;
      }
      const scale = 0.8 + rand() * 0.6,
        height = (9 + rand() * 5) * scale;
      landBuilder.prism(x, z, y - 1.5, y + height, 2.6 * scale, 0, 5, {
        tile: "canopy",
        a0: rand() * 6,
        top: false,
        uRep: 2,
        vRep: 2,
        hint: { k: 0.92 + rand() * 0.16 },
      });
    }
  }
}

export function farWater(ctx: FarCtx) {
  const { waterBuilder } = ctx;
  // --- the far water: the lake runs on beyond the valley's own water ---
  // (the lake's water is one sheet out to the horizon: level.ts; only the tarn's is here)
  waterBuilder.patch(
    [TARN.x - 24, TARN.y, TARN.z + 24],
    [TARN.x + 24, TARN.y, TARN.z + 24],
    [TARN.x + 24, TARN.y, TARN.z - 24],
    [TARN.x - 24, TARN.y, TARN.z - 24],
    {
      tile: "water",
      nu: 4,
      nv: 4,
      uv: "world",
      uDir: [1, 0, 0],
      vDir: [0, 0, -1],
      scale: 4,
      want: [0, 1, 0],
    }
  );
}

export function moor(ctx: FarCtx) {
  const { H, fireBuilder, landBuilder, lights, rand } = ctx;
  // --- the west moor: a ruined watchtower with a beacon fire; a ring of standing stones ---
  const watchTower = { g: H(WATCH.x, WATCH.z) - 0.5 };
  landBuilder.prism(
    WATCH.x,
    WATCH.z,
    watchTower.g - 3,
    watchTower.g + 18,
    5.6,
    5.0,
    10,
    {
      tile: "castle",
      scale: 3,
      top: false,
    }
  );
  landBuilder.prism(
    WATCH.x,
    WATCH.z,
    watchTower.g + 17.5,
    watchTower.g + 18.2,
    5.0,
    5.0,
    10,
    {
      tile: "castleTop",
    }
  );
  for (let i = 0; i < 10; i += 1) {
    if (i === 3 || i === 4) {
      continue; // a fallen stretch of the parapet
    }
    const angle = ringAngle(i, 10, 0.5),
      px = WATCH.x + Math.cos(angle) * 4.6,
      pz = WATCH.z + Math.sin(angle) * 4.6;
    landBuilder.box(
      px - 0.8,
      watchTower.g + 18,
      pz - 0.8,
      px + 0.8,
      watchTower.g + 19.4 + (i % 3) * 0.9,
      pz + 0.8,
      { tiles: CASTLE_STONE, scale: 3 }
    );
  }
  for (let i = 0; i < 6; i += 1) {
    const angle = 0.4 + rand() * 1.4,
      dist = 7 + rand() * 5;
    spire(
      landBuilder,
      WATCH.x + Math.cos(angle) * dist,
      WATCH.z + Math.sin(angle) * dist,
      watchTower.g - 1,
      watchTower.g + 0.8 + rand() * 1.4,
      1.2 + rand(),
      0.6,
      rand,
      "castle"
    );
  }
  fireBuilder.cards(WATCH.x, watchTower.g + 18.2, WATCH.z, 4.2, 5.2, "fire", {
    n: 3,
    hint: {},
  });
  pushLight(lights, [WATCH.x, watchTower.g + 21, WATCH.z], "#ff8a3a", 1.8, 22);
  for (let i = 0; i < 9; i += 1) {
    const angle = ringAngle(i, 9, 0, 0.2),
      x = STONES.x + Math.cos(angle) * 11,
      z = STONES.z + Math.sin(angle) * 11,
      groundY = H(x, z);
    rbox(
      landBuilder,
      [x, groundY + 1.6, z],
      [0.8, 2.9 + (i % 3) * 0.5, 0.5],
      [0.06 * (i % 2 ? 1 : -1), -angle, 0.05],
      { tile: "stone" }
    );
  }
  rbox(
    landBuilder,
    [STONES.x, H(STONES.x, STONES.z) + 0.5, STONES.z],
    [1.8, 0.8, 1.0],
    [0, 0.3, 0],
    { tile: "stone" }
  );
  pushLight(
    lights,
    [STONES.x, H(STONES.x, STONES.z) + 2, STONES.z],
    "#6ae8d0",
    1.5,
    16
  );
  return { watchTower };
}

export function falls(ctx: FarCtx) {
  const { atlas, group, landBuilder } = ctx;
  // --- the Weeping Falls, pouring off the scarp into a tarn at the head of the gorge's valley ---
  for (let i = 0; i < 8; i += 1) {
    const a0 = Math.PI * (0.12 + i * 0.095),
      a1 = a0 + Math.PI * 0.095,
      radius = 26,
      wob = (k: number) => 2 * Math.sin(k * 3.1);
    const scarpPt = (a: number, y: number) => [
      FALLS.x + Math.cos(a) * (radius + wob(a + y)),
      y,
      FALLS.z + 25 - Math.sin(a) * (radius + wob(a - y)),
    ];
    for (let j = 0; j < 4; j += 1) {
      const y0 = -2 + j * 28,
        y1 = y0 + 28;
      landBuilder.patch(
        scarpPt(a1, y0),
        scarpPt(a0, y0),
        scarpPt(a0, y1),
        scarpPt(a1, y1),
        {
          tile: j === 3 ? "rockGrass" : "rock",
          nu: 1,
          nv: 1,
          uRep: 3,
          vRep: j === 3 ? 1 : 3,
          want: [-Math.cos((a0 + a1) / 2), 0.1, Math.sin((a0 + a1) / 2)],
        }
      );
    }
  }
  const fallsMat = mat({
    map: atlas,
    tiled: true,
    mode: "unlit",
    color: "#f4fcff",
    intensity: 1.35,
    scroll: [0, 1.6],
    side: THREE.DoubleSide,
  });
  const sprayMat = mat({
    map: atlas,
    tiled: true,
    mode: "unlit",
    blend: "add",
    color: "#9ad8ff",
    intensity: 0.55,
    scroll: [0.02, 0.9],
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fallsBuilder = new Builder(),
    sprayBuilder = new Builder(),
    fallsZ = FALLS.z + 0.6;
  fallsBuilder.patch(
    [FALLS.x - 5, FALLS.foot, fallsZ],
    [FALLS.x + 5, FALLS.foot, fallsZ],
    [FALLS.x + 3.6, FALLS.top, fallsZ - 1.5],
    [FALLS.x - 3.6, FALLS.top, fallsZ - 1.5],
    { tile: "snow", nu: 1, nv: 8, uRep: 3, vRep: 10, want: [0, 0, 1] }
  );
  sprayBuilder.patch(
    [FALLS.x - 10, FALLS.foot, fallsZ + 1],
    [FALLS.x + 10, FALLS.foot, fallsZ + 1],
    [FALLS.x + 5, FALLS.top - 6, fallsZ - 0.5],
    [FALLS.x - 5, FALLS.top - 6, fallsZ - 0.5],
    { tile: "water", nu: 1, nv: 6, uRep: 2, vRep: 9, want: [0, 0, 1] }
  );
  for (const [b, material] of [
    [fallsBuilder, fallsMat],
    [sprayBuilder, sprayMat],
  ] as const) {
    const mesh = new THREE.Mesh(b.geometry(), material);
    mesh.renderOrder = 2;
    group.add(mesh);
  }
  const mists: { m: MatMesh; ph: number }[] = [];
  for (let i = 0; i < 5; i += 1) {
    const mistBuilder = new Builder();
    mistBuilder.cards(0, 0, 0, 10, 8, "smoke", { n: 2, hint: {} });
    const mist = new THREE.Mesh(
      mistBuilder.geometry(),
      mat({
        map: atlas,
        tiled: true,
        mode: "unlit",
        blend: "add",
        color: "#bfe8ff",
        intensity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    mist.position.set(
      FALLS.x + (i - 2) * 3,
      FALLS.foot - 1,
      fallsZ + 3 + (i % 2) * 3
    );
    mist.renderOrder = 3;
    group.add(mist);
    mists.push({ m: mist, ph: i * 1.3 });
  }
  return { mists };
}
