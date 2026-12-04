// The great bridge over the gorge: two piers standing in the gorge, stone rib arches between them, a plank
// deck with edge walls, lamp posts, and the approach that lands at the keep's west gate. BRIDGE's numbers
// are the span; the west gate towers themselves are castle.ts's.
import { brazier, decal, deco2 } from "./structures.ts";
import { CY } from "./terrain.ts";
import { norm } from "@df/engine/v3.ts";

type Vec3 = number[];

// ---------- the great bridge over the gorge ----------
// A viaduct of dark stone 21 m long and 15 m above the gorge floor: three tall arches on two battered piers, a
// flagged deck between parapets, braziers on the piers, a gate arch at the bluff end with banners.
export const BRIDGE = {
  x0: -52.5,
  x1: -28.6,
  z: -96,
  hw: 2.4,
  piers: [-44, -37],
  top: CY,
};
export function bridge(B, BD, BDec, W, fires) {
  const { x0, x1, z, hw, piers } = BRIDGE,
    zA = z - hw,
    zB = z + hw,
    deck = CY,
    under = deck - 1.3;
  const cast = (a0, y0, b0, a1, y1, b1, sc = 3, solid = true) => {
    B.box(a0, y0, b0, a1, y1, b1, {
      tiles: { side: "castle", top: "castleTop" },
      scale: sc,
      skip: ["bottom"],
    });
    if (solid) {
      W.box(a0, y0, b0, a1, y1, b1);
    }
  };
  cast(x0, under, zA, x1, deck, zB);
  const bDeck = () => {
    B.box(x0, under - 0.01, zA, x1, under, zB, {
      tile: "castle",
      skip: ["top", "n", "s", "e", "w"],
    });
    for (const [za, zb] of [
      [zA, zA + 0.45],
      [zB - 0.45, zB],
    ]) {
      cast(x0, deck, za, x1, deck + 0.95, zb, 2);
      B.box(x0, deck + 0.95, za - 0.08, x1, deck + 1.1, zb + 0.08, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 2,
      });
    }
    B.box(x0, under - 0.35, zA - 0.25, x1, under, zB + 0.25, {
      tiles: { side: "castle", top: "castle" },
      scale: 2,
    });
  };
  bDeck();
  const bPiers = () => {
    // the piers: battered, with cutwater points up and down the gorge, standing on the floor
    const floor = -1;
    for (const px of piers) {
      cast(px - 1.1, floor, zA, px + 1.1, under, zB);
      cast(px - 1.6, floor, zA - 0.4, px + 1.6, 4.5, zB + 0.4);
      for (const s of [-1, 1]) {
        B.prism(px, z + s * (hw + 0.4), floor, 4.5, 1.6, 1.25, 4, {
          tile: "castle",
          a0: 0,
          scale: 3,
        });
      }
      deco2(
        B,
        px - 1.25,
        under - 0.9,
        zA - 0.12,
        px + 1.25,
        under - 0.45,
        zB + 0.12
      );
    }
    return { floor };
  };
  const { floor } = bPiers();
  const bArches = () => {
    // the arches between the abutments and the piers, with the spandrels filled in on both faces
    const faces = [
      x0 + 3.0,
      ...piers.flatMap((p) => [p - 1.1, p + 1.1]),
      x1 - 2.0,
    ];
    const archFace = (a, b, c, ys, pts, zf, nz) => {
      for (let i = 0; i < 10; i += 1) {
        const corner = i < 5 ? [a, under] : [b, under];
        const A = [corner[0], corner[1], zf],
          P0 = [pts[i][0], pts[i][1], zf],
          P1 = [pts[i + 1][0], pts[i + 1][1], zf];
        B.tri(
          A,
          P0,
          P1,
          [A[0] / 3, A[1] / 3],
          [P0[0] / 3, P0[1] / 3],
          [P1[0] / 3, P1[1] / 3],
          "castle",
          { want: [0, 0, nz] }
        );
      }
      B.tri(
        [a, under, zf],
        [pts[5][0], pts[5][1], zf],
        [b, under, zf],
        [a / 3, under / 3],
        [pts[5][0] / 3, pts[5][1] / 3],
        [b / 3, under / 3],
        "castle",
        { want: [0, 0, nz] }
      );
      // the voussoirs: a ring of lighter stone round the arch
      for (let i = 0; i < 10; i += 1) {
        const q0 = pts[i],
          q1 = pts[i + 1],
          o0 = [c + (q0[0] - c) * 1.12, ys + (q0[1] - ys) * 1.12],
          o1 = [c + (q1[0] - c) * 1.12, ys + (q1[1] - ys) * 1.12];
        BDec.patch(
          [q0[0], q0[1], zf],
          [q1[0], q1[1], zf],
          [o1[0], o1[1], zf],
          [o0[0], o0[1], zf],
          {
            tile: "stone",
            nu: 1,
            nv: 1,
            uRep: 0.5,
            vRep: 0.15,
            want: [0, 0, nz],
          }
        );
      }
    };
    const archSoffit = (c, ys, pts) => {
      for (let i = 0; i < 10; i += 1) {
        const q0 = pts[i],
          q1 = pts[i + 1],
          mid = [(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2];
        B.patch(
          [q0[0], q0[1], zA],
          [q1[0], q1[1], zA],
          [q1[0], q1[1], zB],
          [q0[0], q0[1], zB],
          {
            tile: "castle",
            nu: 1,
            nv: 2,
            uRep: 0.4,
            vRep: 1.6,
            want: norm([c - mid[0], ys - mid[1], 0]),
          }
        );
      }
    };
    for (let k = 0; k < faces.length; k += 2) {
      const a = faces[k],
        b = faces[k + 1],
        r = (b - a) / 2,
        c = (a + b) / 2,
        ys = under - 1.0 - r;
      const pts: Vec3[] = [];
      for (let i = 0; i <= 10; i += 1) {
        const th = (Math.PI * i) / 10;
        pts.push([c - r * Math.cos(th), ys + r * Math.sin(th)]);
      }
      for (const [zf, nz] of [
        [zA, -1],
        [zB, 1],
      ]) {
        archFace(a, b, c, ys, pts, zf, nz);
      }
      archSoffit(c, ys, pts);
    }
  };
  bArches();
  const bluffGate = () => {
    // the gate arch at the bluff end
    for (const s of [-1, 1]) {
      cast(
        x0 - 1.4,
        deck - 0.5,
        z + s * (hw + 0.05) - (s > 0 ? 0 : 1.3),
        x0,
        deck + 6.4,
        z + s * (hw + 0.05) + (s > 0 ? 1.3 : 0)
      );
    }
    cast(x0 - 1.4, deck + 5.0, zA - 1.3, x0, deck + 6.4, zB + 1.3, 3);
    for (let a = zA - 1.3; a < zB + 1.2; a += 1.4) {
      cast(x0 - 1.4, deck + 6.4, a, x0, deck + 7.4, a + 0.8, 2, false);
    }
    for (const nx of [1, -1]) {
      decal(
        BD,
        [nx > 0 ? x0 + 0.03 : x0 - 1.43, deck + 5.7, z],
        [nx, 0, 0],
        2.4,
        1.2,
        "banner",
        { k: 1.05 }
      );
    }
    for (const s of [-1, 1]) {
      decal(
        BD,
        [x0 + 0.03, deck + 2.6, z + s * (hw + 0.7)],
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
    cast(x0, floor, zA, x0 + 3.0, under, zB);
    cast(x1 - 2.0, floor, zA, x1, under, zB);
    // braziers over the piers, and at both ends
    for (const px of [...piers, x0 + 1.4, x1 - 1.0]) {
      for (const s of [-1, 1]) {
        brazier(B, W, fires, px, deck + 1.1, z + s * (hw - 0.22), 0.75);
      }
    }
    bluffGate();
  };
  bEnds();
  // the far end lands on the castle terrace, past the corner tower
  return { mid: [(x0 + x1) / 2, deck, z] };
}
