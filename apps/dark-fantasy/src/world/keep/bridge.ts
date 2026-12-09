// The great bridge over the gorge: two piers standing in the gorge, stone rib arches between them, a plank
// deck with edge walls, lamp posts, and the approach that lands at the keep's west gate. BRIDGE's numbers
// are the span; the west gate towers themselves are castle.ts's.
import type { Site } from "@df/runtime/world/site.ts";
import { norm } from "@df/core/math/vec3.ts";
import { KEEP_Y } from "../../content/heights.ts";
import { brazier, deco2 } from "../shared/furniture.ts";
import { decal } from "@df/render/mesh/decal.ts";
import type { FireSpot, Point3 } from "../shared/types.ts";
import { steps } from "@df/core/math/ring.ts";

// ---------- the great bridge over the gorge ----------
// A viaduct of dark stone 21 m long and 15 m above the gorge floor: three tall arches on two battered piers, a
// flagged deck between parapets, braziers on the piers, a gate arch at the bluff end with banners.
export const BRIDGE = {
  x0: -52.5,
  x1: -28.6,
  z: -96,
  hw: 2.4,
  piers: [-44, -37],
  top: KEEP_Y,
};
export function gorgeBridge(site: Site, fires: FireSpot[]) {
  const { level: builder, twoSided, decals, world } = site;
  const { x0, x1, z, hw: halfWidth, piers } = BRIDGE,
    zMin = z - halfWidth,
    zMax = z + halfWidth,
    deck = KEEP_Y,
    under = deck - 1.3;
  const cast = (
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
    scale = 3,
    solid = true
  ) => {
    builder.box(fromX, fromY, fromZ, toX, toY, toZ, {
      tiles: { side: "castle", top: "castleTop" },
      scale,
      skip: ["bottom"],
    });
    if (solid) {
      world.box(fromX, fromY, fromZ, toX, toY, toZ);
    }
  };
  cast(x0, under, zMin, x1, deck, zMax);
  const bDeck = () => {
    builder.box(x0, under - 0.01, zMin, x1, under, zMax, {
      tile: "castle",
      skip: ["top", "n", "s", "e", "w"],
    });
    for (const [wallZ0, wallZ1] of [
      [zMin, zMin + 0.45],
      [zMax - 0.45, zMax],
    ]) {
      cast(x0, deck, wallZ0, x1, deck + 0.95, wallZ1, 2);
      builder.box(
        x0,
        deck + 0.95,
        wallZ0 - 0.08,
        x1,
        deck + 1.1,
        wallZ1 + 0.08,
        {
          tiles: { side: "castle", top: "castleTop" },
          scale: 2,
        }
      );
    }
    builder.box(x0, under - 0.35, zMin - 0.25, x1, under, zMax + 0.25, {
      tiles: { side: "castle", top: "castle" },
      scale: 2,
    });
  };
  bDeck();
  const bPiers = () => {
    // the piers: battered, with cutwater points up and down the gorge, standing on the floor
    const floor = -1;
    for (const pierX of piers) {
      cast(pierX - 1.1, floor, zMin, pierX + 1.1, under, zMax);
      cast(pierX - 1.6, floor, zMin - 0.4, pierX + 1.6, 4.5, zMax + 0.4);
      for (const side of [-1, 1]) {
        builder.prism(
          pierX,
          z + side * (halfWidth + 0.4),
          floor,
          4.5,
          1.6,
          1.25,
          4,
          {
            tile: "castle",
            a0: 0,
            scale: 3,
          }
        );
      }
      deco2(
        builder,
        pierX - 1.25,
        under - 0.9,
        zMin - 0.12,
        pierX + 1.25,
        under - 0.45,
        zMax + 0.12
      );
    }
    return { floor };
  };
  const { floor } = bPiers();
  const bArches = () => {
    // the arches between the abutments and the piers, with the spandrels filled in on both faces
    const faces = [
      x0 + 3.0,
      ...piers.flatMap((pierX) => [pierX - 1.1, pierX + 1.1]),
      x1 - 2.0,
    ];
    const archFace = (
      leftX: number,
      rightX: number,
      centerX: number,
      centerY: number,
      pts: Point3[],
      faceZ: number,
      normalZ: number
    ) => {
      for (let i = 0; i < 10; i += 1) {
        const corner = i < 5 ? [leftX, under] : [rightX, under];
        const base = [corner[0], corner[1], faceZ],
          rim0 = [pts[i][0], pts[i][1], faceZ],
          rim1 = [pts[i + 1][0], pts[i + 1][1], faceZ];
        builder.tri(
          base,
          rim0,
          rim1,
          [base[0] / 3, base[1] / 3],
          [rim0[0] / 3, rim0[1] / 3],
          [rim1[0] / 3, rim1[1] / 3],
          "castle",
          { want: [0, 0, normalZ] }
        );
      }
      builder.tri(
        [leftX, under, faceZ],
        [pts[5][0], pts[5][1], faceZ],
        [rightX, under, faceZ],
        [leftX / 3, under / 3],
        [pts[5][0] / 3, pts[5][1] / 3],
        [rightX / 3, under / 3],
        "castle",
        { want: [0, 0, normalZ] }
      );
      // the voussoirs: a ring of lighter stone round the arch
      for (let i = 0; i < 10; i += 1) {
        const inner0 = pts[i],
          inner1 = pts[i + 1],
          outer0 = [
            centerX + (inner0[0] - centerX) * 1.12,
            centerY + (inner0[1] - centerY) * 1.12,
          ],
          outer1 = [
            centerX + (inner1[0] - centerX) * 1.12,
            centerY + (inner1[1] - centerY) * 1.12,
          ];
        decals.patch(
          [inner0[0], inner0[1], faceZ],
          [inner1[0], inner1[1], faceZ],
          [outer1[0], outer1[1], faceZ],
          [outer0[0], outer0[1], faceZ],
          {
            tile: "stone",
            nu: 1,
            nv: 1,
            uRep: 0.5,
            vRep: 0.15,
            want: [0, 0, normalZ],
          }
        );
      }
    };
    const archSoffit = (centerX: number, centerY: number, pts: Point3[]) => {
      for (let i = 0; i < 10; i += 1) {
        const rim0 = pts[i],
          rim1 = pts[i + 1],
          mid = [(rim0[0] + rim1[0]) / 2, (rim0[1] + rim1[1]) / 2];
        builder.patch(
          [rim0[0], rim0[1], zMin],
          [rim1[0], rim1[1], zMin],
          [rim1[0], rim1[1], zMax],
          [rim0[0], rim0[1], zMax],
          {
            tile: "castle",
            nu: 1,
            nv: 2,
            uRep: 0.4,
            vRep: 1.6,
            want: norm([centerX - mid[0], centerY - mid[1], 0]),
          }
        );
      }
    };
    for (let k = 0; k < faces.length; k += 2) {
      const leftX = faces[k],
        rightX = faces[k + 1],
        radius = (rightX - leftX) / 2,
        centerX = (leftX + rightX) / 2,
        centerY = under - 1.0 - radius;
      const pts: Point3[] = [];
      for (let i = 0; i <= 10; i += 1) {
        const angle = (Math.PI * i) / 10;
        pts.push([
          centerX - radius * Math.cos(angle),
          centerY + radius * Math.sin(angle),
        ]);
      }
      for (const [faceZ, normalZ] of [
        [zMin, -1],
        [zMax, 1],
      ]) {
        archFace(leftX, rightX, centerX, centerY, pts, faceZ, normalZ);
      }
      archSoffit(centerX, centerY, pts);
    }
  };
  bArches();
  const bluffGate = () => {
    // the gate arch at the bluff end
    for (const side of [-1, 1]) {
      cast(
        x0 - 1.4,
        deck - 0.5,
        z + side * (halfWidth + 0.05) - (side > 0 ? 0 : 1.3),
        x0,
        deck + 6.4,
        z + side * (halfWidth + 0.05) + (side > 0 ? 1.3 : 0)
      );
    }
    cast(x0 - 1.4, deck + 5.0, zMin - 1.3, x0, deck + 6.4, zMax + 1.3, 3);
    steps(zMin - 1.3, zMax + 1.2, 1.4, (merlonZ) => {
      cast(
        x0 - 1.4,
        deck + 6.4,
        merlonZ,
        x0,
        deck + 7.4,
        merlonZ + 0.8,
        2,
        false
      );
    });
    for (const facing of [1, -1]) {
      decal(
        twoSided,
        [facing > 0 ? x0 + 0.03 : x0 - 1.43, deck + 5.7, z],
        [facing, 0, 0],
        2.4,
        1.2,
        "banner",
        { k: 1.05 }
      );
    }
    for (const side of [-1, 1]) {
      decal(
        twoSided,
        [x0 + 0.03, deck + 2.6, z + side * (halfWidth + 0.7)],
        [1, 0, 0],
        1.0,
        3.2,
        "banner",
        { k: 1.05 }
      );
    }
  };
  const bEnds = () => {
    // the abutments at each end, solid up to the deck
    cast(x0, floor, zMin, x0 + 3.0, under, zMax);
    cast(x1 - 2.0, floor, zMin, x1, under, zMax);
    // braziers over the piers, and at both ends
    for (const postX of [...piers, x0 + 1.4, x1 - 1.0]) {
      for (const side of [-1, 1]) {
        brazier(
          builder,
          world,
          fires,
          postX,
          deck + 1.1,
          z + side * (halfWidth - 0.22),
          0.75
        );
      }
    }
    bluffGate();
  };
  bEnds();
  // the far end lands on the castle terrace, past the corner tower
  return { mid: [(x0 + x1) / 2, deck, z] };
}
