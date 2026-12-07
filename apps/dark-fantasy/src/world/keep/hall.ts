// The keep's ground floor is the great hall: a long vaulted room, trestle tables and a dais with the
// throne at its far end, a hearth at each side, banners and shields on the walls, and the rose window
// over the doors. HALL's coordinates are the room's footprint (keep.ts's great doors read them too).
import * as THREE from "three";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";
import { KEEP_Y } from "../hollowmere/terrain.ts";
import { brazier, decal } from "../shared/furniture.ts";
import { GLOW } from "../shared/structures.ts";
import type { FireSpot, Vec3 } from "../shared/types.ts";

// a point light baked into the hall's room
interface RoomLight {
  p: Vec3;
  col: THREE.Color;
  k: number;
  r: number;
}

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
  ceil: KEEP_Y + 9,
  KT: KEEP_Y + 24,
  door: 2.4,
  doorH: KEEP_Y + 6,
};
export function keepHall(
  builder: Builder,
  twoSided: Builder,
  decals: Builder,
  world: World,
  fires: FireSpot[]
) {
  const { x0, x1, z0, z1, wall, ceil, KT: keepTop, door, doorH } = HALL,
    houseId = 2,
    ids = { s: 11, n: 12, e: 13, w: 14, roof: 15 };
  const cast = (
    a0: number,
    y0: number,
    b0: number,
    a1: number,
    y1: number,
    b1: number,
    under = false
  ) => {
    builder.box(a0, y0, b0, a1, y1, b1, {
      tiles: { side: "castle", top: "castleTop", bottom: "planks" },
      scale: 3,
      skip: under ? [] : ["bottom"],
    });
    world.box(a0, y0, b0, a1, y1, b1, { house: houseId });
  };
  const deco = (
    a0: number,
    y0: number,
    b0: number,
    a1: number,
    y1: number,
    b1: number
  ) =>
    builder.box(a0, y0, b0, a1, y1, b1, {
      tiles: { side: "castle", top: "castleTop", bottom: "castle" },
      scale: 2,
    });
  const fadeAll = (id: number) => {
    builder.fadeId = id;
    twoSided.fadeId = id;
    decals.fadeId = id;
  };
  const kWalls = () => {
    // the walls
    fadeAll(ids.s);
    cast(x0, KEEP_Y - 1, z1 - wall, -door, ceil, z1);
    cast(door, KEEP_Y - 1, z1 - wall, x1, ceil, z1);
    cast(-door, doorH, z1 - wall, door, ceil, z1, true);
    // the door arch, front and back, and its soffit
    for (const [faceZ, normalZ] of [
      [z1, 1],
      [z1 - wall, -1],
    ]) {
      for (const side of [-1, 1]) {
        const pts: Vec3[] = [];
        for (let i = 0; i <= 7; i += 1) {
          const frac = i / 7,
            arcAngle = (Math.PI / 2) * 0.86;
          pts.push([
            side *
              (door -
                (door * (1 - Math.cos(frac * arcAngle))) /
                  (1 - Math.cos(arcAngle))),
            KEEP_Y +
              4.4 +
              (1.6 * Math.sin(frac * arcAngle)) / Math.sin(arcAngle),
            faceZ + normalZ * 0.01,
          ]);
        }
        const corner = [side * door, doorH, faceZ + normalZ * 0.01];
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
    }
  };
  kWalls();
  const kPorch = () => {
    fadeAll(0);
    for (const [b0, b1, y1] of [
      [z1, z1 + 1.4, KEEP_Y + 0.4],
      [z1 + 1.4, z1 + 2.2, KEEP_Y + 0.2],
    ]) {
      builder.box(-3.6, KEEP_Y - 0.3, b0, 3.6, y1, b1, {
        tiles: { side: "stone", top: "castleTop" },
        skip: ["bottom"],
      });
      world.box(-3.6, KEEP_Y - 0.3, b0, 3.6, y1, b1);
    }
    fadeAll(ids.s);
    decal(
      twoSided,
      [-5.8, KEEP_Y + 4.6, z1 + 0.03],
      [0, 0, 1],
      2.2,
      7.0,
      "banner",
      {
        k: 1.05,
      }
    );
    decal(
      twoSided,
      [5.8, KEEP_Y + 4.6, z1 + 0.03],
      [0, 0, 1],
      2.2,
      7.0,
      "banner",
      {
        k: 1.05,
      }
    );
    for (const side of [-1, 1]) {
      builder.box(
        side * 3.1 - 0.08,
        KEEP_Y + 3.3,
        z1,
        side * 3.1 + 0.08,
        KEEP_Y + 3.55,
        z1 + 0.4,
        {
          tile: "iron",
        }
      );
      fires.push({
        p: [side * 3.1, KEEP_Y + 3.5, z1 + 0.35],
        w: 0.4,
        h: 0.55,
        dir: [0, 0, 1],
      });
      world.lights.push({
        p: [side * 3.1, KEEP_Y + 3.9, z1 + 0.9],
        col: new THREE.Color("#ff9a48"),
        k: 1.4,
        r: 7,
      });
    }
    fadeAll(ids.n);
    cast(x0, KEEP_Y - 1, z0, x1, ceil, z0 + wall);
    fadeAll(ids.e);
    cast(x1 - wall, KEEP_Y - 1, z0 + wall, x1, ceil, z1 - wall);
    fadeAll(ids.w);
    cast(x0, KEEP_Y - 1, z0 + wall, x0 + wall, ceil, z1 - wall);
  };
  kPorch();
  const kUpper = () => {
    // the upper keep, its battlements, turrets, spire and windows: all one fade group with the hall's ceiling
    fadeAll(ids.roof);
    cast(x0, ceil, z0, x1, keepTop, z1, true);
    deco(x0 - 0.35, keepTop - 1.2, z0 - 0.35, x1 + 0.35, keepTop, z1 + 0.35);
    for (let a = x0 + 1.6; a < x1 - 2.0; a += 1.8) {
      builder.box(a, keepTop, z1 - 0.2, a + 0.9, keepTop + 1.2, z1 + 0.35, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 2,
        skip: ["bottom"],
      });
    }
    for (let a = z0 + 1.6; a < z1 - 2.0; a += 1.8) {
      for (const edgeX of [x0 - 0.35, x1 - 0.2]) {
        builder.box(edgeX, keepTop, a, edgeX + 0.55, keepTop + 1.2, a + 0.9, {
          tiles: { side: "castle", top: "castleTop" },
          scale: 2,
          skip: ["bottom"],
        });
      }
    }
  };
  kUpper();
  const kTurrets = () => {
    for (const [turretX, turretZ] of [
      [x0, z1],
      [x1, z1],
      [x0, z0],
      [x1, z0],
    ]) {
      builder.prism(
        turretX,
        turretZ,
        keepTop - 4,
        keepTop - 1.5,
        0.3,
        1.85,
        8,
        {
          tile: "castle",
          top: false,
          scale: 2,
          a0: Math.PI / 8,
        }
      );
      builder.prism(
        turretX,
        turretZ,
        keepTop - 1.5,
        keepTop + 4.0,
        1.85,
        1.85,
        8,
        {
          tile: "castle",
          top: false,
          scale: 2,
          a0: Math.PI / 8,
        }
      );
      builder.prism(
        turretX,
        turretZ,
        keepTop + 3.9,
        keepTop + 10.5,
        2.05,
        0.0,
        8,
        {
          tile: "roofTeal",
          uRep: 4,
          vRep: 4,
          a0: Math.PI / 8,
        }
      );
      builder.prism(
        turretX,
        turretZ,
        keepTop + 3.9,
        keepTop + 4.15,
        2.1,
        2.05,
        8,
        {
          tile: "bronze",
          top: false,
          a0: Math.PI / 8,
          uRep: 4,
          vRep: 0.2,
        }
      );
      builder.prism(
        turretX,
        turretZ,
        keepTop + 10.3,
        keepTop + 11.8,
        0.09,
        0.02,
        4,
        { tile: "iron" }
      );
      world.cyl(turretX, turretZ, 1.85, keepTop - 1.5, keepTop + 4, {
        cast: false,
      });
      decal(
        decals,
        [turretX + Math.sign(turretX) * 1.73, keepTop + 1.2, turretZ],
        [Math.sign(turretX), 0, 0],
        0.7,
        1.4,
        "castleWin",
        GLOW
      );
    }
    builder.box(-4, keepTop, -99, 4, keepTop + 7, -91, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 3,
      skip: ["bottom"],
    });
    deco(-4.3, keepTop + 6.6, -99.3, 4.3, keepTop + 7.2, -90.7);
    builder.prism(0, -95, keepTop + 7.2, keepTop + 20, 5.95, 0.0, 4, {
      tile: "roofTeal",
      a0: Math.PI / 4,
      uRep: 5,
      vRep: 6,
    });
    builder.prism(0, -95, keepTop + 19.6, keepTop + 23.5, 0.18, 0.03, 4, {
      tile: "iron",
    });
    for (const [center, normal] of [
      [
        [0, keepTop + 3.6, -91],
        [0, 0, 1],
      ],
      [
        [0, keepTop + 3.6, -99],
        [0, 0, -1],
      ],
      [
        [4, keepTop + 3.6, -95],
        [1, 0, 0],
      ],
      [
        [-4, keepTop + 3.6, -95],
        [-1, 0, 0],
      ],
    ]) {
      decal(decals, center, normal, 1.2, 2.6, "castleWin", GLOW);
    }
    world.casters.push({
      x0: -4,
      y0: keepTop,
      z0: -99,
      x1: 4,
      y1: keepTop + 12,
      z1: -91,
    });
    decal(decals, [0, KEEP_Y + 13.2, z1], [0, 0, 1], 5.2, 5.2, "glass", GLOW);
  };
  kTurrets();
  const kWindows = () => {
    for (const side of [-1, 1]) {
      for (const y of [KEEP_Y + 11.5, KEEP_Y + 18.5]) {
        decal(
          decals,
          [side * 7.2, y, z1],
          [0, 0, 1],
          1.3,
          2.8,
          "castleWin",
          GLOW
        );
      }
      decal(
        decals,
        [side * 2.2, KEEP_Y + 19.2, z1],
        [0, 0, 1],
        1.1,
        2.4,
        "castleWin",
        GLOW
      );
      for (const z of [-89, -95, -101]) {
        decal(
          decals,
          [side * x1, KEEP_Y + 13, z],
          [side, 0, 0],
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
    builder.patch(
      [x0 + wall, KEEP_Y + 0.02, z1 - wall],
      [x1 - wall, KEEP_Y + 0.02, z1 - wall],
      [x1 - wall, KEEP_Y + 0.02, z0 + wall],
      [x0 + wall, KEEP_Y + 0.02, z0 + wall],
      {
        tile: "castleTop",
        uv: "world",
        uDir: [1, 0, 0],
        vDir: [0, 0, -1],
        scale: 2,
        want: [0, 1, 0],
      }
    );
    world.box(
      x0 + wall,
      KEEP_Y - 0.7,
      z0 + wall,
      x1 - wall,
      KEEP_Y + 0.02,
      z1 - wall,
      { cast: false }
    ); // you walk on it (the ground is sunk below)
    for (const side of [-1, 1]) {
      for (const z of [-89.5, -94.5, -99.5]) {
        const x = side * 5.2;
        builder.prism(x, z, KEEP_Y, KEEP_Y + 0.4, 0.85, 0.75, 8, {
          tile: "stone",
          a0: Math.PI / 8,
        });
        builder.prism(x, z, KEEP_Y + 0.4, ceil - 0.6, 0.55, 0.5, 8, {
          tile: "castle",
          top: false,
          scale: 2,
          nv: 3,
        });
        builder.prism(x, z, ceil - 0.6, ceil, 0.5, 0.85, 8, {
          tile: "stone",
          a0: Math.PI / 8,
        });
        world.cyl(x, z, 0.6, KEEP_Y, ceil, { cast: false });
        builder.box(
          x - side * 0.55 - 0.06,
          KEEP_Y + 3.4,
          z - 0.06,
          x - side * 0.55 + 0.06,
          KEEP_Y + 3.6,
          z + 0.06,
          { tile: "iron" }
        );
      }
    }
    decals.patch(
      [-1.3, KEEP_Y + 0.04, z1 - wall],
      [1.3, KEEP_Y + 0.04, z1 - wall],
      [1.3, KEEP_Y + 0.04, -98.6],
      [-1.3, KEEP_Y + 0.04, -98.6],
      { tile: "rug", nu: 1, nv: 4, uRep: 1, vRep: 5, want: [0, 1, 0] }
    );
    for (const [a0, b0, a1, b1, y1] of [
      [-4.6, -103.4, 4.6, -99.4, KEEP_Y + 0.6],
      [-4.6, -99.4, 4.6, -98.6, KEEP_Y + 0.3],
    ]) {
      builder.box(a0, KEEP_Y - 0.2, b0, a1, y1, b1, {
        tiles: { side: "stone", top: "castleTop" },
        skip: ["bottom"],
      });
      world.box(a0, KEEP_Y - 0.2, b0, a1, y1, b1);
    }
  };
  kFloor();
  const kThrone = () => {
    // the throne: a high-backed seat in dark oak and gold, a red cushion
    const seatY = KEEP_Y + 0.6,
      throneZ = -102;
    builder.box(
      -0.85,
      seatY,
      throneZ - 0.55,
      0.85,
      seatY + 0.55,
      throneZ + 0.55,
      {
        tiles: { side: "wood", top: "rug" },
      }
    );
    builder.box(
      -0.85,
      seatY,
      throneZ - 0.75,
      0.85,
      seatY + 3.2,
      throneZ - 0.55,
      {
        tiles: { side: "wood", s: "rug" },
      }
    );
    for (const side of [-1, 1]) {
      builder.box(
        side * 0.85 - 0.15,
        seatY,
        throneZ - 0.75,
        side * 0.85 + 0.15,
        seatY + 1.05,
        throneZ + 0.6,
        { tile: "wood" }
      );
      builder.prism(
        side * 0.85,
        throneZ - 0.65,
        seatY + 3.2,
        seatY + 3.75,
        0.12,
        0.02,
        4,
        {
          tile: "bronze",
        }
      );
    }
    builder.prism(0, throneZ - 0.65, seatY + 3.2, seatY + 4.0, 0.2, 0.02, 4, {
      tile: "bronze",
    });
    world.box(-1.0, seatY, throneZ - 0.75, 1.0, seatY + 1.1, throneZ + 0.6);
  };
  kThrone();
  const kFurn = () => {
    // braziers by the dais, a chandelier of candles, wall torches, banners, a long table
    const room = {
      hi: houseId,
      name: "THE GREAT HALL",
      x0: x0 + wall,
      z0: z0 + wall,
      x1: x1 - wall,
      z1: z1 - wall,
      y0: KEEP_Y,
      y1: ceil,
      yaw: 0.0,
      ids,
      windows: [],
      lights: [] as RoomLight[],
      amb: new THREE.Color("#5a5068"),
      outer: { x0, z0, x1, z1, top: keepTop },
      w: 0,
      doors: [
        {
          center: [0, KEEP_Y, z1 - wall / 2],
          w: door * 2,
          h: 6,
          u: [1, 0, 0],
          out: [0, 0, 1],
          y0: KEEP_Y,
          noPhys: true,
        },
      ],
    };
    for (const side of [-1, 1]) {
      brazier(builder, world, fires, side * 3.4, KEEP_Y + 0.6, -100.5, 1.0);
      world.lights.pop();
      room.lights.push({
        p: [side * 3.4, KEEP_Y + 2.4, -100.5],
        col: new THREE.Color("#ffa060"),
        k: 1.3,
        r: 9,
      });
    }
    {
      const centerX = 0,
        centerZ = -93,
        centerY = KEEP_Y + 6.4;
      builder.prism(centerX, centerZ, centerY, centerY + 0.15, 1.7, 1.7, 8, {
        tile: "iron",
        bottom: true,
      });
      for (let k = 0; k < 4; k += 1) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4,
          px = centerX + Math.cos(a) * 1.2,
          pz = centerZ + Math.sin(a) * 1.2;
        builder.box(
          px - 0.025,
          centerY + 0.15,
          pz - 0.025,
          px + 0.025,
          ceil,
          pz + 0.025,
          {
            tile: "iron",
          }
        );
      }
      for (let k = 0; k < 8; k += 1) {
        const a = ((k + 0.5) / 8) * Math.PI * 2;
        fires.push({
          p: [
            centerX + Math.cos(a) * 1.6,
            centerY + 0.15,
            centerZ + Math.sin(a) * 1.6,
          ],
          w: 0.18,
          h: 0.3,
          dir: [0, 0, 1],
        });
      }
      room.lights.push({
        p: [centerX, centerY - 0.5, centerZ],
        col: new THREE.Color("#ffd8a0"),
        k: 1.2,
        r: 11,
      });
    }
    return { R: room };
  };
  const { R: room } = kFurn();
  const kTorches = () => {
    for (const side of [-1, 1]) {
      for (const z of [-89.5, -99.5]) {
        room.lights.push({
          p: [side * 4.4, KEEP_Y + 3.8, z],
          col: new THREE.Color("#ff9a48"),
          k: 0.9,
          r: 6,
        });
      }
    }
    for (const side of [-1, 1]) {
      for (const z of [-89.5, -94.5, -99.5]) {
        fires.push({
          p: [side * 4.65, KEEP_Y + 3.6, z],
          w: 0.28,
          h: 0.4,
          dir: [side, 0, 0],
        });
      }
    }
  };
  kTorches();
  const kBanners = () => {
    twoSided.fadeId = ids.e;
    for (const z of [-92, -97]) {
      decal(
        twoSided,
        [x1 - wall - 0.03, KEEP_Y + 5.0, z],
        [-1, 0, 0],
        1.8,
        5.2,
        "banner",
        {
          k: 1.0,
        }
      );
    }
    twoSided.fadeId = ids.w;
    for (const z of [-92, -97]) {
      decal(
        twoSided,
        [x0 + wall + 0.03, KEEP_Y + 5.0, z],
        [1, 0, 0],
        1.8,
        5.2,
        "banner",
        {
          k: 1.0,
        }
      );
    }
    twoSided.fadeId = ids.n;
    decal(
      twoSided,
      [0, KEEP_Y + 5.2, z0 + wall + 0.03],
      [0, 0, 1],
      3.2,
      6.0,
      "banner",
      {
        k: 1.05,
      }
    );
    fadeAll(0);
    builder.box(-9.4, KEEP_Y + 0.78, -100, -7.8, KEEP_Y + 0.88, -87.5, {
      tiles: { top: "planks", side: "wood" },
    });
    for (const z of [-99.5, -88]) {
      for (const legX of [-9.3, -7.9]) {
        builder.box(
          legX - 0.05,
          KEEP_Y,
          z - 0.05,
          legX + 0.05,
          KEEP_Y + 0.78,
          z + 0.05,
          {
            tile: "wood",
          }
        );
      }
    }
    world.box(-9.4, KEEP_Y, -100, -7.8, KEEP_Y + 0.88, -87.5);
    builder.box(-7.4, KEEP_Y + 0.42, -99.5, -7.0, KEEP_Y + 0.5, -88, {
      tile: "planks",
    });
  };
  kBanners();
  world.box(-7.4, KEEP_Y, -99.5, -7.0, KEEP_Y + 0.5, -88);
  world.rooms.push(room);
  return room;
}
