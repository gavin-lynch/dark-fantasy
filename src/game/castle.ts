// Blackspire Keep on its crag: the curtain walls, the four battered corner towers with their verdigris
// spire and flag, the gatehouse with its portcullis, the west gate out over the gorge with the great
// bridge coming straight in, the grand stairs inside each side wall, the open belfry (the bell itself is
// keep.ts's), and the courtyard with its well, braziers, cart, hay, weapon rack, training dummy and
// statues. KEEP's coordinates are the keep's footprint; everything else reads them from there.
import * as THREE from "three";
import { GLOW, brazier, cart, decal, rbox, statue } from "./structures.ts";
import { CY } from "./terrain.ts";
import { add, cross, norm } from "@df/engine/v3.ts";
import type { BoxOpts } from "./structures.ts";

type Vec3 = number[];

// ---------- Blackspire Keep ----------
// On the crag top: curtain walls 48 x 42 m round a courtyard, machicolated and buttressed, with a wall-walk all
// the way round behind a parapet; a round tower at each corner under a tall verdigris spire with a flag; a great
// gatehouse with a pointed arch and the portcullis drawn up; two grand stairs up to the wall-walk; a bell tower
// whose cracked bell still hangs in its belfry; and the keep, 24 x 21 m and 24 m to its battlements, with
// corner turrets, a spire tower and a rose window. Its ground floor is the great hall (see keepHall), shut
// behind a pair of great doors until the shards are found.
export const KEEP = { X: 24, ZS: -66, ZN: -108, T: 3 };
export function castle(B, BD, BDec, W, fires) {
  const { X, ZS, ZN, T } = KEEP,
    top = CY + 10;
  const cast = (
    x0,
    y0,
    z0,
    x1,
    y1,
    z1,
    sc = 3,
    under = false,
    o: BoxOpts = {}
  ) => {
    B.box(x0, y0, z0, x1, y1, z1, {
      tiles: { side: "castle", top: "castleTop", bottom: "castleTop" },
      scale: sc,
      skip: under ? [] : ["bottom"],
    });
    if (o.solid !== false) {
      W.box(x0, y0, z0, x1, y1, z1, {
        cast: o.cast ?? true,
        house: o.house ?? null,
      });
    }
  };
  const deco = (x0, y0, z0, x1, y1, z1, sc = 2) =>
    B.box(x0, y0, z0, x1, y1, z1, {
      tiles: { side: "castle", top: "castleTop", bottom: "castle" },
      scale: sc,
    });
  const cWalls = () => {
    // --- the curtain walls ---
    cast(-X, CY - 5, ZS - T, -2.8, top, ZS);
    cast(2.8, CY - 5, ZS - T, X, top, ZS);
    cast(-2.8, CY + 6.5, ZS - T, 2.8, top, ZS, 3, true);
    cast(-X, CY - 5, ZN, X, top, ZN + T);
    const WG = -96,
      wg0 = WG - 2.6,
      wg1 = WG + 2.6; // the west gate's passage (the bridge comes in here)
    cast(-X, CY - 5, ZN + T, -X + T, top, wg0);
    cast(-X, CY - 5, wg1, -X + T, top, ZS - T);
    cast(-X, CY + 5.5, wg0, -X + T, top, wg1, 3, true);
    cast(X - T, CY - 5, ZN + T, X, top, ZS - T);
    const towers = [
      [-25.6, -64.4],
      [25.6, -64.4],
      [-25.6, -109.6],
      [25.6, -109.6],
    ];
    const nearTower = (x, z, pad = 5.0) =>
      towers.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < pad);
    const gateZone = (x, z) =>
      (z > ZS - 4 && Math.abs(x) < 9.5) || (x < -X + 4 && Math.abs(z - WG) < 6);
    return { WG, wg0, wg1, towers, nearTower, gateZone };
  };
  const { WG, wg0, wg1, towers, nearTower, gateZone } = cWalls();
  const cEdge = () => {
    // the outer edge: a machicolated band on corbels, and merlons on it
    const edges = [
      { a0: -X, a1: X, fixed: ZS, axis: "x", out: 1 },
      { a0: -X, a1: X, fixed: ZN, axis: "x", out: -1 },
      { a0: ZN, a1: ZS, fixed: -X, axis: "z", out: -1 },
      { a0: ZN, a1: ZS, fixed: X, axis: "z", out: 1 },
    ];
    const band = (e, P, a) => {
      const [x, z] = P(a + 0.5, 0.3);
      if (nearTower(x, z) || gateZone(x, z)) {
        return;
      }
      const [ax, az] = P(a, 0),
        [bx, bz] = P(a + 1.0, 0.6);
      deco(
        Math.min(ax, bx),
        top - 0.8,
        Math.min(az, bz),
        Math.max(ax, bx),
        top + 0.05,
        Math.max(az, bz)
      ); // the band
      const cw = 0.3,
        f0 = Math.min(e.fixed, e.fixed + 0.55 * e.out),
        f1 = Math.max(e.fixed, e.fixed + 0.55 * e.out);
      if (e.axis === "x") {
        deco(a + 0.35, top - 1.9, f0, a + 0.35 + cw, top - 0.8, f1);
      } else {
        deco(f0, top - 1.9, a + 0.35, f1, top - 0.8, a + 0.35 + cw);
      }
    };
    const merlon = (P, a) => {
      const [x, z] = P(a + 0.5, 0.3);
      if (nearTower(x, z, 5.4) || gateZone(x, z)) {
        return;
      }
      const [ax, az] = P(a, -0.1),
        [bx, bz] = P(a + 1.0, 0.6);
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
    for (const e of edges) {
      const P = (a, d) =>
        e.axis === "x" ? [a, e.fixed + d * e.out] : [e.fixed + d * e.out, a];
      for (let a = e.a0 + 0.5; a < e.a1 - 0.5; a += 1.0) {
        band(e, P, a);
      }
      for (let a = e.a0 + 0.6; a < e.a1 - 1.0; a += 2.0) {
        merlon(P, a);
      }
    }
  };
  cEdge();
  const cParapet = () => {
    // a parapet along the inside of the wall-walk, open where the stairs come up
    const stairGap = (x, z) =>
      Math.abs(Math.abs(x) - (X - T / 2)) < 2 && z < -81.5 && z > -91.0;
    for (const [x0, z0, x1, z1] of [
      [-X + T, ZS - T, X - T, ZS - T + 0.45],
      [-X + T, ZN + T - 0.45, X - T, ZN + T],
      [-X + T - 0.45, ZN + T, -X + T, ZS - T],
      [X - T, ZN + T, X - T + 0.45, ZS - T],
    ]) {
      const along = x1 - x0 > z1 - z0,
        L = along ? x1 - x0 : z1 - z0,
        n = Math.round(L / 3);
      for (let i = 0; i < n; i += 1) {
        const s0 = (along ? x0 : z0) + (i * L) / n,
          s1 = s0 + L / n - 0.02;
        const bx = along ? [s0, z0, s1, z1] : [x0, s0, x1, s1],
          mx = (bx[0] + bx[2]) / 2,
          mz = (bx[1] + bx[3]) / 2;
        if (stairGap(mx, mz)) {
          continue;
        }
        cast(bx[0], top, bx[1], bx[2], top + 0.9, bx[3], 2, false, {
          cast: false,
        });
      }
    }
  };
  cParapet();
  const cButtress = () => {
    // buttresses down the outer faces
    for (const x of [-16, -11, 11, 16]) {
      cast(x - 0.9, CY - 5, ZS, x + 0.9, top - 3, ZS + 1.3);
      rbox(B, [x, top - 2.6, ZS + 0.5], [0.9, 0.75, 0.6], [0.6, 0, 0], {
        tile: "castle",
      });
    }
    for (const x of [-16, -6, 6, 16]) {
      cast(x - 0.9, CY - 5, ZN - 1.3, x + 0.9, top - 3, ZN);
    }
    for (const z of [-78, -86]) {
      cast(-X - 1.3, CY - 5, z - 0.9, -X, top - 3, z + 0.9);
    }
    for (const z of [-78, -88, -98]) {
      cast(X, CY - 5, z - 0.9, X + 1.3, top - 3, z + 0.9);
    }
    // arrow slits and a few lit windows down the outer faces
    for (let a = -X + 4; a < X - 3; a += 4) {
      if (Math.abs(a) > 11) {
        decal(BDec, [a, CY + 4.5, ZS], [0, 0, 1], 0.9, 1.8, "slit");
      }
    }
    for (let a = ZN + 6; a < ZS - 5; a += 6) {
      if (Math.abs(a - WG) > 6) {
        decal(BDec, [-X, CY + 4.5, a], [-1, 0, 0], 0.9, 1.8, "slit");
      }
      decal(BDec, [X, CY + 4.5, a], [1, 0, 0], 0.9, 1.8, "slit");
    }
  };
  cButtress();
  const cTowers = () => {
    // --- the corner towers: battered drums, a string course, a corbelled parapet, merlons, a verdigris spire, a flag ---
    const C0 = [0, -87];
    for (const [cx, cz] of towers) {
      B.prism(cx, cz, CY - 6, CY + 17, 4.6, 4.3, 12, {
        tile: "castle",
        top: false,
        scale: 3,
        nv: 5,
      });
      B.prism(cx, cz, CY + 8.4, CY + 8.8, 4.62, 4.62, 12, {
        tile: "castleTop",
        top: true,
        scale: 2,
      });
      B.prism(cx, cz, CY + 17, CY + 17.9, 4.3, 4.95, 12, {
        tile: "castle",
        capTile: "castleTop",
        scale: 3,
      });
      for (let k = 0; k < 12; k += 1) {
        const a = ((k + 0.5) / 12) * Math.PI * 2;
        B.prism(
          cx + Math.cos(a) * 4.62,
          cz + Math.sin(a) * 4.62,
          CY + 17.9,
          CY + 19.2,
          0.55,
          0.55,
          4,
          { tile: "castle", a0: a + Math.PI / 4, scale: 2 }
        );
      }
      B.prism(cx, cz, CY + 18.6, CY + 31, 4.8, 0.0, 12, {
        tile: "roofTeal",
        uRep: 8,
        vRep: 6,
      });
      B.prism(cx, cz, CY + 18.6, CY + 18.9, 4.85, 4.8, 12, {
        tile: "bronze",
        top: false,
        uRep: 6,
        vRep: 0.2,
      });
      B.prism(cx, cz, CY + 30.6, CY + 33.4, 0.13, 0.03, 4, { tile: "iron" });
      const out = Math.atan2(cz - C0[1], cx - C0[0]),
        ox = Math.cos(out),
        oz = Math.sin(out);
      // a flag: a short pole off the finial, the banner hanging from it
      rbox(
        B,
        [cx + ox * 0.8, CY + 33.05, cz + oz * 0.8],
        [0.04, 0.04, 0.8],
        [0, Math.atan2(ox, oz), 0],
        { tile: "iron" }
      );
      {
        const F = (u, y) => [cx + ox * u, y, cz + oz * u];
        BD.patch(
          F(0.2, CY + 31.0),
          F(1.5, CY + 31.0),
          F(1.5, CY + 33.0),
          F(0.2, CY + 33.0),
          {
            tile: "banner",
            nu: 1,
            nv: 1,
            uRep: 1,
            vRep: 1,
            want: norm(cross([0, 1, 0], [ox, 0, oz])),
          }
        );
      }
      W.cyl(cx, cz, 4.6, CY - 6, CY + 19.2);
      W.casters.push({
        x0: cx - 3.2,
        y0: CY + 18.6,
        z0: cz - 3.2,
        x1: cx + 3.2,
        y1: CY + 25,
        z1: cz + 3.2,
      });
      for (const [da, y, t] of [
        [-0.55, CY + 5, "castleWin"],
        [0, CY + 11.5, "castleWin"],
        [0.55, CY + 5, "castleWin"],
        [0, CY + 1.5, "slit"],
        [-0.8, CY + 13, "slit"],
        [0.8, CY + 13, "slit"],
      ] as unknown as [number, number, number | string, number | string][]) {
        const k = Math.round(((out + da) / (Math.PI * 2)) * 12 - 0.5),
          a = ((k + 0.5) / 12) * Math.PI * 2,
          rr =
            (4.6 - (0.3 * (y - CY + 6)) / 23) * Math.cos(Math.PI / 12) + 0.03;
        decal(
          BDec,
          [cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr],
          [Math.cos(a), 0, Math.sin(a)],
          1.1,
          2.3,
          t,
          t === "castleWin" ? GLOW : undefined
        );
      }
    }
  };
  cTowers();
  const cGate = () => {
    // --- the gatehouse ---
    const GZ0 = ZS - 0.2,
      GZ1 = ZS + 6.4;
    const gateMerlons = (s, xa, xb) => {
      for (let a = xa + 0.4; a < xb - 0.3; a += 0.9) {
        deco(a, CY + 13.0, GZ1, a + 0.3, CY + 14, GZ1 + 0.4);
      }
      for (let a = xa - 0.3; a < xb; a += 1.6) {
        cast(a, CY + 15, GZ1 - 0.25, a + 0.9, CY + 16.4, GZ1 + 0.4, 2, false, {
          cast: false,
        });
      }
      for (let a = GZ0 + 0.4; a < GZ1 - 0.6; a += 1.6) {
        const xo = s < 0 ? xa - 0.4 : xb - 0.3;
        cast(xo, CY + 15, a, xo + 0.7, CY + 16.4, a + 0.9, 2, false, {
          cast: false,
        });
      }
    };
    const gateTower = (s) => {
      const xa = s < 0 ? -8.6 : 2.8,
        xb = s < 0 ? -2.8 : 8.6;
      cast(xa, CY - 5, GZ0, xb, CY + 15, GZ1);
      deco(xa - 0.4, CY + 14, GZ0, xb + 0.4, CY + 15, GZ1 + 0.4);
      gateMerlons(s, xa, xb);
      decal(
        BD,
        [s * 5.7, CY + 8.0, GZ1 + 0.03],
        [0, 0, 1],
        2.8,
        7.6,
        "banner",
        {
          k: 1.05,
        }
      );
      decal(
        BDec,
        [s * 5.7, CY + 12.4, GZ1],
        [0, 0, 1],
        0.9,
        1.9,
        "castleWin",
        GLOW
      );
      decal(
        BDec,
        [s < 0 ? xa : xb, CY + 7, (GZ0 + GZ1) / 2],
        [s, 0, 0],
        0.9,
        1.8,
        "slit"
      );
      brazier(B, W, fires, s * 5.8, CY, GZ1 + 3.2, 1.2);
    };
    for (const s of [-1, 1]) {
      gateTower(s);
    }
    cast(-2.8, CY + 6.5, GZ0, 2.8, CY + 15, GZ1, 3, true);
    for (let a = -2.8; a < 2.6; a += 0.9) {
      deco(a + 0.1, CY + 13.0, GZ1, a + 0.4, CY + 14, GZ1 + 0.4);
    }
    deco(-2.8, CY + 14, GZ1, 2.8, CY + 15, GZ1 + 0.4);
    // the pointed arch: spandrels in the top corners of the opening, front and back
    const archSpandrels = (zf, nz, hw, ys, yt) => {
      for (const s of [-1, 1]) {
        const pts: Vec3[] = [];
        for (let i = 0; i <= 7; i += 1) {
          const t = i / 7,
            k = (Math.PI / 2) * 0.86;
          pts.push([
            s * (hw - (hw * (1 - Math.cos(t * k))) / (1 - Math.cos(k))),
            ys + ((yt - ys) * Math.sin(t * k)) / Math.sin(k),
            zf + nz * 0.01,
          ]);
        }
        const corner = [s * hw, yt, zf + nz * 0.01];
        for (let i = 0; i < 7; i += 1) {
          B.tri(
            corner,
            pts[i],
            pts[i + 1],
            [corner[0] / 3, corner[1] / 3],
            [pts[i][0] / 3, pts[i][1] / 3],
            [pts[i + 1][0] / 3, pts[i + 1][1] / 3],
            "castle",
            { want: [0, 0, nz] }
          );
        }
      }
    };
    archSpandrels(GZ1, 1, 2.8, CY + 3.9, CY + 6.5);
    archSpandrels(ZS - T, -1, 2.8, CY + 3.9, CY + 6.5);
    BD.patch(
      [-2.8, CY + 3.4, ZS + 2.4],
      [2.8, CY + 3.4, ZS + 2.4],
      [2.8, CY + 6.5, ZS + 2.4],
      [-2.8, CY + 6.5, ZS + 2.4],
      { tile: "portcullis", nu: 2, nv: 1, uRep: 2.8, vRep: 1 }
    );
    for (const s of [-1, 1]) {
      fires.push({
        p: [s * 2.62, CY + 2.9, ZS - 0.9],
        w: 0.35,
        h: 0.5,
        dir: [1, 0, 0],
      });
      B.box(
        s * 2.8 - 0.2 * (s > 0 ? 1 : 0),
        CY + 2.5,
        ZS - 1.05,
        s * 2.8 + 0.2 * (s < 0 ? 1 : 0),
        CY + 2.75,
        ZS - 0.75,
        { tile: "iron" }
      );
      W.lights.push({
        p: [s * 2.0, CY + 3.1, ZS - 0.9],
        col: new THREE.Color("#ff9a48"),
        k: 1.3,
        r: 6.5,
      });
    }
    decal(BD, [0, CY + 9.8, ZS - T - 0.03], [0, 0, -1], 2.6, 4.6, "banner", {
      k: 1.05,
    });
  };
  cGate();
  const cWest = () => {
    // --- the west gate: two towers out over the gorge's edge, the arch between them, the bridge coming straight in ---
    const WX0 = -X - 4.6,
      WX1 = -X + 0.2;
    const westTower = (za, zb) => {
      cast(WX0, CY - 6, za, WX1, CY + 13, zb);
      deco(WX0 - 0.4, CY + 12, za - 0.4, WX1, CY + 13, zb + 0.4);
      for (let a = za - 0.3; a < zb; a += 1.5) {
        cast(WX0 - 0.4, CY + 13, a, WX0 + 0.3, CY + 14.3, a + 0.8, 2, false, {
          cast: false,
        });
      }
      for (let a = za + 0.4; a < zb - 0.3; a += 0.9) {
        deco(WX0 - 0.4, CY + 11, a, WX0, CY + 12, a + 0.3);
      }
      decal(
        BD,
        [WX0 - 0.03, CY + 6.6, (za + zb) / 2],
        [-1, 0, 0],
        2.0,
        6.2,
        "banner",
        { k: 1.05 }
      );
      decal(
        BDec,
        [WX0, CY + 10.4, (za + zb) / 2],
        [-1, 0, 0],
        0.8,
        1.7,
        "castleWin",
        GLOW
      );
    };
    for (const [za, zb] of [
      [wg0 - 2.6, wg0],
      [wg1, wg1 + 2.6],
    ]) {
      westTower(za, zb);
    }
    cast(WX0, CY + 5.5, wg0, WX1, CY + 13, wg1, 3, true);
    for (let a = wg0; a < wg1 - 0.5; a += 1.5) {
      cast(
        WX0 - 0.4,
        CY + 13,
        a + 0.2,
        WX0 + 0.3,
        CY + 14.3,
        a + 1.0,
        2,
        false,
        {
          cast: false,
        }
      );
    }
    deco(WX0 - 0.4, CY + 12, wg0, WX0, CY + 13, wg1);
    const westArch = (xf, nx) => {
      for (const s of [-1, 1]) {
        const pts: Vec3[] = [];
        for (let i = 0; i <= 7; i += 1) {
          const tt = i / 7,
            k = (Math.PI / 2) * 0.86;
          pts.push([
            xf + nx * 0.01,
            CY + 3.4 + (2.1 * Math.sin(tt * k)) / Math.sin(k),
            WG + s * (2.6 - (2.6 * (1 - Math.cos(tt * k))) / (1 - Math.cos(k))),
          ]);
        }
        const corner = [xf + nx * 0.01, CY + 5.5, WG + s * 2.6];
        for (let i = 0; i < 7; i += 1) {
          B.tri(
            corner,
            pts[i],
            pts[i + 1],
            [corner[2] / 3, corner[1] / 3],
            [pts[i][2] / 3, pts[i][1] / 3],
            [pts[i + 1][2] / 3, pts[i + 1][1] / 3],
            "castle",
            { want: [nx, 0, 0] }
          );
        }
      }
    };
    for (const [xf, nx] of [
      [WX0, -1],
      [-X + T, 1],
    ]) {
      westArch(xf, nx);
    }
    BD.patch(
      [-X - 1.6, CY + 3.0, wg0],
      [-X - 1.6, CY + 3.0, wg1],
      [-X - 1.6, CY + 5.5, wg1],
      [-X - 1.6, CY + 5.5, wg0],
      { tile: "portcullis", nu: 2, nv: 1, uRep: 2.6, vRep: 1 }
    );
    for (const s of [-1, 1]) {
      fires.push({
        p: [-X + 1.5, CY + 2.9, WG + s * 2.42],
        w: 0.35,
        h: 0.5,
        dir: [0, 0, 1],
      });
      W.lights.push({
        p: [-X + 1.5, CY + 3.1, WG + s * 1.8],
        col: new THREE.Color("#ff9a48"),
        k: 1.2,
        r: 6,
      });
    }
  };
  cWest();
  const cStairs = () => {
    // --- the grand stairs: two flights and a landing inside each side wall, with a parapet on the open side ---
    for (const s of [-1, 1]) {
      castleStair(B, W, BDec, fires, s);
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
    cast(bx0, CY - 0.5, bz0, bx1, CY + 17, bz1);
    deco(bx0 - 0.25, CY + 8, bz0 - 0.25, bx1 + 0.25, CY + 8.4, bz1 + 0.25);
    deco(bx0 - 0.3, CY + 16.6, bz0 - 0.3, bx1 + 0.3, CY + 17.2, bz1 + 0.3);
    for (const [px, pz] of [
      [bx0, bz0],
      [bx1 - 0.9, bz0],
      [bx0, bz1 - 0.9],
      [bx1 - 0.9, bz1 - 0.9],
    ]) {
      cast(px, CY + 17, pz, px + 0.9, CY + 22.6, pz + 0.9, 2);
    }
    cast(
      bx0 - 0.3,
      CY + 22.6,
      bz0 - 0.3,
      bx1 + 0.3,
      CY + 23.4,
      bz1 + 0.3,
      2,
      true
    );
    B.prism(bcx, bcz, CY + 23.4, CY + 30.5, 4.2, 0.0, 4, {
      tile: "roofTeal",
      a0: Math.PI / 4,
      uRep: 4,
      vRep: 4,
    });
    B.prism(bcx, bcz, CY + 30.2, CY + 32.4, 0.12, 0.02, 4, { tile: "iron" });
    B.box(bx0 + 0.2, CY + 21.9, bcz - 0.12, bx1 - 0.2, CY + 22.2, bcz + 0.12, {
      tile: "wood",
    });
    decal(BDec, [bcx, CY + 1.25, bz1], [0, 0, 1], 1.2, 2.5, "door");
    for (const y of [CY + 5, CY + 11.5]) {
      decal(BDec, [bcx, y, bz1], [0, 0, 1], 0.9, 1.9, "castleWin", GLOW);
    }
    return { bcx, bcz };
  };
  const { bcx, bcz } = cBell();
  const cCourt = () => {
    // --- the courtyard: a well, braziers, a cart, hay, a weapon rack, a training dummy, statues ---
    const wx = -9,
      wz = -75;
    B.prism(wx, wz, CY - 0.3, CY + 0.8, 1.0, 1.0, 8, {
      tile: "stone",
      top: false,
    });
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2,
        b = ((k + 1) / 8) * Math.PI * 2,
        O = (t, rr) => [wx + Math.cos(t) * rr, CY + 0.8, wz + Math.sin(t) * rr];
      B.patch(O(a, 1.0), O(b, 1.0), O(b, 0.72), O(a, 0.72), {
        tile: "stone",
        nu: 1,
        nv: 1,
        uRep: 1,
        vRep: 0.2,
        want: [0, 1, 0],
      });
      const I0 = O(a, 0.72),
        I1 = O(b, 0.72);
      B.patch(add(I0, [0, -1.0, 0]), add(I1, [0, -1.0, 0]), I1, I0, {
        tile: "stone",
        nu: 1,
        nv: 1,
        uRep: 0.6,
        vRep: 0.5,
        want: [-Math.cos((a + b) / 2), 0, -Math.sin((a + b) / 2)],
      });
    }
    B.prism(wx, wz, CY - 0.25, CY - 0.2, 0.72, 0.72, 8, {
      tile: "water",
      hint: { k: 0.5 },
    });
    for (const s of [-1, 1]) {
      B.box(
        wx + s * 0.9 - 0.08,
        CY + 0.8,
        wz - 0.08,
        wx + s * 0.9 + 0.08,
        CY + 2.6,
        wz + 0.08,
        { tile: "wood" }
      );
      W.cyl(wx + s * 0.9, wz, 0.1, CY + 0.8, CY + 2.6);
    }
    B.box(wx - 1.05, CY + 2.5, wz - 0.07, wx + 1.05, CY + 2.66, wz + 0.07, {
      tile: "wood",
    });
    B.prism(wx + 0.3, wz, CY + 1.9, CY + 2.3, 0.18, 0.2, 6, { tile: "barrel" });
    W.cyl(wx, wz, 1.0, CY - 0.3, CY + 0.8, { ri: 0.72, innerTop: CY - 0.2 });
    for (const s of [-1, 1]) {
      brazier(B, W, fires, s * 9.5, CY, -79, 1.0);
    }
    cart(B, W, 9.5, -73, CY);
    for (const [x, z, h] of [
      [14.6, -74.2, 0.8],
      [14.6, -75.4, 0.8],
      [14.6, -74.8, 1.6],
      [16.2, -74.6, 0.8],
    ]) {
      B.box(x - 0.6, CY + h - 0.8, z - 0.45, x + 0.6, CY + h, z + 0.45, {
        tile: "hay",
        skip: ["bottom"],
      });
      W.box(x - 0.6, CY + h - 0.8, z - 0.45, x + 0.6, CY + h, z + 0.45);
    }
    // a weapon rack and a straw training dummy
    {
      const x = 6.5,
        z = -78.5;
      B.box(x - 1.2, CY, z - 0.1, x - 1.05, CY + 1.6, z + 0.1, {
        tile: "wood",
      });
      B.box(x + 1.05, CY, z - 0.1, x + 1.2, CY + 1.6, z + 0.1, {
        tile: "wood",
      });
      B.box(x - 1.2, CY + 1.4, z - 0.08, x + 1.2, CY + 1.55, z + 0.08, {
        tile: "wood",
      });
      for (let i = 0; i < 5; i += 1) {
        const sx = x - 0.85 + i * 0.42;
        rbox(B, [sx, CY + 1.25, z + 0.12], [0.03, 1.2, 0.03], [0.12, 0, 0], {
          tile: "wood",
        });
        B.prism(sx, z + 0.26, CY + 2.35, CY + 2.6, 0.06, 0.0, 4, {
          tile: "iron",
        });
      }
      W.box(x - 1.2, CY, z - 0.3, x + 1.2, CY + 1.6, z + 0.3);
    }
    {
      const x = 3.5,
        z = -76;
      B.prism(x, z, CY, CY + 1.9, 0.07, 0.07, 5, { tile: "wood" });
      B.prism(x, z, CY + 0.8, CY + 1.6, 0.3, 0.26, 6, { tile: "sack" });
      B.prism(x, z, CY + 1.6, CY + 1.95, 0.16, 0.14, 6, { tile: "sack" });
      rbox(B, [x, CY + 1.45, z], [0.7, 0.05, 0.05], [0, 0, 0], {
        tile: "wood",
      });
      W.cyl(x, z, 0.32, CY, CY + 1.9);
    }
    // stone knights either side of the keep door
    for (const s of [-1, 1]) {
      statue(B, W, s * 4.9, CY, -82.4);
    }
    // the bell's place
    return { wx, wz };
  };
  const { wx, wz } = cCourt();
  return {
    wallTop: top,
    wellTop: [wx, CY + 0.8, wz],
    bell: new THREE.Vector3(bcx, CY + 21.9, bcz),
  };
}
export function castleStair(B, W, BDec, fires, s) {
  const { X, ZS, T } = KEEP;
  const xw = s * (X - T),
    xo = s * (X - T - 3.0),
    xa = Math.min(xw, xo),
    xb = Math.max(xw, xo),
    xp0 = s < 0 ? xb : xa - 0.45,
    xp1 = xp0 + 0.45;
  const n = 11,
    rise = 10 / 22,
    run = 0.56;
  let z = ZS - T - 4.0,
    y = CY;
  const step = (z0, z1, y1) => {
    B.box(xa, CY - 0.5, z0, xb, y1, z1, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 2,
      skip: ["bottom"],
    });
    W.box(xa, CY - 0.5, z0, xb, y1, z1);
    W.box(xp0, y1, z0, xp1, y1 + 0.95, z1, { cast: false });
  };
  // the open side: one masonry wall from the courtyard up to a coping that follows the flight (or lies level on a landing)
  const pxo = s < 0 ? xp1 : xp0,
    pxi = s < 0 ? xp0 : xp1,
    side = (za, ya, zb, yb, level = false) =>
      stairSide(B, s, pxo, pxi, rise, za, ya, zb, yb, level);
  for (let flight = 0; flight < 2; flight += 1) {
    const z0 = z,
      y0 = y;
    for (let i = 0; i < n; i += 1) {
      y += rise;
      step(z - run, z, y);
      z -= run;
    }
    side(z0, y0, z, y);
    if (flight === 0) {
      step(z - 3.0, z, y);
      side(z, y, z - 3.0, y, true);
      decal(
        BDec,
        [xw, y + 2.4, z - 1.5],
        [-s, 0, 0],
        0.9,
        1.9,
        "castleWin",
        GLOW
      );
      brazier(B, W, fires, xw - s * 0.6, y, z - 1.5, 0.7);
      z -= 3.0;
    }
  }
  // the head of the stair: a landing level with the wall-walk (open to it on the wall side), walled at its end
  step(z - 2.0, z, y);
  side(z, y, z - 2.0, y, true);
  B.box(xa, y, z - 2.45, xb, y + 0.95, z - 2.0, {
    tiles: { side: "castle", top: "castleTop" },
    scale: 2,
  });
  W.box(xa, y, z - 2.45, xb, y + 0.95, z - 2.0);
  B.box(xa - 0.06, y + 0.95, z - 2.51, xb + 0.06, y + 1.07, z - 1.94, {
    tile: "stone",
    scale: 2,
  });
  W.box(xp0, y, z - 2.0, xp1, y + 0.95, z, { cast: false });
  // a blind arch under the first flight
  decal(
    BDec,
    [s < 0 ? xb : xa, CY + 1.45, ZS - T - 8.5],
    [-s, 0, 0],
    1.6,
    2.5,
    "gate"
  );
}
// the open side of a stair: one masonry wall from the courtyard up to a coping that follows the flight (or lies level on a landing)
export function stairSide(B, s, pxo, pxi, rise, za, ya, zb, yb, level) {
  const coping = (zz) =>
      level
        ? ya + 0.95
        : ya + ((yb - ya) * (za - zz)) / (za - zb) + rise * 0.5 + 0.95,
    lo = (zz) => coping(zz) - 1.4;
  const wa = {
    tile: "castle",
    uv: "world",
    uDir: [0, 0, -1],
    vDir: [0, 1, 0],
    scale: 2,
    nu: 3,
    nv: 4,
  };
  B.patch(
    [pxo, CY - 0.5, za],
    [pxo, CY - 0.5, zb],
    [pxo, coping(zb), zb],
    [pxo, coping(za), za],
    { ...wa, want: [-s, 0, 0] }
  );
  B.patch(
    [pxi, lo(zb), zb],
    [pxi, lo(za), za],
    [pxi, coping(za), za],
    [pxi, coping(zb), zb],
    { ...wa, nv: 1, want: [s, 0, 0] }
  );
  const c0 = Math.min(pxo, pxi) - 0.06,
    c1 = Math.max(pxo, pxi) + 0.06;
  B.patch(
    [c0, coping(za) + 0.12, za],
    [c1, coping(za) + 0.12, za],
    [c1, coping(zb) + 0.12, zb],
    [c0, coping(zb) + 0.12, zb],
    {
      tile: "castleTop",
      nu: 2,
      nv: 1,
      uRep: 0.3,
      vRep: Math.abs(za - zb) / 2,
      want: [0, 1, 0],
    }
  );
  for (const [zz, nz] of [
    [za, 1],
    [zb, -1],
  ]) {
    B.patch(
      [c0, coping(zz), zz],
      [c1, coping(zz), zz],
      [c1, coping(zz) + 0.12, zz],
      [c0, coping(zz) + 0.12, zz],
      {
        tile: "stone",
        nu: 1,
        nv: 1,
        uRep: 0.3,
        vRep: 0.1,
        want: [0, 0, nz],
      }
    );
  }
  for (const [xx, nx] of [
    [c0, -1],
    [c1, 1],
  ]) {
    B.patch(
      [xx, coping(za), za],
      [xx, coping(zb), zb],
      [xx, coping(zb) + 0.12, zb],
      [xx, coping(za) + 0.12, za],
      {
        tile: "stone",
        nu: 2,
        nv: 1,
        uRep: Math.abs(za - zb) / 2,
        vRep: 0.1,
        want: [nx, 0, 0],
      }
    );
  }
  for (const [zz, nz] of [
    [za, 1],
    [zb, -1],
  ]) {
    B.patch(
      [pxo, CY - 0.5, zz],
      [pxi, CY - 0.5, zz],
      [pxi, coping(zz), zz],
      [pxo, coping(zz), zz],
      {
        tile: "castle",
        nu: 1,
        nv: 3,
        uRep: 0.25,
        vRep: (coping(zz) - CY) / 2,
        want: [0, 0, nz],
      }
    );
  }
}
// a cart with two spoked wheels
