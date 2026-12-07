// Blackspire Keep on its crag: the curtain walls, the four battered corner towers with their verdigris
// spire and flag, the gatehouse with its portcullis, the west gate out over the gorge with the great
// bridge coming straight in, the grand stairs inside each side wall, the open belfry (the bell itself is
// keep.ts's), and the courtyard with its well, braziers, cart, hay, weapon rack, training dummy and
// statues. KEEP's coordinates are the keep's footprint; everything else reads them from there.
import * as THREE from "three";
import { add, cross, norm } from "@df/core/math/vec3.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";
import { KEEP_Y } from "../hollowmere/terrain.ts";
import { brazier, cart, decal, statue } from "../shared/furniture.ts";
import { rbox } from "../shared/shapes.ts";
import { GLOW } from "../shared/structures.ts";
import type { BoxOpts, FireSpot, Vec3 } from "../shared/types.ts";

// one outer face of the curtain wall: its run along `axis`, the fixed coordinate across it, and which way is out
interface WallEdge {
  a0: number;
  a1: number;
  fixed: number;
  axis: "x" | "z";
  out: number;
}
// a point on a wall edge: `along` it, `depth` out from its face, as [x, z]
type EdgePoint = (along: number, depth: number) => [number, number];

// ---------- Blackspire Keep ----------
// On the crag top: curtain walls 48 x 42 m round a courtyard, machicolated and buttressed, with a wall-walk all
// the way round behind a parapet; a round tower at each corner under a tall verdigris spire with a flag; a great
// gatehouse with a pointed arch and the portcullis drawn up; two grand stairs up to the wall-walk; a bell tower
// whose cracked bell still hangs in its belfry; and the keep, 24 x 21 m and 24 m to its battlements, with
// corner turrets, a spire tower and a rose window. Its ground floor is the great hall (see keepHall), shut
// behind a pair of great doors until the shards are found.
export const KEEP = { X: 24, ZS: -66, ZN: -108, T: 3 };
export function castle(
  builder: Builder,
  twoSided: Builder,
  decals: Builder,
  world: World,
  fires: FireSpot[]
) {
  const { X: halfWidth, ZS: southZ, ZN: northZ, T: wallThick } = KEEP,
    top = KEEP_Y + 10;
  const cast = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    scale = 3,
    under = false,
    opts: BoxOpts = {}
  ) => {
    builder.box(x0, y0, z0, x1, y1, z1, {
      tiles: { side: "castle", top: "castleTop", bottom: "castleTop" },
      scale,
      skip: under ? [] : ["bottom"],
    });
    if (opts.solid !== false) {
      world.box(x0, y0, z0, x1, y1, z1, {
        cast: opts.cast ?? true,
        house: opts.house ?? null,
      });
    }
  };
  const deco = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    scale = 2
  ) =>
    builder.box(x0, y0, z0, x1, y1, z1, {
      tiles: { side: "castle", top: "castleTop", bottom: "castle" },
      scale,
    });
  const cWalls = () => {
    // --- the curtain walls ---
    cast(-halfWidth, KEEP_Y - 5, southZ - wallThick, -2.8, top, southZ);
    cast(2.8, KEEP_Y - 5, southZ - wallThick, halfWidth, top, southZ);
    cast(-2.8, KEEP_Y + 6.5, southZ - wallThick, 2.8, top, southZ, 3, true);
    cast(-halfWidth, KEEP_Y - 5, northZ, halfWidth, top, northZ + wallThick);
    const westGateZ = -96,
      wg0 = westGateZ - 2.6,
      wg1 = westGateZ + 2.6; // the west gate's passage (the bridge comes in here)
    cast(
      -halfWidth,
      KEEP_Y - 5,
      northZ + wallThick,
      -halfWidth + wallThick,
      top,
      wg0
    );
    cast(
      -halfWidth,
      KEEP_Y - 5,
      wg1,
      -halfWidth + wallThick,
      top,
      southZ - wallThick
    );
    cast(
      -halfWidth,
      KEEP_Y + 5.5,
      wg0,
      -halfWidth + wallThick,
      top,
      wg1,
      3,
      true
    );
    cast(
      halfWidth - wallThick,
      KEEP_Y - 5,
      northZ + wallThick,
      halfWidth,
      top,
      southZ - wallThick
    );
    const towers = [
      [-25.6, -64.4],
      [25.6, -64.4],
      [-25.6, -109.6],
      [25.6, -109.6],
    ];
    const nearTower = (x: number, z: number, pad = 5.0) =>
      towers.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < pad);
    const gateZone = (x: number, z: number) =>
      (z > southZ - 4 && Math.abs(x) < 9.5) ||
      (x < -halfWidth + 4 && Math.abs(z - westGateZ) < 6);
    return { WG: westGateZ, wg0, wg1, towers, nearTower, gateZone };
  };
  const { WG: westGateZ, wg0, wg1, towers, nearTower, gateZone } = cWalls();
  const cEdge = () => {
    // the outer edge: a machicolated band on corbels, and merlons on it
    const edges: WallEdge[] = [
      { a0: -halfWidth, a1: halfWidth, fixed: southZ, axis: "x", out: 1 },
      { a0: -halfWidth, a1: halfWidth, fixed: northZ, axis: "x", out: -1 },
      { a0: northZ, a1: southZ, fixed: -halfWidth, axis: "z", out: -1 },
      { a0: northZ, a1: southZ, fixed: halfWidth, axis: "z", out: 1 },
    ];
    const band = (edge: WallEdge, edgePoint: EdgePoint, along: number) => {
      const [x, z] = edgePoint(along + 0.5, 0.3);
      if (nearTower(x, z) || gateZone(x, z)) {
        return;
      }
      const [ax, az] = edgePoint(along, 0),
        [bx, bz] = edgePoint(along + 1.0, 0.6);
      deco(
        Math.min(ax, bx),
        top - 0.8,
        Math.min(az, bz),
        Math.max(ax, bx),
        top + 0.05,
        Math.max(az, bz)
      ); // the band
      const corbelWidth = 0.3,
        fixed0 = Math.min(edge.fixed, edge.fixed + 0.55 * edge.out),
        fixed1 = Math.max(edge.fixed, edge.fixed + 0.55 * edge.out);
      if (edge.axis === "x") {
        deco(
          along + 0.35,
          top - 1.9,
          fixed0,
          along + 0.35 + corbelWidth,
          top - 0.8,
          fixed1
        );
      } else {
        deco(
          fixed0,
          top - 1.9,
          along + 0.35,
          fixed1,
          top - 0.8,
          along + 0.35 + corbelWidth
        );
      }
    };
    const merlon = (edgePoint: EdgePoint, along: number) => {
      const [x, z] = edgePoint(along + 0.5, 0.3);
      if (nearTower(x, z, 5.4) || gateZone(x, z)) {
        return;
      }
      const [ax, az] = edgePoint(along, -0.1),
        [bx, bz] = edgePoint(along + 1.0, 0.6);
      cast(
        Math.min(ax, bx),
        top,
        Math.min(az, bz),
        Math.max(ax, bx),
        top + 1.3,
        Math.max(az, bz),
        2,
        false,
        { cast: false }
      );
    };
    for (const edge of edges) {
      const edgePoint: EdgePoint = (along, depth) =>
        edge.axis === "x"
          ? [along, edge.fixed + depth * edge.out]
          : [edge.fixed + depth * edge.out, along];
      for (let a = edge.a0 + 0.5; a < edge.a1 - 0.5; a += 1.0) {
        band(edge, edgePoint, a);
      }
      for (let a = edge.a0 + 0.6; a < edge.a1 - 1.0; a += 2.0) {
        merlon(edgePoint, a);
      }
    }
  };
  cEdge();
  const cParapet = () => {
    // a parapet along the inside of the wall-walk, open where the stairs come up
    const stairGap = (x: number, z: number) =>
      Math.abs(Math.abs(x) - (halfWidth - wallThick / 2)) < 2 &&
      z < -81.5 &&
      z > -91.0;
    for (const [x0, z0, x1, z1] of [
      [
        -halfWidth + wallThick,
        southZ - wallThick,
        halfWidth - wallThick,
        southZ - wallThick + 0.45,
      ],
      [
        -halfWidth + wallThick,
        northZ + wallThick - 0.45,
        halfWidth - wallThick,
        northZ + wallThick,
      ],
      [
        -halfWidth + wallThick - 0.45,
        northZ + wallThick,
        -halfWidth + wallThick,
        southZ - wallThick,
      ],
      [
        halfWidth - wallThick,
        northZ + wallThick,
        halfWidth - wallThick + 0.45,
        southZ - wallThick,
      ],
    ]) {
      const along = x1 - x0 > z1 - z0,
        span = along ? x1 - x0 : z1 - z0,
        n = Math.round(span / 3);
      for (let i = 0; i < n; i += 1) {
        const seg0 = (along ? x0 : z0) + (i * span) / n,
          seg1 = seg0 + span / n - 0.02;
        const segBox = along ? [seg0, z0, seg1, z1] : [x0, seg0, x1, seg1],
          midX = (segBox[0] + segBox[2]) / 2,
          midZ = (segBox[1] + segBox[3]) / 2;
        if (stairGap(midX, midZ)) {
          continue;
        }
        cast(
          segBox[0],
          top,
          segBox[1],
          segBox[2],
          top + 0.9,
          segBox[3],
          2,
          false,
          {
            cast: false,
          }
        );
      }
    }
  };
  cParapet();
  const cButtress = () => {
    // buttresses down the outer faces
    for (const x of [-16, -11, 11, 16]) {
      cast(x - 0.9, KEEP_Y - 5, southZ, x + 0.9, top - 3, southZ + 1.3);
      rbox(
        builder,
        [x, top - 2.6, southZ + 0.5],
        [0.9, 0.75, 0.6],
        [0.6, 0, 0],
        {
          tile: "castle",
        }
      );
    }
    for (const x of [-16, -6, 6, 16]) {
      cast(x - 0.9, KEEP_Y - 5, northZ - 1.3, x + 0.9, top - 3, northZ);
    }
    for (const z of [-78, -86]) {
      cast(-halfWidth - 1.3, KEEP_Y - 5, z - 0.9, -halfWidth, top - 3, z + 0.9);
    }
    for (const z of [-78, -88, -98]) {
      cast(halfWidth, KEEP_Y - 5, z - 0.9, halfWidth + 1.3, top - 3, z + 0.9);
    }
    // arrow slits and a few lit windows down the outer faces
    for (let a = -halfWidth + 4; a < halfWidth - 3; a += 4) {
      if (Math.abs(a) > 11) {
        decal(decals, [a, KEEP_Y + 4.5, southZ], [0, 0, 1], 0.9, 1.8, "slit");
      }
    }
    for (let a = northZ + 6; a < southZ - 5; a += 6) {
      if (Math.abs(a - westGateZ) > 6) {
        decal(
          decals,
          [-halfWidth, KEEP_Y + 4.5, a],
          [-1, 0, 0],
          0.9,
          1.8,
          "slit"
        );
      }
      decal(decals, [halfWidth, KEEP_Y + 4.5, a], [1, 0, 0], 0.9, 1.8, "slit");
    }
  };
  cButtress();
  const cTowers = () => {
    // --- the corner towers: battered drums, a string course, a corbelled parapet, merlons, a verdigris spire, a flag ---
    const center = [0, -87];
    for (const [cx, cz] of towers) {
      builder.prism(cx, cz, KEEP_Y - 6, KEEP_Y + 17, 4.6, 4.3, 12, {
        tile: "castle",
        top: false,
        scale: 3,
        nv: 5,
      });
      builder.prism(cx, cz, KEEP_Y + 8.4, KEEP_Y + 8.8, 4.62, 4.62, 12, {
        tile: "castleTop",
        top: true,
        scale: 2,
      });
      builder.prism(cx, cz, KEEP_Y + 17, KEEP_Y + 17.9, 4.3, 4.95, 12, {
        tile: "castle",
        capTile: "castleTop",
        scale: 3,
      });
      for (let k = 0; k < 12; k += 1) {
        const angle = ((k + 0.5) / 12) * Math.PI * 2;
        builder.prism(
          cx + Math.cos(angle) * 4.62,
          cz + Math.sin(angle) * 4.62,
          KEEP_Y + 17.9,
          KEEP_Y + 19.2,
          0.55,
          0.55,
          4,
          { tile: "castle", a0: angle + Math.PI / 4, scale: 2 }
        );
      }
      builder.prism(cx, cz, KEEP_Y + 18.6, KEEP_Y + 31, 4.8, 0.0, 12, {
        tile: "roofTeal",
        uRep: 8,
        vRep: 6,
      });
      builder.prism(cx, cz, KEEP_Y + 18.6, KEEP_Y + 18.9, 4.85, 4.8, 12, {
        tile: "bronze",
        top: false,
        uRep: 6,
        vRep: 0.2,
      });
      builder.prism(cx, cz, KEEP_Y + 30.6, KEEP_Y + 33.4, 0.13, 0.03, 4, {
        tile: "iron",
      });
      const out = Math.atan2(cz - center[1], cx - center[0]),
        outX = Math.cos(out),
        outZ = Math.sin(out);
      // a flag: a short pole off the finial, the banner hanging from it
      rbox(
        builder,
        [cx + outX * 0.8, KEEP_Y + 33.05, cz + outZ * 0.8],
        [0.04, 0.04, 0.8],
        [0, Math.atan2(outX, outZ), 0],
        { tile: "iron" }
      );
      {
        const flagPoint = (u: number, y: number) => [
          cx + outX * u,
          y,
          cz + outZ * u,
        ];
        twoSided.patch(
          flagPoint(0.2, KEEP_Y + 31.0),
          flagPoint(1.5, KEEP_Y + 31.0),
          flagPoint(1.5, KEEP_Y + 33.0),
          flagPoint(0.2, KEEP_Y + 33.0),
          {
            tile: "banner",
            nu: 1,
            nv: 1,
            uRep: 1,
            vRep: 1,
            want: norm(cross([0, 1, 0], [outX, 0, outZ])),
          }
        );
      }
      world.cyl(cx, cz, 4.6, KEEP_Y - 6, KEEP_Y + 19.2);
      world.casters.push({
        x0: cx - 3.2,
        y0: KEEP_Y + 18.6,
        z0: cz - 3.2,
        x1: cx + 3.2,
        y1: KEEP_Y + 25,
        z1: cz + 3.2,
      });
      for (const [angleOffset, y, tile] of [
        [-0.55, KEEP_Y + 5, "castleWin"],
        [0, KEEP_Y + 11.5, "castleWin"],
        [0.55, KEEP_Y + 5, "castleWin"],
        [0, KEEP_Y + 1.5, "slit"],
        [-0.8, KEEP_Y + 13, "slit"],
        [0.8, KEEP_Y + 13, "slit"],
      ] as [number, number, string][]) {
        const facet = Math.round(
            ((out + angleOffset) / (Math.PI * 2)) * 12 - 0.5
          ),
          angle = ((facet + 0.5) / 12) * Math.PI * 2,
          radius =
            (4.6 - (0.3 * (y - KEEP_Y + 6)) / 23) * Math.cos(Math.PI / 12) +
            0.03;
        decal(
          decals,
          [cx + Math.cos(angle) * radius, y, cz + Math.sin(angle) * radius],
          [Math.cos(angle), 0, Math.sin(angle)],
          1.1,
          2.3,
          tile,
          tile === "castleWin" ? GLOW : undefined
        );
      }
    }
  };
  cTowers();
  const cGate = () => {
    // --- the gatehouse ---
    const GZ0 = southZ - 0.2,
      GZ1 = southZ + 6.4;
    const gateMerlons = (side: number, xMin: number, xMax: number) => {
      for (let a = xMin + 0.4; a < xMax - 0.3; a += 0.9) {
        deco(a, KEEP_Y + 13.0, GZ1, a + 0.3, KEEP_Y + 14, GZ1 + 0.4);
      }
      for (let a = xMin - 0.3; a < xMax; a += 1.6) {
        cast(
          a,
          KEEP_Y + 15,
          GZ1 - 0.25,
          a + 0.9,
          KEEP_Y + 16.4,
          GZ1 + 0.4,
          2,
          false,
          {
            cast: false,
          }
        );
      }
      for (let a = GZ0 + 0.4; a < GZ1 - 0.6; a += 1.6) {
        const merlonX = side < 0 ? xMin - 0.4 : xMax - 0.3;
        cast(
          merlonX,
          KEEP_Y + 15,
          a,
          merlonX + 0.7,
          KEEP_Y + 16.4,
          a + 0.9,
          2,
          false,
          {
            cast: false,
          }
        );
      }
    };
    const gateTower = (side: number) => {
      const xMin = side < 0 ? -8.6 : 2.8,
        xMax = side < 0 ? -2.8 : 8.6;
      cast(xMin, KEEP_Y - 5, GZ0, xMax, KEEP_Y + 15, GZ1);
      deco(xMin - 0.4, KEEP_Y + 14, GZ0, xMax + 0.4, KEEP_Y + 15, GZ1 + 0.4);
      gateMerlons(side, xMin, xMax);
      decal(
        twoSided,
        [side * 5.7, KEEP_Y + 8.0, GZ1 + 0.03],
        [0, 0, 1],
        2.8,
        7.6,
        "banner",
        {
          k: 1.05,
        }
      );
      decal(
        decals,
        [side * 5.7, KEEP_Y + 12.4, GZ1],
        [0, 0, 1],
        0.9,
        1.9,
        "castleWin",
        GLOW
      );
      decal(
        decals,
        [side < 0 ? xMin : xMax, KEEP_Y + 7, (GZ0 + GZ1) / 2],
        [side, 0, 0],
        0.9,
        1.8,
        "slit"
      );
      brazier(builder, world, fires, side * 5.8, KEEP_Y, GZ1 + 3.2, 1.2);
    };
    for (const side of [-1, 1]) {
      gateTower(side);
    }
    cast(-2.8, KEEP_Y + 6.5, GZ0, 2.8, KEEP_Y + 15, GZ1, 3, true);
    for (let a = -2.8; a < 2.6; a += 0.9) {
      deco(a + 0.1, KEEP_Y + 13.0, GZ1, a + 0.4, KEEP_Y + 14, GZ1 + 0.4);
    }
    deco(-2.8, KEEP_Y + 14, GZ1, 2.8, KEEP_Y + 15, GZ1 + 0.4);
    // the pointed arch: spandrels in the top corners of the opening, front and back
    const archSpandrels = (
      faceZ: number,
      normalZ: number,
      openHalfW: number,
      springY: number,
      apexY: number
    ) => {
      for (const side of [-1, 1]) {
        const pts: Vec3[] = [];
        for (let i = 0; i <= 7; i += 1) {
          const t = i / 7,
            sweep = (Math.PI / 2) * 0.86;
          pts.push([
            side *
              (openHalfW -
                (openHalfW * (1 - Math.cos(t * sweep))) /
                  (1 - Math.cos(sweep))),
            springY +
              ((apexY - springY) * Math.sin(t * sweep)) / Math.sin(sweep),
            faceZ + normalZ * 0.01,
          ]);
        }
        const corner = [side * openHalfW, apexY, faceZ + normalZ * 0.01];
        for (let i = 0; i < 7; i += 1) {
          builder.tri(
            corner,
            pts[i],
            pts[i + 1],
            [corner[0] / 3, corner[1] / 3],
            [pts[i][0] / 3, pts[i][1] / 3],
            [pts[i + 1][0] / 3, pts[i + 1][1] / 3],
            "castle",
            { want: [0, 0, normalZ] }
          );
        }
      }
    };
    archSpandrels(GZ1, 1, 2.8, KEEP_Y + 3.9, KEEP_Y + 6.5);
    archSpandrels(southZ - wallThick, -1, 2.8, KEEP_Y + 3.9, KEEP_Y + 6.5);
    twoSided.patch(
      [-2.8, KEEP_Y + 3.4, southZ + 2.4],
      [2.8, KEEP_Y + 3.4, southZ + 2.4],
      [2.8, KEEP_Y + 6.5, southZ + 2.4],
      [-2.8, KEEP_Y + 6.5, southZ + 2.4],
      { tile: "portcullis", nu: 2, nv: 1, uRep: 2.8, vRep: 1 }
    );
    for (const side of [-1, 1]) {
      fires.push({
        p: [side * 2.62, KEEP_Y + 2.9, southZ - 0.9],
        w: 0.35,
        h: 0.5,
        dir: [1, 0, 0],
      });
      builder.box(
        side * 2.8 - 0.2 * (side > 0 ? 1 : 0),
        KEEP_Y + 2.5,
        southZ - 1.05,
        side * 2.8 + 0.2 * (side < 0 ? 1 : 0),
        KEEP_Y + 2.75,
        southZ - 0.75,
        { tile: "iron" }
      );
      world.lights.push({
        p: [side * 2.0, KEEP_Y + 3.1, southZ - 0.9],
        col: new THREE.Color("#ff9a48"),
        k: 1.3,
        r: 6.5,
      });
    }
    decal(
      twoSided,
      [0, KEEP_Y + 9.8, southZ - wallThick - 0.03],
      [0, 0, -1],
      2.6,
      4.6,
      "banner",
      {
        k: 1.05,
      }
    );
  };
  cGate();
  const cWest = () => {
    // --- the west gate: two towers out over the gorge's edge, the arch between them, the bridge coming straight in ---
    const WX0 = -halfWidth - 4.6,
      WX1 = -halfWidth + 0.2;
    const westTower = (zMin: number, zMax: number) => {
      cast(WX0, KEEP_Y - 6, zMin, WX1, KEEP_Y + 13, zMax);
      deco(WX0 - 0.4, KEEP_Y + 12, zMin - 0.4, WX1, KEEP_Y + 13, zMax + 0.4);
      for (let a = zMin - 0.3; a < zMax; a += 1.5) {
        cast(
          WX0 - 0.4,
          KEEP_Y + 13,
          a,
          WX0 + 0.3,
          KEEP_Y + 14.3,
          a + 0.8,
          2,
          false,
          {
            cast: false,
          }
        );
      }
      for (let a = zMin + 0.4; a < zMax - 0.3; a += 0.9) {
        deco(WX0 - 0.4, KEEP_Y + 11, a, WX0, KEEP_Y + 12, a + 0.3);
      }
      decal(
        twoSided,
        [WX0 - 0.03, KEEP_Y + 6.6, (zMin + zMax) / 2],
        [-1, 0, 0],
        2.0,
        6.2,
        "banner",
        { k: 1.05 }
      );
      decal(
        decals,
        [WX0, KEEP_Y + 10.4, (zMin + zMax) / 2],
        [-1, 0, 0],
        0.8,
        1.7,
        "castleWin",
        GLOW
      );
    };
    for (const [zMin, zMax] of [
      [wg0 - 2.6, wg0],
      [wg1, wg1 + 2.6],
    ]) {
      westTower(zMin, zMax);
    }
    cast(WX0, KEEP_Y + 5.5, wg0, WX1, KEEP_Y + 13, wg1, 3, true);
    for (let z = wg0; z < wg1 - 0.5; z += 1.5) {
      cast(
        WX0 - 0.4,
        KEEP_Y + 13,
        z + 0.2,
        WX0 + 0.3,
        KEEP_Y + 14.3,
        z + 1.0,
        2,
        false,
        {
          cast: false,
        }
      );
    }
    deco(WX0 - 0.4, KEEP_Y + 12, wg0, WX0, KEEP_Y + 13, wg1);
    const westArch = (faceX: number, normalX: number) => {
      for (const side of [-1, 1]) {
        const pts: Vec3[] = [];
        for (let i = 0; i <= 7; i += 1) {
          const t = i / 7,
            sweep = (Math.PI / 2) * 0.86;
          pts.push([
            faceX + normalX * 0.01,
            KEEP_Y + 3.4 + (2.1 * Math.sin(t * sweep)) / Math.sin(sweep),
            westGateZ +
              side *
                (2.6 -
                  (2.6 * (1 - Math.cos(t * sweep))) / (1 - Math.cos(sweep))),
          ]);
        }
        const corner = [
          faceX + normalX * 0.01,
          KEEP_Y + 5.5,
          westGateZ + side * 2.6,
        ];
        for (let i = 0; i < 7; i += 1) {
          builder.tri(
            corner,
            pts[i],
            pts[i + 1],
            [corner[2] / 3, corner[1] / 3],
            [pts[i][2] / 3, pts[i][1] / 3],
            [pts[i + 1][2] / 3, pts[i + 1][1] / 3],
            "castle",
            { want: [normalX, 0, 0] }
          );
        }
      }
    };
    for (const [faceX, normalX] of [
      [WX0, -1],
      [-halfWidth + wallThick, 1],
    ]) {
      westArch(faceX, normalX);
    }
    twoSided.patch(
      [-halfWidth - 1.6, KEEP_Y + 3.0, wg0],
      [-halfWidth - 1.6, KEEP_Y + 3.0, wg1],
      [-halfWidth - 1.6, KEEP_Y + 5.5, wg1],
      [-halfWidth - 1.6, KEEP_Y + 5.5, wg0],
      { tile: "portcullis", nu: 2, nv: 1, uRep: 2.6, vRep: 1 }
    );
    for (const side of [-1, 1]) {
      fires.push({
        p: [-halfWidth + 1.5, KEEP_Y + 2.9, westGateZ + side * 2.42],
        w: 0.35,
        h: 0.5,
        dir: [0, 0, 1],
      });
      world.lights.push({
        p: [-halfWidth + 1.5, KEEP_Y + 3.1, westGateZ + side * 1.8],
        col: new THREE.Color("#ff9a48"),
        k: 1.2,
        r: 6,
      });
    }
  };
  cWest();
  const cStairs = () => {
    // --- the grand stairs: two flights and a landing inside each side wall, with a parapet on the open side ---
    for (const side of [-1, 1]) {
      castleStair(builder, world, decals, fires, side);
    }
  };
  cStairs();
  const cBell = () => {
    // --- the bell tower, its belfry open on four sides (the bell itself is a moving mesh: main.js) ---
    const bx0 = 14,
      bx1 = 19.6,
      bz0 = -99,
      bz1 = -93.4,
      bcx = (bx0 + bx1) / 2,
      bcz = (bz0 + bz1) / 2;
    cast(bx0, KEEP_Y - 0.5, bz0, bx1, KEEP_Y + 17, bz1);
    deco(
      bx0 - 0.25,
      KEEP_Y + 8,
      bz0 - 0.25,
      bx1 + 0.25,
      KEEP_Y + 8.4,
      bz1 + 0.25
    );
    deco(
      bx0 - 0.3,
      KEEP_Y + 16.6,
      bz0 - 0.3,
      bx1 + 0.3,
      KEEP_Y + 17.2,
      bz1 + 0.3
    );
    for (const [px, pz] of [
      [bx0, bz0],
      [bx1 - 0.9, bz0],
      [bx0, bz1 - 0.9],
      [bx1 - 0.9, bz1 - 0.9],
    ]) {
      cast(px, KEEP_Y + 17, pz, px + 0.9, KEEP_Y + 22.6, pz + 0.9, 2);
    }
    cast(
      bx0 - 0.3,
      KEEP_Y + 22.6,
      bz0 - 0.3,
      bx1 + 0.3,
      KEEP_Y + 23.4,
      bz1 + 0.3,
      2,
      true
    );
    builder.prism(bcx, bcz, KEEP_Y + 23.4, KEEP_Y + 30.5, 4.2, 0.0, 4, {
      tile: "roofTeal",
      a0: Math.PI / 4,
      uRep: 4,
      vRep: 4,
    });
    builder.prism(bcx, bcz, KEEP_Y + 30.2, KEEP_Y + 32.4, 0.12, 0.02, 4, {
      tile: "iron",
    });
    builder.box(
      bx0 + 0.2,
      KEEP_Y + 21.9,
      bcz - 0.12,
      bx1 - 0.2,
      KEEP_Y + 22.2,
      bcz + 0.12,
      {
        tile: "wood",
      }
    );
    decal(decals, [bcx, KEEP_Y + 1.25, bz1], [0, 0, 1], 1.2, 2.5, "door");
    for (const y of [KEEP_Y + 5, KEEP_Y + 11.5]) {
      decal(decals, [bcx, y, bz1], [0, 0, 1], 0.9, 1.9, "castleWin", GLOW);
    }
    return { bcx, bcz };
  };
  const { bcx, bcz } = cBell();
  const cCourt = () => {
    // --- the courtyard: a well, braziers, a cart, hay, a weapon rack, a training dummy, statues ---
    const wellX = -9,
      wellZ = -75;
    builder.prism(wellX, wellZ, KEEP_Y - 0.3, KEEP_Y + 0.8, 1.0, 1.0, 8, {
      tile: "stone",
      top: false,
    });
    for (let k = 0; k < 8; k += 1) {
      const startAngle = (k / 8) * Math.PI * 2,
        endAngle = ((k + 1) / 8) * Math.PI * 2,
        rimPoint = (angle: number, radius: number) => [
          wellX + Math.cos(angle) * radius,
          KEEP_Y + 0.8,
          wellZ + Math.sin(angle) * radius,
        ];
      builder.patch(
        rimPoint(startAngle, 1.0),
        rimPoint(endAngle, 1.0),
        rimPoint(endAngle, 0.72),
        rimPoint(startAngle, 0.72),
        {
          tile: "stone",
          nu: 1,
          nv: 1,
          uRep: 1,
          vRep: 0.2,
          want: [0, 1, 0],
        }
      );
      const inner0 = rimPoint(startAngle, 0.72),
        inner1 = rimPoint(endAngle, 0.72);
      builder.patch(
        add(inner0, [0, -1.0, 0]),
        add(inner1, [0, -1.0, 0]),
        inner1,
        inner0,
        {
          tile: "stone",
          nu: 1,
          nv: 1,
          uRep: 0.6,
          vRep: 0.5,
          want: [
            -Math.cos((startAngle + endAngle) / 2),
            0,
            -Math.sin((startAngle + endAngle) / 2),
          ],
        }
      );
    }
    builder.prism(wellX, wellZ, KEEP_Y - 0.25, KEEP_Y - 0.2, 0.72, 0.72, 8, {
      tile: "water",
      hint: { k: 0.5 },
    });
    for (const side of [-1, 1]) {
      builder.box(
        wellX + side * 0.9 - 0.08,
        KEEP_Y + 0.8,
        wellZ - 0.08,
        wellX + side * 0.9 + 0.08,
        KEEP_Y + 2.6,
        wellZ + 0.08,
        { tile: "wood" }
      );
      world.cyl(wellX + side * 0.9, wellZ, 0.1, KEEP_Y + 0.8, KEEP_Y + 2.6);
    }
    builder.box(
      wellX - 1.05,
      KEEP_Y + 2.5,
      wellZ - 0.07,
      wellX + 1.05,
      KEEP_Y + 2.66,
      wellZ + 0.07,
      {
        tile: "wood",
      }
    );
    builder.prism(
      wellX + 0.3,
      wellZ,
      KEEP_Y + 1.9,
      KEEP_Y + 2.3,
      0.18,
      0.2,
      6,
      { tile: "barrel" }
    );
    world.cyl(wellX, wellZ, 1.0, KEEP_Y - 0.3, KEEP_Y + 0.8, {
      ri: 0.72,
      innerTop: KEEP_Y - 0.2,
    });
    for (const side of [-1, 1]) {
      brazier(builder, world, fires, side * 9.5, KEEP_Y, -79, 1.0);
    }
    cart(builder, world, 9.5, -73, KEEP_Y);
    for (const [x, z, height] of [
      [14.6, -74.2, 0.8],
      [14.6, -75.4, 0.8],
      [14.6, -74.8, 1.6],
      [16.2, -74.6, 0.8],
    ]) {
      builder.box(
        x - 0.6,
        KEEP_Y + height - 0.8,
        z - 0.45,
        x + 0.6,
        KEEP_Y + height,
        z + 0.45,
        {
          tile: "hay",
          skip: ["bottom"],
        }
      );
      world.box(
        x - 0.6,
        KEEP_Y + height - 0.8,
        z - 0.45,
        x + 0.6,
        KEEP_Y + height,
        z + 0.45
      );
    }
    // a weapon rack and a straw training dummy
    {
      const rackX = 6.5,
        rackZ = -78.5;
      builder.box(
        rackX - 1.2,
        KEEP_Y,
        rackZ - 0.1,
        rackX - 1.05,
        KEEP_Y + 1.6,
        rackZ + 0.1,
        {
          tile: "wood",
        }
      );
      builder.box(
        rackX + 1.05,
        KEEP_Y,
        rackZ - 0.1,
        rackX + 1.2,
        KEEP_Y + 1.6,
        rackZ + 0.1,
        {
          tile: "wood",
        }
      );
      builder.box(
        rackX - 1.2,
        KEEP_Y + 1.4,
        rackZ - 0.08,
        rackX + 1.2,
        KEEP_Y + 1.55,
        rackZ + 0.08,
        {
          tile: "wood",
        }
      );
      for (let i = 0; i < 5; i += 1) {
        const spearX = rackX - 0.85 + i * 0.42;
        rbox(
          builder,
          [spearX, KEEP_Y + 1.25, rackZ + 0.12],
          [0.03, 1.2, 0.03],
          [0.12, 0, 0],
          {
            tile: "wood",
          }
        );
        builder.prism(
          spearX,
          rackZ + 0.26,
          KEEP_Y + 2.35,
          KEEP_Y + 2.6,
          0.06,
          0.0,
          4,
          {
            tile: "iron",
          }
        );
      }
      world.box(
        rackX - 1.2,
        KEEP_Y,
        rackZ - 0.3,
        rackX + 1.2,
        KEEP_Y + 1.6,
        rackZ + 0.3
      );
    }
    {
      const x = 3.5,
        z = -76;
      builder.prism(x, z, KEEP_Y, KEEP_Y + 1.9, 0.07, 0.07, 5, {
        tile: "wood",
      });
      builder.prism(x, z, KEEP_Y + 0.8, KEEP_Y + 1.6, 0.3, 0.26, 6, {
        tile: "sack",
      });
      builder.prism(x, z, KEEP_Y + 1.6, KEEP_Y + 1.95, 0.16, 0.14, 6, {
        tile: "sack",
      });
      rbox(builder, [x, KEEP_Y + 1.45, z], [0.7, 0.05, 0.05], [0, 0, 0], {
        tile: "wood",
      });
      world.cyl(x, z, 0.32, KEEP_Y, KEEP_Y + 1.9);
    }
    // stone knights either side of the keep door
    for (const side of [-1, 1]) {
      statue(builder, world, side * 4.9, KEEP_Y, -82.4);
    }
    // the bell's place
    return { wx: wellX, wz: wellZ };
  };
  const { wx: wellX, wz: wellZ } = cCourt();
  return {
    wallTop: top,
    wellTop: [wellX, KEEP_Y + 0.8, wellZ],
    bell: new THREE.Vector3(bcx, KEEP_Y + 21.9, bcz),
  };
}
export function castleStair(
  builder: Builder,
  world: World,
  decals: Builder,
  fires: FireSpot[],
  sign: number
) {
  const { X: halfWidth, ZS: southZ, T: wallThick } = KEEP;
  const wallX = sign * (halfWidth - wallThick),
    innerX = sign * (halfWidth - wallThick - 3.0),
    xMin = Math.min(wallX, innerX),
    xMax = Math.max(wallX, innerX),
    xp0 = sign < 0 ? xMax : xMin - 0.45,
    xp1 = xp0 + 0.45;
  const stepsPerFlight = 11,
    rise = 10 / 22,
    run = 0.56;
  let z = southZ - wallThick - 4.0,
    y = KEEP_Y;
  const step = (z0: number, z1: number, y1: number) => {
    builder.box(xMin, KEEP_Y - 0.5, z0, xMax, y1, z1, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 2,
      skip: ["bottom"],
    });
    world.box(xMin, KEEP_Y - 0.5, z0, xMax, y1, z1);
    world.box(xp0, y1, z0, xp1, y1 + 0.95, z1, { cast: false });
  };
  // the open side: one masonry wall from the courtyard up to a coping that follows the flight (or lies level on a landing)
  const pxo = sign < 0 ? xp1 : xp0,
    pxi = sign < 0 ? xp0 : xp1,
    side = (
      zStart: number,
      yStart: number,
      zEnd: number,
      yEnd: number,
      level = false
    ) =>
      stairSide(
        builder,
        sign,
        pxo,
        pxi,
        rise,
        zStart,
        yStart,
        zEnd,
        yEnd,
        level
      );
  for (let flight = 0; flight < 2; flight += 1) {
    const z0 = z,
      y0 = y;
    for (let i = 0; i < stepsPerFlight; i += 1) {
      y += rise;
      step(z - run, z, y);
      z -= run;
    }
    side(z0, y0, z, y);
    if (flight === 0) {
      step(z - 3.0, z, y);
      side(z, y, z - 3.0, y, true);
      decal(
        decals,
        [wallX, y + 2.4, z - 1.5],
        [-sign, 0, 0],
        0.9,
        1.9,
        "castleWin",
        GLOW
      );
      brazier(builder, world, fires, wallX - sign * 0.6, y, z - 1.5, 0.7);
      z -= 3.0;
    }
  }
  // the head of the stair: a landing level with the wall-walk (open to it on the wall side), walled at its end
  step(z - 2.0, z, y);
  side(z, y, z - 2.0, y, true);
  builder.box(xMin, y, z - 2.45, xMax, y + 0.95, z - 2.0, {
    tiles: { side: "castle", top: "castleTop" },
    scale: 2,
  });
  world.box(xMin, y, z - 2.45, xMax, y + 0.95, z - 2.0);
  builder.box(
    xMin - 0.06,
    y + 0.95,
    z - 2.51,
    xMax + 0.06,
    y + 1.07,
    z - 1.94,
    {
      tile: "stone",
      scale: 2,
    }
  );
  world.box(xp0, y, z - 2.0, xp1, y + 0.95, z, { cast: false });
  // a blind arch under the first flight
  decal(
    decals,
    [sign < 0 ? xMax : xMin, KEEP_Y + 1.45, southZ - wallThick - 8.5],
    [-sign, 0, 0],
    1.6,
    2.5,
    "gate"
  );
}
// the open side of a stair: one masonry wall from the courtyard up to a coping that follows the flight (or lies level on a landing)
export function stairSide(
  builder: Builder,
  sign: number,
  pxo: number,
  pxi: number,
  rise: number,
  zStart: number,
  yStart: number,
  zEnd: number,
  yEnd: number,
  level: boolean
) {
  const coping = (z: number) =>
      level
        ? yStart + 0.95
        : yStart +
          ((yEnd - yStart) * (zStart - z)) / (zStart - zEnd) +
          rise * 0.5 +
          0.95,
    innerBottom = (z: number) => coping(z) - 1.4;
  const wallOpts = {
    tile: "castle",
    uv: "world",
    uDir: [0, 0, -1],
    vDir: [0, 1, 0],
    scale: 2,
    nu: 3,
    nv: 4,
  };
  builder.patch(
    [pxo, KEEP_Y - 0.5, zStart],
    [pxo, KEEP_Y - 0.5, zEnd],
    [pxo, coping(zEnd), zEnd],
    [pxo, coping(zStart), zStart],
    { ...wallOpts, want: [-sign, 0, 0] }
  );
  builder.patch(
    [pxi, innerBottom(zEnd), zEnd],
    [pxi, innerBottom(zStart), zStart],
    [pxi, coping(zStart), zStart],
    [pxi, coping(zEnd), zEnd],
    { ...wallOpts, nv: 1, want: [sign, 0, 0] }
  );
  const copeX0 = Math.min(pxo, pxi) - 0.06,
    copeX1 = Math.max(pxo, pxi) + 0.06;
  builder.patch(
    [copeX0, coping(zStart) + 0.12, zStart],
    [copeX1, coping(zStart) + 0.12, zStart],
    [copeX1, coping(zEnd) + 0.12, zEnd],
    [copeX0, coping(zEnd) + 0.12, zEnd],
    {
      tile: "castleTop",
      nu: 2,
      nv: 1,
      uRep: 0.3,
      vRep: Math.abs(zStart - zEnd) / 2,
      want: [0, 1, 0],
    }
  );
  for (const [endZ, normalZ] of [
    [zStart, 1],
    [zEnd, -1],
  ]) {
    builder.patch(
      [copeX0, coping(endZ), endZ],
      [copeX1, coping(endZ), endZ],
      [copeX1, coping(endZ) + 0.12, endZ],
      [copeX0, coping(endZ) + 0.12, endZ],
      {
        tile: "stone",
        nu: 1,
        nv: 1,
        uRep: 0.3,
        vRep: 0.1,
        want: [0, 0, normalZ],
      }
    );
  }
  for (const [edgeX, normalX] of [
    [copeX0, -1],
    [copeX1, 1],
  ]) {
    builder.patch(
      [edgeX, coping(zStart), zStart],
      [edgeX, coping(zEnd), zEnd],
      [edgeX, coping(zEnd) + 0.12, zEnd],
      [edgeX, coping(zStart) + 0.12, zStart],
      {
        tile: "stone",
        nu: 2,
        nv: 1,
        uRep: Math.abs(zStart - zEnd) / 2,
        vRep: 0.1,
        want: [normalX, 0, 0],
      }
    );
  }
  for (const [endZ, normalZ] of [
    [zStart, 1],
    [zEnd, -1],
  ]) {
    builder.patch(
      [pxo, KEEP_Y - 0.5, endZ],
      [pxi, KEEP_Y - 0.5, endZ],
      [pxi, coping(endZ), endZ],
      [pxo, coping(endZ), endZ],
      {
        tile: "castle",
        nu: 1,
        nv: 3,
        uRep: 0.25,
        vRep: (coping(endZ) - KEEP_Y) / 2,
        want: [0, 0, normalZ],
      }
    );
  }
}
// a cart with two spoked wheels
