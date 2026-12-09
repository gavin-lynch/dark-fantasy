// The way out to the Stargazer's Tower: its foundation rising out of the water with the ledge, rocks and
// buttresses, the arched stone bridge from the terrace on its piers, the landing at the door with its parapets
// and lamps, and the glowing crystals crowding the ledge. Passes over the tower's frame (frame.ts).
import { rbox } from "@df/render/mesh/shapes.ts";
import { lamp } from "../shared/furniture.ts";
import type { TowerFrame } from "./frame.ts";
import { solidBox } from "@df/runtime/world/solid.ts";
import { norm } from "@df/core/math/vec3.ts";
import * as THREE from "three";
import { ringAngle, turn } from "@df/core/math/ring.ts";

export function foundation(frame: TowerFrame) {
  const {
    FACE,
    copingR,
    cornerAt,
    floorY,
    ground,
    ids,
    ledgeR,
    outerR,
    outside,
    sides,
    startAngle,
    towerX,
    towerZ,
    world,
  } = frame;
  // ---- the foundation rising out of the water, a ledge round the tower on it, rocks at the waterline, buttresses ----
  outside.fadeId = 0;
  outside.prism(
    towerX,
    towerZ,
    ground - 0.6,
    floorY,
    ledgeR + 0.35,
    ledgeR,
    sides,
    {
      tile: "castle",
      a0: startAngle,
      top: false,
      uRep: 10,
      vRep: 2.2,
      nv: 3,
    }
  );
  for (let i = 0; i < sides; i += 1) {
    const a = cornerAt(i, copingR, floorY),
      b = cornerAt(i + 1, copingR, floorY),
      c = cornerAt(i + 1, outerR - 0.05, floorY),
      d = cornerAt(i, outerR - 0.05, floorY);
    outside.patch(a, b, c, d, {
      tile: "castleTop",
      nu: 1,
      nv: 1,
      uRep: 2,
      vRep: 0.5,
      want: [0, 1, 0],
    });
  }
  outside.prism(
    towerX,
    towerZ,
    floorY - 0.25,
    floorY,
    ledgeR + 0.08,
    ledgeR + 0.08,
    sides,
    {
      tile: "stone",
      a0: startAngle,
      top: false,
      uRep: 10,
      vRep: 0.15,
    }
  ); // a coping round its rim
  world.cyl(towerX, towerZ, ledgeR, ground - 0.6, floorY);
  for (let k = 0; k < 9; k += 1) {
    const theta = ringAngle(k, 9, 0, 0.4),
      x = towerX + Math.cos(theta) * (ledgeR + 0.6),
      z = towerZ + Math.sin(theta) * (ledgeR + 0.6);
    if (Math.sin(theta) < -0.6) {
      continue;
    }
    outside.prism(
      x,
      z,
      world.H(x, z) - 0.3,
      0.35 + (k % 3) * 0.2,
      0.9,
      0.45,
      6,
      {
        tile: "seaRock",
        a0: theta,
      }
    );
  }
  for (const i of [1, 3, 5, 7]) {
    const theta = turn(i, 4),
      base = [
        towerX + Math.cos(theta) * (outerR + 0.25),
        floorY + 2.4,
        towerZ + Math.sin(theta) * (outerR + 0.25),
      ];
    outside.fadeId = ids[FACE[i]]; // fades with its face, so it never blocks the view in
    rbox(outside, base, [0.48, 2.4, 0.58], [0, -theta, 0], { tile: "stone" });
    rbox(
      outside,
      [
        base[0] + Math.cos(theta) * 0.1,
        floorY + 5.0,
        base[2] + Math.sin(theta) * 0.1,
      ],
      [0.45, 0.48, 0.52],
      [0, -theta, -0.5],
      { tile: "castleTop" }
    );
  }
  outside.fadeId = 0;
}

export function towerBridge(frame: TowerFrame) {
  const {
    BZ0,
    LZ0,
    PIERS,
    bot,
    floorY,
    halfW,
    outside,
    stone2,
    towerX,
    world,
  } = frame;
  // ---- the bridge: from the terrace's edge, over the beach and the shallows, on arches, to a landing at the door ----
  solidBox(
    outside,
    world,
    towerX - halfW,
    bot,
    BZ0,
    towerX + halfW,
    floorY,
    LZ0,
    { ...stone2 }
  ); // the deck
  solidBox(
    outside,
    world,
    towerX - halfW,
    world.H(towerX, 3) - 1.2,
    BZ0,
    towerX + halfW,
    bot,
    PIERS[0] - 0.75,
    { ...stone2, skip: ["top"] }
  ); // the abutment in the terrace
  for (const pierZ of PIERS) {
    const pierBase = world.H(towerX, pierZ) - 0.6;
    solidBox(
      outside,
      world,
      towerX - halfW - 0.18,
      pierBase,
      pierZ - 0.75,
      towerX + halfW + 0.18,
      bot,
      pierZ + 0.75,
      { ...stone2, skip: ["top"] }
    );
    for (const side of [-1, 1]) {
      outside.prism(
        towerX + side * (halfW + 0.18),
        pierZ,
        pierBase,
        Math.max(pierBase + 0.5, 1.2),
        0.75,
        0.75,
        4,
        { tile: "castle", a0: Math.PI / 4, uRep: 2, vRep: 0.8 }
      );
    }
  } // cutwaters
}

export function arches(frame: TowerFrame) {
  const { bot, halfW, outside, spans, towerX } = frame;
  // the arches between the piers: the spandrels filled in on both sides, a soffit under each
  for (const [zFrom, zTo] of spans) {
    const radius = (zTo - zFrom) / 2,
      centerY = bot - radius,
      arc = (x: number, th: number) => [
        x,
        centerY + radius * Math.sin(th),
        zFrom + radius - radius * Math.cos(th),
      ];
    for (const [x, normalX] of [
      [towerX - halfW, -1],
      [towerX + halfW, 1],
    ]) {
      const topL = [x, bot, zFrom],
        topR = [x, bot, zTo],
        uvq = (q: number[]) => [q[2] / 2, q[1] / 2];
      for (let k = 0; k < 8; k += 1) {
        const arcA = arc(x, (k / 8) * Math.PI),
          arcB = arc(x, ((k + 1) / 8) * Math.PI),
          corner = k < 4 ? topL : topR;
        outside.tri(
          corner,
          arcA,
          arcB,
          uvq(corner),
          uvq(arcA),
          uvq(arcB),
          "castle",
          {
            want: [normalX, 0, 0],
          }
        );
      }
    }
    for (let k = 0; k < 8; k += 1) {
      const a = arc(towerX - halfW, (k / 8) * Math.PI),
        b = arc(towerX - halfW, ((k + 1) / 8) * Math.PI),
        c = arc(towerX + halfW, ((k + 1) / 8) * Math.PI),
        d = arc(towerX + halfW, (k / 8) * Math.PI),
        mid = [towerX, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      outside.patch(a, b, c, d, {
        tile: "stone",
        nu: 1,
        nv: 1,
        uRep: 1.5,
        vRep: 0.3,
        want: norm([0, centerY - mid[1], zFrom + radius - mid[2]]),
      });
    }
  }
}

export function landing(frame: TowerFrame) {
  const {
    LZ0,
    NZc,
    copingR,
    floorY,
    landingBaseY,
    landingHalfW,
    outside,
    sinEighth,
    stone2,
    towerX,
    wedge,
    world,
  } = frame;
  // the landing at the door, its foundation down into the water. It stops at the rim of the tower's foundation; the
  // foundation's north face is narrower than the landing, so its back corners are filled in to the slanting faces
  solidBox(
    outside,
    world,
    towerX - landingHalfW,
    landingBaseY,
    LZ0,
    towerX + landingHalfW,
    floorY,
    NZc,
    { ...stone2 }
  );
  for (const side of [-1, 1]) {
    const xInner = towerX + side * sinEighth * copingR,
      xOuter = towerX + side * landingHalfW,
      a = [xInner, floorY, NZc],
      b = [xOuter, floorY, NZc],
      c = [xOuter, floorY, NZc + wedge],
      uv = (q: number[]) => [q[0] / 2, -q[2] / 2];
    outside.tri(a, b, c, uv(a), uv(b), uv(c), "castleTop", {
      want: [0, 1, 0],
    });
    outside.patch(
      [xOuter, landingBaseY, NZc],
      [xOuter, landingBaseY, NZc + wedge],
      [xOuter, floorY, NZc + wedge],
      [xOuter, floorY, NZc],
      {
        tile: "castle",
        ...{ uv: "world", uDir: [0, 0, side], vDir: [0, 1, 0], scale: 2 },
        nu: 1,
        nv: 2,
        want: [side, 0, 0],
      }
    );
    world.box(
      Math.min(xInner, xOuter),
      landingBaseY,
      NZc,
      Math.max(xInner, xOuter),
      floorY,
      NZc + wedge
    );
  }
}

export function parapets(frame: TowerFrame) {
  const {
    BZ0,
    LZ0,
    NZc,
    floorY,
    halfW,
    landingHalfW,
    outside,
    towerX,
    wall,
    wedge,
    world,
  } = frame;
  // parapets with copings: along the bridge, across the landing's front, down its sides to the tower. The pieces butt
  // against each other and so do their copings, so nothing overlaps (no flicker) and no corner is left open
  for (const side of [-1, 1]) {
    wall(
      side,
      halfW - 0.32,
      halfW,
      BZ0 + 0.6,
      LZ0 + 0.32,
      halfW - 0.37,
      halfW + 0.05,
      BZ0 + 0.55,
      LZ0 + 0.37
    ); // along the bridge
    wall(
      side,
      halfW,
      landingHalfW,
      LZ0,
      LZ0 + 0.32,
      halfW + 0.05,
      landingHalfW + 0.05,
      LZ0 - 0.05,
      LZ0 + 0.37
    ); // the landing's front
    wall(
      side,
      landingHalfW - 0.32,
      landingHalfW,
      LZ0 + 0.32,
      NZc + wedge,
      landingHalfW - 0.37,
      landingHalfW + 0.05,
      LZ0 + 0.37,
      NZc + wedge
    ); // its side, to the tower
  }
  // lanterns: at the bridge's head on the terrace, and on the landing's front corners
  for (const side of [-1, 1]) {
    lamp(
      outside,
      world,
      towerX + side * (halfW + 0.45),
      BZ0 + 0.3,
      world.H(towerX + side * (halfW + 0.45), BZ0 + 0.3)
    );
    lamp(
      outside,
      world,
      towerX + side * (landingHalfW - 0.16),
      LZ0 + 0.16,
      floorY + 0.72
    );
  }
}

export function crystalsOnLedge(frame: TowerFrame) {
  const { crystals, floorY, ledgeR, outerR, outside, towerX, towerZ, world } =
    frame;
  // ---- crystals growing on the ledge round the tower (their glow: main.js) ----
  outside.fadeId = 0;
  for (const theta of [0.15, 0.85, 1.6, 2.35, 3.05, 3.75]) {
    const x = towerX + Math.cos(theta) * (outerR + 0.55),
      z = towerZ + Math.sin(theta) * (outerR + 0.55);
    outside.prism(x, z, floorY, floorY + 0.22, 0.42, 0.25, 6, {
      tile: "seaRock",
      a0: theta,
    });
    crystals.push([x, floorY + 0.15, z, theta]);
  }
  world.lights.push({
    p: [towerX, floorY + 0.8, towerZ - ledgeR],
    col: new THREE.Color("#9a6aff"),
    k: 1.2,
    r: 9,
  });
}
