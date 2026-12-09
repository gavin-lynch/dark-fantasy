// The keep's towers: the four battered corner drums under their verdigris
// spires and flags, and the bell tower with its open belfry.
import type { CastleBase, CastleCtx } from "./castle.ts";
import { cross, norm } from "@df/core/math/vec3.ts";
import { KEEP_Y } from "../../content/heights.ts";
import { decal } from "@df/render/mesh/decal.ts";
import { rbox } from "@df/render/mesh/shapes.ts";
import { GLOW } from "../shared/structures.ts";
import { ringAngle } from "@df/core/math/ring.ts";

export function cTowers(c: CastleCtx) {
  const { builder, decals, towers, twoSided, world } = c;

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
      const angle = ringAngle(k, 12, 0.5);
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
        angle = ringAngle(facet, 12, 0.5),
        radius =
          (4.6 - (0.3 * (y - KEEP_Y + 6)) / 23) * Math.cos(Math.PI / 12) + 0.03;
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
}

export function cBell(c: CastleBase) {
  const { builder, cast, decals, deco } = c;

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
    cast(px, KEEP_Y + 17, pz, px + 0.9, KEEP_Y + 22.6, pz + 0.9, {
      scale: 2,
    });
  }
  cast(
    bx0 - 0.3,
    KEEP_Y + 22.6,
    bz0 - 0.3,
    bx1 + 0.3,
    KEEP_Y + 23.4,
    bz1 + 0.3,
    { scale: 2, skip: [] }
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
}
