// The keep's ground floor is the great hall: a long vaulted room, trestle tables and a dais with the
// throne at its far end, a hearth at each side, banners and shields on the walls, and the rose window
// over the doors. HALL's coordinates are the room's footprint (keep.ts's great doors read them too).
import * as THREE from "three";
import { GLOW, brazier, decal } from "./structures.ts";
import { CY } from "./terrain.ts";

type Vec3 = number[];

// ---------- the keep, and the great hall inside it ----------
// Thick walls round a hall of pillars, a carpet up to a dais and an empty throne, braziers, a chandelier and
// banners. The hall is a room (fade groups 11-15) like the cottages, so the camera can see in; the keep's whole
// upper body and its roofs are the "roof" group. The great doors are moving meshes in main.js: until the
// finale a fixed collider keeps them shut.
export const HALL = {
  x0: -12,
  x1: 12,
  z0: -105,
  z1: -84,
  wall: 1.6,
  ceil: CY + 9,
  KT: CY + 24,
  door: 2.4,
  doorH: CY + 6,
};
export function keepHall(B, BD, BDec, W, fires) {
  const { x0, x1, z0, z1, wall: t, ceil, KT, door, doorH } = HALL,
    hi = 2,
    ids = { s: 11, n: 12, e: 13, w: 14, roof: 15 };
  const cast = (a0, y0, b0, a1, y1, b1, under = false) => {
    B.box(a0, y0, b0, a1, y1, b1, {
      tiles: { side: "castle", top: "castleTop", bottom: "planks" },
      scale: 3,
      skip: under ? [] : ["bottom"],
    });
    W.box(a0, y0, b0, a1, y1, b1, { house: hi });
  };
  const deco = (a0, y0, b0, a1, y1, b1) =>
    B.box(a0, y0, b0, a1, y1, b1, {
      tiles: { side: "castle", top: "castleTop", bottom: "castle" },
      scale: 2,
    });
  const fadeAll = (id) => {
    B.fadeId = id;
    BD.fadeId = id;
    BDec.fadeId = id;
  };
  const kWalls = () => {
    // the walls
    fadeAll(ids.s);
    cast(x0, CY - 1, z1 - t, -door, ceil, z1);
    cast(door, CY - 1, z1 - t, x1, ceil, z1);
    cast(-door, doorH, z1 - t, door, ceil, z1, true);
    // the door arch, front and back, and its soffit
    for (const [zf, nz] of [
      [z1, 1],
      [z1 - t, -1],
    ]) {
      for (const s of [-1, 1]) {
        const pts: Vec3[] = [];
        for (let i = 0; i <= 7; i += 1) {
          const tt = i / 7,
            k = (Math.PI / 2) * 0.86;
          pts.push([
            s * (door - (door * (1 - Math.cos(tt * k))) / (1 - Math.cos(k))),
            CY + 4.4 + (1.6 * Math.sin(tt * k)) / Math.sin(k),
            zf + nz * 0.01,
          ]);
        }
        const corner = [s * door, doorH, zf + nz * 0.01];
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
    }
  };
  kWalls();
  const kPorch = () => {
    fadeAll(0);
    for (const [b0, b1, y1] of [
      [z1, z1 + 1.4, CY + 0.4],
      [z1 + 1.4, z1 + 2.2, CY + 0.2],
    ]) {
      B.box(-3.6, CY - 0.3, b0, 3.6, y1, b1, {
        tiles: { side: "stone", top: "castleTop" },
        skip: ["bottom"],
      });
      W.box(-3.6, CY - 0.3, b0, 3.6, y1, b1);
    }
    fadeAll(ids.s);
    decal(BD, [-5.8, CY + 4.6, z1 + 0.03], [0, 0, 1], 2.2, 7.0, "banner", {
      k: 1.05,
    });
    decal(BD, [5.8, CY + 4.6, z1 + 0.03], [0, 0, 1], 2.2, 7.0, "banner", {
      k: 1.05,
    });
    for (const s of [-1, 1]) {
      B.box(s * 3.1 - 0.08, CY + 3.3, z1, s * 3.1 + 0.08, CY + 3.55, z1 + 0.4, {
        tile: "iron",
      });
      fires.push({
        p: [s * 3.1, CY + 3.5, z1 + 0.35],
        w: 0.4,
        h: 0.55,
        dir: [0, 0, 1],
      });
      W.lights.push({
        p: [s * 3.1, CY + 3.9, z1 + 0.9],
        col: new THREE.Color("#ff9a48"),
        k: 1.4,
        r: 7,
      });
    }
    fadeAll(ids.n);
    cast(x0, CY - 1, z0, x1, ceil, z0 + t);
    fadeAll(ids.e);
    cast(x1 - t, CY - 1, z0 + t, x1, ceil, z1 - t);
    fadeAll(ids.w);
    cast(x0, CY - 1, z0 + t, x0 + t, ceil, z1 - t);
  };
  kPorch();
  const kUpper = () => {
    // the upper keep, its battlements, turrets, spire and windows: all one fade group with the hall's ceiling
    fadeAll(ids.roof);
    cast(x0, ceil, z0, x1, KT, z1, true);
    deco(x0 - 0.35, KT - 1.2, z0 - 0.35, x1 + 0.35, KT, z1 + 0.35);
    for (let a = x0 + 1.6; a < x1 - 2.0; a += 1.8) {
      B.box(a, KT, z1 - 0.2, a + 0.9, KT + 1.2, z1 + 0.35, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 2,
        skip: ["bottom"],
      });
    }
    for (let a = z0 + 1.6; a < z1 - 2.0; a += 1.8) {
      for (const xx of [x0 - 0.35, x1 - 0.2]) {
        B.box(xx, KT, a, xx + 0.55, KT + 1.2, a + 0.9, {
          tiles: { side: "castle", top: "castleTop" },
          scale: 2,
          skip: ["bottom"],
        });
      }
    }
  };
  kUpper();
  const kTurrets = () => {
    for (const [tx, tz] of [
      [x0, z1],
      [x1, z1],
      [x0, z0],
      [x1, z0],
    ]) {
      B.prism(tx, tz, KT - 4, KT - 1.5, 0.3, 1.85, 8, {
        tile: "castle",
        top: false,
        scale: 2,
        a0: Math.PI / 8,
      });
      B.prism(tx, tz, KT - 1.5, KT + 4.0, 1.85, 1.85, 8, {
        tile: "castle",
        top: false,
        scale: 2,
        a0: Math.PI / 8,
      });
      B.prism(tx, tz, KT + 3.9, KT + 10.5, 2.05, 0.0, 8, {
        tile: "roofTeal",
        uRep: 4,
        vRep: 4,
        a0: Math.PI / 8,
      });
      B.prism(tx, tz, KT + 3.9, KT + 4.15, 2.1, 2.05, 8, {
        tile: "bronze",
        top: false,
        a0: Math.PI / 8,
        uRep: 4,
        vRep: 0.2,
      });
      B.prism(tx, tz, KT + 10.3, KT + 11.8, 0.09, 0.02, 4, { tile: "iron" });
      W.cyl(tx, tz, 1.85, KT - 1.5, KT + 4, { cast: false });
      decal(
        BDec,
        [tx + Math.sign(tx) * 1.73, KT + 1.2, tz],
        [Math.sign(tx), 0, 0],
        0.7,
        1.4,
        "castleWin",
        GLOW
      );
    }
    B.box(-4, KT, -99, 4, KT + 7, -91, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 3,
      skip: ["bottom"],
    });
    deco(-4.3, KT + 6.6, -99.3, 4.3, KT + 7.2, -90.7);
    B.prism(0, -95, KT + 7.2, KT + 20, 5.95, 0.0, 4, {
      tile: "roofTeal",
      a0: Math.PI / 4,
      uRep: 5,
      vRep: 6,
    });
    B.prism(0, -95, KT + 19.6, KT + 23.5, 0.18, 0.03, 4, { tile: "iron" });
    for (const [c, n] of [
      [
        [0, KT + 3.6, -91],
        [0, 0, 1],
      ],
      [
        [0, KT + 3.6, -99],
        [0, 0, -1],
      ],
      [
        [4, KT + 3.6, -95],
        [1, 0, 0],
      ],
      [
        [-4, KT + 3.6, -95],
        [-1, 0, 0],
      ],
    ]) {
      decal(BDec, c, n, 1.2, 2.6, "castleWin", GLOW);
    }
    W.casters.push({ x0: -4, y0: KT, z0: -99, x1: 4, y1: KT + 12, z1: -91 });
    decal(BDec, [0, CY + 13.2, z1], [0, 0, 1], 5.2, 5.2, "glass", GLOW);
  };
  kTurrets();
  const kWindows = () => {
    for (const s of [-1, 1]) {
      for (const y of [CY + 11.5, CY + 18.5]) {
        decal(BDec, [s * 7.2, y, z1], [0, 0, 1], 1.3, 2.8, "castleWin", GLOW);
      }
      decal(
        BDec,
        [s * 2.2, CY + 19.2, z1],
        [0, 0, 1],
        1.1,
        2.4,
        "castleWin",
        GLOW
      );
      for (const z of [-89, -95, -101]) {
        decal(
          BDec,
          [s * x1, CY + 13, z],
          [s, 0, 0],
          1.3,
          2.8,
          "castleWin",
          GLOW
        );
      }
    }
  };
  kWindows();
  const kFloor = () => {
    // inside: a stone floor, two rows of pillars, the carpet, the dais and the throne, braziers, a chandelier, banners
    fadeAll(0);
    B.patch(
      [x0 + t, CY + 0.02, z1 - t],
      [x1 - t, CY + 0.02, z1 - t],
      [x1 - t, CY + 0.02, z0 + t],
      [x0 + t, CY + 0.02, z0 + t],
      {
        tile: "castleTop",
        uv: "world",
        uDir: [1, 0, 0],
        vDir: [0, 0, -1],
        scale: 2,
        want: [0, 1, 0],
      }
    );
    W.box(x0 + t, CY - 0.7, z0 + t, x1 - t, CY + 0.02, z1 - t, { cast: false }); // you walk on it (the ground is sunk below)
    for (const s of [-1, 1]) {
      for (const z of [-89.5, -94.5, -99.5]) {
        const x = s * 5.2;
        B.prism(x, z, CY, CY + 0.4, 0.85, 0.75, 8, {
          tile: "stone",
          a0: Math.PI / 8,
        });
        B.prism(x, z, CY + 0.4, ceil - 0.6, 0.55, 0.5, 8, {
          tile: "castle",
          top: false,
          scale: 2,
          nv: 3,
        });
        B.prism(x, z, ceil - 0.6, ceil, 0.5, 0.85, 8, {
          tile: "stone",
          a0: Math.PI / 8,
        });
        W.cyl(x, z, 0.6, CY, ceil, { cast: false });
        B.box(
          x - s * 0.55 - 0.06,
          CY + 3.4,
          z - 0.06,
          x - s * 0.55 + 0.06,
          CY + 3.6,
          z + 0.06,
          { tile: "iron" }
        );
      }
    }
    BDec.patch(
      [-1.3, CY + 0.04, z1 - t],
      [1.3, CY + 0.04, z1 - t],
      [1.3, CY + 0.04, -98.6],
      [-1.3, CY + 0.04, -98.6],
      { tile: "rug", nu: 1, nv: 4, uRep: 1, vRep: 5, want: [0, 1, 0] }
    );
    for (const [a0, b0, a1, b1, y1] of [
      [-4.6, -103.4, 4.6, -99.4, CY + 0.6],
      [-4.6, -99.4, 4.6, -98.6, CY + 0.3],
    ]) {
      B.box(a0, CY - 0.2, b0, a1, y1, b1, {
        tiles: { side: "stone", top: "castleTop" },
        skip: ["bottom"],
      });
      W.box(a0, CY - 0.2, b0, a1, y1, b1);
    }
  };
  kFloor();
  const kThrone = () => {
    // the throne: a high-backed seat in dark oak and gold, a red cushion
    const ty = CY + 0.6,
      tz = -102;
    B.box(-0.85, ty, tz - 0.55, 0.85, ty + 0.55, tz + 0.55, {
      tiles: { side: "wood", top: "rug" },
    });
    B.box(-0.85, ty, tz - 0.75, 0.85, ty + 3.2, tz - 0.55, {
      tiles: { side: "wood", s: "rug" },
    });
    for (const s of [-1, 1]) {
      B.box(
        s * 0.85 - 0.15,
        ty,
        tz - 0.75,
        s * 0.85 + 0.15,
        ty + 1.05,
        tz + 0.6,
        { tile: "wood" }
      );
      B.prism(s * 0.85, tz - 0.65, ty + 3.2, ty + 3.75, 0.12, 0.02, 4, {
        tile: "bronze",
      });
    }
    B.prism(0, tz - 0.65, ty + 3.2, ty + 4.0, 0.2, 0.02, 4, { tile: "bronze" });
    W.box(-1.0, ty, tz - 0.75, 1.0, ty + 1.1, tz + 0.6);
  };
  kThrone();
  const kFurn = () => {
    // braziers by the dais, a chandelier of candles, wall torches, banners, a long table
    const R = {
      hi,
      name: "THE GREAT HALL",
      x0: x0 + t,
      z0: z0 + t,
      x1: x1 - t,
      z1: z1 - t,
      y0: CY,
      y1: ceil,
      yaw: 0.0,
      ids,
      windows: [],
      lights: [],
      amb: new THREE.Color("#5a5068"),
      outer: { x0, z0, x1, z1, top: KT },
      w: 0,
      doors: [
        {
          center: [0, CY, z1 - t / 2],
          w: door * 2,
          h: 6,
          u: [1, 0, 0],
          out: [0, 0, 1],
          y0: CY,
          noPhys: true,
        },
      ],
    };
    for (const s of [-1, 1]) {
      brazier(B, W, fires, s * 3.4, CY + 0.6, -100.5, 1.0);
      W.lights.pop();
      R.lights.push({
        p: [s * 3.4, CY + 2.4, -100.5],
        col: new THREE.Color("#ffa060"),
        k: 1.3,
        r: 9,
      });
    }
    {
      const cx = 0,
        cz = -93,
        cy = CY + 6.4;
      B.prism(cx, cz, cy, cy + 0.15, 1.7, 1.7, 8, {
        tile: "iron",
        bottom: true,
      });
      for (let k = 0; k < 4; k += 1) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4,
          px = cx + Math.cos(a) * 1.2,
          pz = cz + Math.sin(a) * 1.2;
        B.box(px - 0.025, cy + 0.15, pz - 0.025, px + 0.025, ceil, pz + 0.025, {
          tile: "iron",
        });
      }
      for (let k = 0; k < 8; k += 1) {
        const a = ((k + 0.5) / 8) * Math.PI * 2;
        fires.push({
          p: [cx + Math.cos(a) * 1.6, cy + 0.15, cz + Math.sin(a) * 1.6],
          w: 0.18,
          h: 0.3,
          dir: [0, 0, 1],
        });
      }
      R.lights.push({
        p: [cx, cy - 0.5, cz],
        col: new THREE.Color("#ffd8a0"),
        k: 1.2,
        r: 11,
      });
    }
    return { R };
  };
  const { R } = kFurn();
  const kTorches = () => {
    for (const s of [-1, 1]) {
      for (const z of [-89.5, -99.5]) {
        R.lights.push({
          p: [s * 4.4, CY + 3.8, z],
          col: new THREE.Color("#ff9a48"),
          k: 0.9,
          r: 6,
        });
      }
    }
    for (const s of [-1, 1]) {
      for (const z of [-89.5, -94.5, -99.5]) {
        fires.push({
          p: [s * 4.65, CY + 3.6, z],
          w: 0.28,
          h: 0.4,
          dir: [s, 0, 0],
        });
      }
    }
  };
  kTorches();
  const kBanners = () => {
    BD.fadeId = ids.e;
    for (const z of [-92, -97]) {
      decal(BD, [x1 - t - 0.03, CY + 5.0, z], [-1, 0, 0], 1.8, 5.2, "banner", {
        k: 1.0,
      });
    }
    BD.fadeId = ids.w;
    for (const z of [-92, -97]) {
      decal(BD, [x0 + t + 0.03, CY + 5.0, z], [1, 0, 0], 1.8, 5.2, "banner", {
        k: 1.0,
      });
    }
    BD.fadeId = ids.n;
    decal(BD, [0, CY + 5.2, z0 + t + 0.03], [0, 0, 1], 3.2, 6.0, "banner", {
      k: 1.05,
    });
    fadeAll(0);
    B.box(-9.4, CY + 0.78, -100, -7.8, CY + 0.88, -87.5, {
      tiles: { top: "planks", side: "wood" },
    });
    for (const z of [-99.5, -88]) {
      for (const xx of [-9.3, -7.9]) {
        B.box(xx - 0.05, CY, z - 0.05, xx + 0.05, CY + 0.78, z + 0.05, {
          tile: "wood",
        });
      }
    }
    W.box(-9.4, CY, -100, -7.8, CY + 0.88, -87.5);
    B.box(-7.4, CY + 0.42, -99.5, -7.0, CY + 0.5, -88, { tile: "planks" });
  };
  kBanners();
  W.box(-7.4, CY, -99.5, -7.0, CY + 0.5, -88);
  W.rooms.push(R);
  return R;
}
