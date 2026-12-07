// The Stargazer's Tower: an old round tower standing in the shallows below the mill terrace, reached by an arched
// stone bridge from the terrace's edge to a landing at its door, where Osric the Stargazer practises his magic in
// the open. Unlike the timber houses it's an eight-sided stone drum on a tall foundation rising out of the water,
// ringed by a ledge, buttressed, with
// tall glowing lancets; a narrower upper drum leans a little on top of it, ringed by a wooden balcony with a brass
// telescope trained on the moon, under a tall plum roof whose tip bends over crooked, a crescent-moon vane on top.
// Glowing crystals crowd its ledge. You can walk in: flagstones, a beamed ceiling, bookcases, a potion
// shelf, a desk under the window with an open book and candles, a cauldron over a fire, a crystal ball, a ladder up
// to a hatch. Its walls fade like the cottages' when the camera looks in (fade groups 16-20, room hi 3). The moving
// magic (the rune circle, orbiting orbs, floating books, the orrery, the cauldron's glow) is main.js's.
import * as THREE from "three";
import type { Builder } from "@df/render/mesh/builder.ts";
import { lerp3 } from "@df/core/math/vec3.ts";
import type { World } from "@df/sim/world.ts";
import type * as Furniture from "../shared/furniture.ts";
import type * as Shapes from "../shared/shapes.ts";
import type * as Structures from "../shared/structures.ts";
import type { FireSpot, WallFace } from "../shared/types.ts";

export const TOWER = { x: 31.0, z: 24.0 };
const add = (a: number[], b: number[]) => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
const mul = (a: number[], scale: number) => [
  a[0] * scale,
  a[1] * scale,
  a[2] * scale,
];
const norm = (a: number[]) => {
  const len = Math.hypot(...a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

// B: outside; BI: inside; BD: cut-out cards; BDec: decals. helpers from level.js: rbox, decal, lamp, GLOW
export interface TowerDeps {
  B: Builder;
  BI: Builder;
  BD: Builder;
  BDec: Builder;
  W: World;
  fires: FireSpot[];
  rbox: typeof Shapes.rbox;
  decal: typeof Furniture.decal;
  lamp: typeof Furniture.lamp;
  GLOW: typeof Structures.GLOW;
}

interface TowerWindow {
  p: number[];
  n: number[];
}
interface TowerDoor {
  center: number[];
  w: number;
  h: number;
  u: number[];
  out: number[];
  y0: number;
  fade: number;
}
interface TowerLight {
  p: number[];
  col: THREE.Color;
  k: number;
  r: number;
}

export function wizardTower({
  B: outside,
  BI: inside,
  BD: _BD,
  BDec,
  W: world,
  fires,
  rbox,
  decal,
  lamp,
  GLOW,
}: TowerDeps) {
  const towerX = TOWER.x,
    towerZ = TOWER.z,
    ground = world.H(towerX, towerZ),
    sides = 8,
    startAngle = -Math.PI / 8;
  const outerR = 4.6,
    innerR = 3.9,
    floorY = 3.6,
    ceilH = 5.6,
    ceilY = floorY + ceilH,
    drumY = floorY + 9.0,
    deckY = floorY + 13.6;
  const ids = { s: 16, n: 17, e: 18, w: 19, roof: 20 },
    FACE: WallFace[] = ["e", "e", "s", "s", "w", "w", "n", "n"];
  const ang = (corner: number) => startAngle + (corner * Math.PI) / 4,
    cornerAt = (
      corner: number,
      radius: number,
      y: number,
      centerX = towerX,
      centerZ = towerZ
    ) => [
      centerX + Math.cos(ang(corner)) * radius,
      y,
      centerZ + Math.sin(ang(corner)) * radius,
    ];
  const outN = (i: number) => [
    Math.cos((i * Math.PI) / 4),
    0,
    Math.sin((i * Math.PI) / 4),
  ];
  const DOOR = 6,
    doorW = 1.3,
    doorH = 2.4,
    springY = floorY + 1.6; // the door faces north, to the bridge
  // the room: you're inside anywhere within its round wall; each face fades once the camera is past its inner plane; the
  // camera settles on the door's side (north), so walking in it's already behind you, looking across at the crystal ball
  const room = {
    hi: 3,
    name: "THE STARGAZER'S TOWER",
    x0: towerX - 2.6,
    z0: towerZ - 2.6,
    x1: towerX + 2.6,
    z1: towerZ + 2.6,
    y0: floorY,
    y1: ceilY,
    yaw: Math.PI,
    ids,
    round: { x: towerX, z: towerZ, r: innerR * Math.cos(Math.PI / 8) - 0.05 },
    planes: FACE.map((face, i) => ({
      f: face,
      n: [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)],
      d: innerR * Math.cos(Math.PI / 8) - 0.15,
    })),
    windows: [] as TowerWindow[],
    doors: [] as TowerDoor[],
    lights: [] as TowerLight[],
    amb: new THREE.Color("#4e3e70"),
    outer: {
      x0: towerX - outerR,
      z0: towerZ - outerR,
      x1: towerX + outerR,
      z1: towerZ + outerR,
      top: deckY + 9,
    },
    w: 0,
  };
  const wallUV = (along: number[]) => ({
    uv: "world",
    uDir: along,
    vDir: [0, 1, 0],
    scale: 2,
  });

  // a piece of a face: between s0..s1 along it (0..1), heights yLo..yHi, at radius r, facing out (or in)
  const piece = (
    builder: Builder,
    face: number,
    radius: number,
    spanFrom: number,
    spanTo: number,
    yLo: number,
    yHi: number,
    tile: string,
    inward = false
  ) => {
    const bottomA = lerp3(
        cornerAt(face, radius, yLo),
        cornerAt(face + 1, radius, yLo),
        spanFrom
      ),
      bottomB = lerp3(
        cornerAt(face, radius, yLo),
        cornerAt(face + 1, radius, yLo),
        spanTo
      ),
      tangent = norm([bottomB[0] - bottomA[0], 0, bottomB[2] - bottomA[2]]);
    const topA = [bottomA[0], yHi, bottomA[2]],
      topB = [bottomB[0], yHi, bottomB[2]],
      outward = outN(face);
    if (inward) {
      builder.patch(bottomB, bottomA, topA, topB, {
        tile,
        ...wallUV(mul(tangent, -1)),
        nu: 1,
        nv: Math.max(1, Math.ceil((yHi - yLo) / 1.6)),
        want: mul(outward, -1),
      });
    } else {
      builder.patch(bottomA, bottomB, topB, topA, {
        tile,
        ...wallUV(tangent),
        nu: 1,
        nv: Math.max(1, Math.ceil((yHi - yLo) / 1.6)),
        want: outward,
      });
    }
  };
  // the door's span along its face, at a radius
  const doorS = (r: number) => {
    const faceLen = 2 * r * Math.sin(Math.PI / 8);
    return [0.5 - doorW / 2 / faceLen, 0.5 + doorW / 2 / faceLen];
  };

  const ledgeR = outerR + 1.0,
    copingR = ledgeR + 0.08,
    sinEighth = Math.sin(Math.PI / 8),
    cosEighth = Math.cos(Math.PI / 8); // RC: the coping's rim
  const BZ0 = 1.2,
    halfW = 1.5,
    PIERS = [5.5, 9.2, 12.9],
    LZ0 = 14.4,
    bot = floorY - 0.55;
  const stone2 = { tiles: { side: "castle", top: "castleTop" }, scale: 2 };
  const spans = [
    [PIERS[0] + 0.75, PIERS[1] - 0.75],
    [PIERS[1] + 0.75, PIERS[2] - 0.75],
    [PIERS[2] + 0.75, LZ0],
  ];
  const landingHalfW = 3.4,
    NZc = towerZ - copingR * cosEighth,
    landingBaseY = world.H(towerX, LZ0 + 2) - 0.8,
    wedge = landingHalfW - sinEighth * copingR; // wedge: how far the slant runs back
  const wall = (
    side: number,
    uFrom: number,
    uTo: number,
    z0: number,
    z1: number,
    ca0: number,
    ca1: number,
    cz0: number,
    cz1: number
  ) => {
    const toX = (a: number) => towerX + side * a,
      x0 = Math.min(toX(uFrom), toX(uTo)),
      x1 = Math.max(toX(uFrom), toX(uTo)),
      cx0 = Math.min(toX(ca0), toX(ca1)),
      cx1 = Math.max(toX(ca0), toX(ca1));
    outside.box(x0, floorY, z0, x1, floorY + 0.62, z1, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 2,
      skip: ["top"],
    });
    outside.box(cx0, floorY + 0.62, cz0, cx1, floorY + 0.72, cz1, {
      tile: "stone",
      scale: 2,
    });
    world.box(x0, floorY, z0, x1, floorY + 0.72, z1);
  };
  const osric = new THREE.Vector3(towerX - 1.9, floorY, LZ0 + 2.0);
  const leanX = 0.38,
    leanZ = 0.16,
    upperBaseR = 3.95,
    upperTopR = 3.72,
    ucx = towerX + leanX,
    ucz = towerZ + leanZ;
  const RY0 = deckY + 0.1,
    RY1 = deckY + 5.7,
    RY2 = deckY + 7.7;
  const neckR = 1.6,
    tipR = 0.86,
    tipCenter = [ucx + 0.4, ucz + 0.13],
    apex = [ucx + 1.15, RY2 + 2.1, ucz + 0.38];
  const crystals: [number, number, number, number][] = [];
  // furniture against the walls: face i's inward-facing spot at depth d from the wall
  const wallSpot = (face: number, depth: number, along = 0.5) => {
    const spot = lerp3(
      cornerAt(face, innerR - depth, 0),
      cornerAt(face + 1, innerR - depth, 0),
      along
    );
    return [spot[0], spot[2]];
  };
  const facing = (i: number) =>
    Math.atan2(-Math.cos((i * Math.PI) / 4), -Math.sin((i * Math.PI) / 4)); // local +z points into the room
  const shelf = wallSpot(7, 0.18),
    syaw = facing(7),
    bottles: [number, number, number][] = [];
  const deskAt = wallSpot(0, 0.62),
    dyaw = facing(0),
    deskFwd = [Math.sin(dyaw), 0, Math.cos(dyaw)],
    deskSide = [Math.cos(dyaw), 0, -Math.sin(dyaw)];
  const cauldronAt = wallSpot(4, 1.3),
    cauldronY = floorY + 0.35;
  const ballAt = wallSpot(2, 1.1, 0.25);
  const slab = (
    face: number,
    spanFrom: number,
    spanTo: number,
    yLo: number,
    yHi: number
  ) => {
    const midR = (outerR + innerR) / 2,
      endA = lerp3(
        cornerAt(face, midR, 0),
        cornerAt(face + 1, midR, 0),
        spanFrom
      ),
      endB = lerp3(
        cornerAt(face, midR, 0),
        cornerAt(face + 1, midR, 0),
        spanTo
      ),
      len = Math.hypot(endB[0] - endA[0], endB[2] - endA[2]);
    world.orientedBoxes.push({
      c: [(endA[0] + endB[0]) / 2, (yLo + yHi) / 2, (endA[2] + endB[2]) / 2],
      h: [len / 2 + 0.12, (yHi - yLo) / 2, (outerR - innerR) / 2],
      yaw: -((face * Math.PI) / 4) + Math.PI / 2,
    });
  };
  const foundation = () => {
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
      const theta = (k / 9) * Math.PI * 2 + 0.4,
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
      const theta = (i * Math.PI) / 4,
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
  };
  const bridge = () => {
    // ---- the bridge: from the terrace's edge, over the beach and the shallows, on arches, to a landing at the door ----
    outside.box(towerX - halfW, bot, BZ0, towerX + halfW, floorY, LZ0, {
      ...stone2,
    });
    world.box(towerX - halfW, bot, BZ0, towerX + halfW, floorY, LZ0); // the deck
    outside.box(
      towerX - halfW,
      world.H(towerX, 3) - 1.2,
      BZ0,
      towerX + halfW,
      bot,
      PIERS[0] - 0.75,
      {
        ...stone2,
        skip: ["top"],
      }
    );
    world.box(
      towerX - halfW,
      world.H(towerX, 3) - 1.2,
      BZ0,
      towerX + halfW,
      bot,
      PIERS[0] - 0.75
    ); // the abutment in the terrace
    for (const pierZ of PIERS) {
      const pierBase = world.H(towerX, pierZ) - 0.6;
      outside.box(
        towerX - halfW - 0.18,
        pierBase,
        pierZ - 0.75,
        towerX + halfW + 0.18,
        bot,
        pierZ + 0.75,
        {
          ...stone2,
          skip: ["top"],
        }
      );
      world.box(
        towerX - halfW - 0.18,
        pierBase,
        pierZ - 0.75,
        towerX + halfW + 0.18,
        bot,
        pierZ + 0.75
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
  };
  const arches = () => {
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
  };
  const landing = () => {
    // the landing at the door, its foundation down into the water. It stops at the rim of the tower's foundation; the
    // foundation's north face is narrower than the landing, so its back corners are filled in to the slanting faces
    outside.box(
      towerX - landingHalfW,
      landingBaseY,
      LZ0,
      towerX + landingHalfW,
      floorY,
      NZc,
      { ...stone2 }
    );
    world.box(
      towerX - landingHalfW,
      landingBaseY,
      LZ0,
      towerX + landingHalfW,
      floorY,
      NZc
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
  };
  const parapets = () => {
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
  };
  const lowerDrum = () => {
    // ---- the lower drum: outside faces (the door's face holds an arched opening), split at the ceiling for fading ----
    for (let i = 0; i < sides; i += 1) {
      outside.fadeId = ids[FACE[i]];
      if (i === DOOR) {
        const [doorFrom, doorTo] = doorS(outerR);
        piece(
          outside,
          i,
          outerR,
          0,
          doorFrom,
          floorY - 0.02,
          ceilY + 0.2,
          "castle"
        );
        piece(
          outside,
          i,
          outerR,
          doorTo,
          1,
          floorY - 0.02,
          ceilY + 0.2,
          "castle"
        );
        piece(
          outside,
          i,
          outerR,
          doorFrom,
          doorTo,
          floorY + doorH,
          ceilY + 0.2,
          "castle"
        );
      } else {
        piece(outside, i, outerR, 0, 1, floorY - 0.02, ceilY + 0.2, "castle");
      }
      outside.fadeId = ids.roof;
      piece(outside, i, outerR, 0, 1, ceilY + 0.2, drumY, "castle");
    }
  };
  const door = () => {
    // the door: jambs, an arch filled in at its corners, a soffit (the leaf itself is a physics door: main.js)
    {
      const [outFrom, outTo] = doorS(outerR),
        [inFrom, inTo] = doorS(innerR),
        outL = lerp3(
          cornerAt(DOOR, outerR, floorY),
          cornerAt(DOOR + 1, outerR, floorY),
          outFrom
        ),
        outR = lerp3(
          cornerAt(DOOR, outerR, floorY),
          cornerAt(DOOR + 1, outerR, floorY),
          outTo
        );
      const inL = lerp3(
          cornerAt(DOOR, innerR, floorY),
          cornerAt(DOOR + 1, innerR, floorY),
          inFrom
        ),
        inR = lerp3(
          cornerAt(DOOR, innerR, floorY),
          cornerAt(DOOR + 1, innerR, floorY),
          inTo
        ),
        raise = (q: number[], h: number) => [q[0], q[1] + h, q[2]];
      const doorDir = norm([outR[0] - outL[0], 0, outR[2] - outL[2]]);
      outside.fadeId = ids[FACE[DOOR]];
      outside.patch(outL, inL, raise(inL, doorH), raise(outL, doorH), {
        tile: "stone",
        want: doorDir,
        nu: 1,
        nv: 2,
        uRep: 0.3,
        vRep: 1.2,
      });
      outside.patch(outR, inR, raise(inR, doorH), raise(outR, doorH), {
        tile: "stone",
        want: mul(doorDir, -1),
        nu: 1,
        nv: 2,
        uRep: 0.3,
        vRep: 1.2,
      });
      const arc = (base: number[], th: number) => {
        const pt = add(
          base,
          mul(doorDir, doorW / 2 - (doorW / 2) * Math.cos(th))
        );
        pt[1] = springY + (floorY + doorH - springY) * Math.sin(th);
        return pt;
      };
      for (const [base, nrm, builder] of [
        [outL, outN(DOOR), outside],
        [inL, mul(outN(DOOR), -1), inside],
      ] as [number[], number[], Builder][]) {
        builder.fadeId = ids[FACE[DOOR]];
        const topL = raise(base, doorH),
          topR = raise(add(base, mul(doorDir, doorW)), doorH),
          uvq = (q: number[]) => [
            (q[0] * doorDir[0] + q[2] * doorDir[2]) / 2,
            q[1] / 2,
          ];
        for (let k = 0; k < 8; k += 1) {
          const arcA = arc(base, (k / 8) * Math.PI),
            arcB = arc(base, ((k + 1) / 8) * Math.PI),
            corner = k < 4 ? topL : topR;
          builder.tri(
            corner,
            arcA,
            arcB,
            uvq(corner),
            uvq(arcA),
            uvq(arcB),
            "castle",
            {
              want: nrm,
            }
          );
        }
      }
      for (let k = 0; k < 8; k += 1) {
        const arcA = arc(outL, (k / 8) * Math.PI),
          arcB = arc(outL, ((k + 1) / 8) * Math.PI),
          innerA = arc(inL, (k / 8) * Math.PI),
          innerB = arc(inL, ((k + 1) / 8) * Math.PI),
          cen = [(outL[0] + outR[0]) / 2, springY, (outL[2] + outR[2]) / 2],
          mid = lerp3(arcA, arcB, 0.5);
        outside.patch(arcA, arcB, innerB, innerA, {
          tile: "stone",
          nu: 1,
          nv: 1,
          uRep: 0.3,
          vRep: 0.15,
          want: norm([cen[0] - mid[0], cen[1] - mid[1], cen[2] - mid[2]]),
        });
      }
      const sillT = 0.05 / (outerR - innerR);
      outside.fadeId = 0; // the sill: from the ledge's edge to the floor inside
      outside.patch(
        lerp3(outL, inL, sillT),
        lerp3(outR, inR, sillT),
        inR,
        inL,
        {
          tile: "castleTop",
          nu: 1,
          nv: 1,
          uRep: 0.65,
          vRep: 0.3,
          want: [0, 1, 0],
        }
      );
      room.doors.push({
        center: lerp3(lerp3(outL, outR, 0.5), lerp3(inL, inR, 0.5), 0.5),
        w: doorW,
        h: doorH,
        u: doorDir,
        out: outN(DOOR),
        y0: floorY,
        fade: ids[FACE[DOOR]],
      });
    }
  };
  const lancets = () => {
    // tall lancets, lit, on the east, south and north faces
    for (const i of [0, 2, 4]) {
      const outMid = lerp3(
        cornerAt(i, outerR, 0),
        cornerAt(i + 1, outerR, 0),
        0.5
      );
      BDec.fadeId = ids[FACE[i]];
      decal(
        BDec,
        [outMid[0], floorY + 2.6, outMid[2]],
        outN(i),
        0.9,
        2.2,
        "castleWin",
        GLOW
      );
      decal(
        BDec,
        [outMid[0], floorY + 6.6, outMid[2]],
        outN(i),
        0.7,
        1.4,
        "castleWin",
        GLOW
      );
      const inMid = lerp3(
        cornerAt(i, innerR, 0),
        cornerAt(i + 1, innerR, 0),
        0.5
      );
      room.windows.push({
        p: [inMid[0], floorY + 2.6, inMid[2]],
        n: mul(outN(i), -1),
      });
    }
  };
  const stringCourse = () => {
    // a string course where the upper drum begins, its top ring
    outside.fadeId = ids.roof;
    outside.prism(
      towerX,
      towerZ,
      drumY - 0.45,
      drumY,
      outerR + 0.22,
      outerR + 0.3,
      sides,
      {
        tile: "stone",
        a0: startAngle,
        top: false,
        uRep: 8,
        vRep: 0.3,
      }
    );
    for (let i = 0; i < sides; i += 1) {
      outside.patch(
        cornerAt(i, outerR + 0.3, drumY),
        cornerAt(i + 1, outerR + 0.3, drumY),
        cornerAt(i + 1, upperBaseR * 0.95, drumY, ucx, ucz),
        cornerAt(i, upperBaseR * 0.95, drumY, ucx, ucz),
        {
          tile: "castleTop",
          nu: 1,
          nv: 1,
          uRep: 1.5,
          vRep: 0.3,
          want: [0, 1, 0],
        }
      );
    }
  };
  const upperDrum = () => {
    // ---- the upper drum, leaning a little; round windows (their glow is main.js's) ----
    outside.prism(ucx, ucz, drumY - 0.2, deckY, upperBaseR, upperTopR, sides, {
      tile: "castle",
      a0: startAngle,
      top: false,
      nv: 3,
      uRep: 8,
      vRep: 2.2,
    });
    BDec.fadeId = ids.roof;
    {
      const spot = [ucx - upperTopR * 0.98, deckY - 2.2, ucz];
      decal(BDec, spot, [-1, 0, 0], 0.9, 1.8, "doorArch");
    }
  };
  const balcony = () => {
    // the balcony: a plank deck on brackets, posts and a rail; a brass telescope on a tripod
    outside.prism(
      ucx,
      ucz,
      deckY - 0.28,
      deckY,
      upperTopR + 1.2,
      upperTopR + 1.2,
      12,
      {
        tile: "planks",
        capTile: "planks",
        bottom: true,
        uRep: 8,
        vRep: 0.2,
      }
    );
    for (let k = 0; k < 8; k += 1) {
      const theta = (k * Math.PI) / 4;
      rbox(
        outside,
        [
          ucx + Math.cos(theta) * (upperTopR + 0.5),
          deckY - 0.75,
          ucz + Math.sin(theta) * (upperTopR + 0.5),
        ],
        [0.08, 0.55, 0.08],
        [0, -theta, 0.75],
        { tile: "wood" }
      );
    }
    for (let k = 0; k < 16; k += 1) {
      const theta = (k * Math.PI) / 8,
        px = ucx + Math.cos(theta) * (upperTopR + 1.1),
        pz = ucz + Math.sin(theta) * (upperTopR + 1.1);
      outside.box(
        px - 0.05,
        deckY,
        pz - 0.05,
        px + 0.05,
        deckY + 0.9,
        pz + 0.05,
        {
          tile: "wood",
        }
      );
    }
    outside.prism(
      ucx,
      ucz,
      deckY + 0.86,
      deckY + 0.96,
      upperTopR + 1.15,
      upperTopR + 1.15,
      16,
      {
        tile: "wood",
        capTile: "wood",
        bottom: true,
        uRep: 10,
        vRep: 0.1,
      }
    );
    outside.prism(
      ucx,
      ucz,
      deckY + 0.86,
      deckY + 0.96,
      upperTopR + 1.05,
      upperTopR + 1.05,
      16,
      {
        tile: "wood",
        top: false,
        uRep: 10,
        vRep: 0.1,
      }
    );
  };
  const telescope = () => {
    {
      const footX = ucx + 3.9,
        footZ = ucz - 1.2;
      for (let k = 0; k < 3; k += 1) {
        const theta = k * 2.094;
        rbox(
          outside,
          [
            footX + Math.cos(theta) * 0.22,
            deckY + 0.55,
            footZ + Math.sin(theta) * 0.22,
          ],
          [0.03, 0.6, 0.03],
          [0.32 * Math.sin(theta), 0, -0.32 * Math.cos(theta)],
          { tile: "wood" }
        );
      }
      rbox(
        outside,
        [footX + 0.1, deckY + 1.6, footZ - 0.25],
        [0.1, 0.75, 0.1],
        [-0.75, 0.6, 0],
        { tile: "bronze" }
      );
      rbox(
        outside,
        [footX + 0.02, deckY + 1.05, footZ + 0.12],
        [0.06, 0.12, 0.06],
        [-0.75, 0.6, 0],
        { tile: "iron" }
      );
    }
  };
  const roof = () => {
    // ---- the roof: tall, plum, its tip bent over; a vane with a crescent moon ----
    outside.prism(ucx, ucz, RY0, RY1, upperTopR + 0.8, 1.6, sides, {
      tile: "roofPlum",
      a0: startAngle,
      top: false,
      uRep: 4,
      vRep: 2.8,
    });
    for (let i = 0; i < sides; i += 1) {
      const a = [
          ucx + Math.cos(ang(i)) * neckR,
          RY1,
          ucz + Math.sin(ang(i)) * neckR,
        ],
        b = [
          ucx + Math.cos(ang(i + 1)) * neckR,
          RY1,
          ucz + Math.sin(ang(i + 1)) * neckR,
        ];
      const c = [
          tipCenter[0] + Math.cos(ang(i + 1)) * tipR,
          RY2,
          tipCenter[1] + Math.sin(ang(i + 1)) * tipR,
        ],
        d = [
          tipCenter[0] + Math.cos(ang(i)) * tipR,
          RY2,
          tipCenter[1] + Math.sin(ang(i)) * tipR,
        ];
      outside.patch(a, b, c, d, {
        tile: "roofPlum",
        nu: 1,
        nv: 1,
        uRep: 0.6,
        vRep: 0.8,
        want: outN(i),
      });
      outside.tri(d, c, apex, [0, 0], [0.6, 0], [0.3, 0.9], "roofPlum", {
        want: norm([outN(i)[0], 0.6, outN(i)[2]]),
      });
    }
    outside.box(
      apex[0] - 0.03,
      apex[1] - 0.1,
      apex[2] - 0.03,
      apex[0] + 0.03,
      apex[1] + 1.3,
      apex[2] + 0.03,
      { tile: "bronze" }
    );
  };
  const crystalsOnLedge = () => {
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
  };
  const floorAndWalls = () => {
    // ---- inside ----
    inside.fadeId = 0;
    for (let i = 0; i < sides; i += 1) {
      inside.tri(
        [towerX, floorY, towerZ],
        cornerAt(i + 1, innerR, floorY),
        cornerAt(i, innerR, floorY),
        [towerX / 2, -towerZ / 2],
        [cornerAt(i + 1, innerR, 0)[0] / 2, -cornerAt(i + 1, innerR, 0)[2] / 2],
        [cornerAt(i, innerR, 0)[0] / 2, -cornerAt(i, innerR, 0)[2] / 2],
        "stone",
        { want: [0, 1, 0] }
      );
    }
    for (let i = 0; i < sides; i += 1) {
      inside.fadeId = ids[FACE[i]];
      if (i === DOOR) {
        const [doorFrom, doorTo] = doorS(innerR);
        piece(inside, i, innerR, 0, doorFrom, floorY, ceilY, "castle", true);
        piece(inside, i, innerR, doorTo, 1, floorY, ceilY, "castle", true);
        piece(
          inside,
          i,
          innerR,
          doorFrom,
          doorTo,
          floorY + doorH,
          ceilY,
          "castle",
          true
        );
      } else {
        piece(inside, i, innerR, 0, 1, floorY, ceilY, "castle", true);
      }
    }
  };
  const ceiling = () => {
    // the ceiling, beams radiating from a boss
    inside.fadeId = ids.roof;
    for (let i = 0; i < sides; i += 1) {
      inside.tri(
        [towerX, ceilY, towerZ],
        cornerAt(i, innerR, ceilY),
        cornerAt(i + 1, innerR, ceilY),
        [0.5, 0.5],
        [0, 1],
        [1, 1],
        "planks",
        { want: [0, -1, 0], hint: { k: 0.85 } }
      );
    }
    for (let k = 0; k < 8; k += 1) {
      const theta = ang(k);
      rbox(
        inside,
        [
          towerX + Math.cos(theta) * innerR * 0.5,
          ceilY - 0.12,
          towerZ + Math.sin(theta) * innerR * 0.5,
        ],
        [0.09, 0.11, innerR * 0.5],
        [0, Math.PI / 2 - theta, 0],
        { tile: "wood" }
      );
    }
    inside.prism(towerX, towerZ, ceilY - 0.4, ceilY, 0.35, 0.3, 8, {
      tile: "wood",
      bottom: true,
    });
    inside.fadeId = 0;
  };
  const bookcases = () => {
    // bookcases on two faces, candles on them
    for (const i of [1, 5]) {
      const [x, z] = wallSpot(i, 0.28),
        yaw = facing(i);
      inside.fadeId = ids[FACE[i]];
      rbox(inside, [x, floorY + 1.3, z], [1.05, 1.3, 0.25], [0, yaw, 0], {
        tile: "wood",
        front: "books",
      });
      rbox(inside, [x, floorY + 2.65, z], [1.12, 0.06, 0.3], [0, yaw, 0], {
        tile: "wood",
      });
      const fwd = [Math.sin(yaw), 0, Math.cos(yaw)];
      fires.push({
        p: [x + fwd[0] * 0.05, floorY + 2.72, z + fwd[2] * 0.05],
        w: 0.12,
        h: 0.2,
        dir: fwd,
      });
      inside.prism(
        x + fwd[0] * 0.05,
        z + fwd[2] * 0.05,
        floorY + 2.71,
        floorY + 2.86,
        0.03,
        0.03,
        5,
        { tile: "sail", top: false, hint: { k: 1.3 } }
      );
      world.orientedBoxes.push({
        c: [x, floorY + 1.3, z],
        h: [1.05, 1.3, 0.25],
        yaw,
      });
    }
    inside.fadeId = 0;
  };
  const potions = () => {
    // the potion shelf (the bottles themselves glow: main.js)
    inside.fadeId = ids[FACE[7]];
    for (const shelfH of [1.1, 1.75]) {
      rbox(
        inside,
        [shelf[0], floorY + shelfH, shelf[1]],
        [1.0, 0.04, 0.17],
        [0, syaw, 0],
        {
          tile: "wood",
        }
      );
    }
    inside.fadeId = 0;
    for (const shelfH of [1.1, 1.75]) {
      for (let k = 0; k < 5; k += 1) {
        const offset = (k - 2) * 0.36,
          side = [Math.cos(syaw), 0, -Math.sin(syaw)];
        bottles.push([
          shelf[0] + side[0] * offset,
          floorY + shelfH + 0.04,
          shelf[1] + side[2] * offset,
        ]);
      }
    }
  };
  const desk = () => {
    // the desk under the east lancet: an open book, candles, a skull, a quill pot
    rbox(
      inside,
      [deskAt[0], floorY + 0.83, deskAt[1]],
      [0.95, 0.04, 0.45],
      [0, dyaw, 0],
      {
        tile: "planks",
      }
    );
    for (const [u, v] of [
      [-0.85, -0.38],
      [0.85, -0.38],
      [-0.85, 0.38],
      [0.85, 0.38],
    ]) {
      inside.box(
        deskAt[0] + deskSide[0] * u + deskFwd[0] * v - 0.04,
        floorY,
        deskAt[1] + deskSide[2] * u + deskFwd[2] * v - 0.04,
        deskAt[0] + deskSide[0] * u + deskFwd[0] * v + 0.04,
        floorY + 0.8,
        deskAt[1] + deskSide[2] * u + deskFwd[2] * v + 0.04,
        { tile: "wood" }
      );
    }
    world.orientedBoxes.push({
      c: [deskAt[0], floorY + 0.43, deskAt[1]],
      h: [0.95, 0.43, 0.45],
      yaw: dyaw,
    });
    for (const sgn of [-1, 1]) {
      rbox(
        inside,
        [
          deskAt[0] + deskSide[0] * 0.17 * sgn,
          floorY + 0.9,
          deskAt[1] + deskSide[2] * 0.17 * sgn,
        ],
        [0.16, 0.012, 0.22],
        [0, dyaw, 0.12 * sgn],
        { tile: "sail" }
      );
    }
    rbox(
      inside,
      [
        deskAt[0] - deskSide[0] * 0.65,
        floorY + 0.95,
        deskAt[1] - deskSide[2] * 0.65,
      ],
      [0.09, 0.08, 0.1],
      [0, dyaw, 0],
      { tile: "skulls" }
    );
    for (const u of [0.55, 0.75]) {
      const x = deskAt[0] + deskSide[0] * u + deskFwd[0] * 0.15,
        z = deskAt[1] + deskSide[2] * u + deskFwd[2] * 0.15;
      inside.prism(
        x,
        z,
        floorY + 0.87,
        floorY + 1.05 + u * 0.1,
        0.03,
        0.03,
        5,
        {
          tile: "sail",
          top: false,
          hint: { k: 1.3 },
        }
      );
      fires.push({
        p: [x, floorY + 1.06 + u * 0.1, z],
        w: 0.1,
        h: 0.18,
        dir: deskFwd,
      });
    }
    room.lights.push({
      p: [
        deskAt[0] + deskFwd[0] * 0.3,
        floorY + 1.4,
        deskAt[1] + deskFwd[2] * 0.3,
      ],
      col: new THREE.Color("#ffc070"),
      k: 1.0,
      r: 5,
    });
  };
  const cauldron = () => {
    // the cauldron by the north wall, on three legs over a little fire (its green glow: main.js)
    inside.prism(
      cauldronAt[0],
      cauldronAt[1],
      cauldronY,
      cauldronY + 0.32,
      0.42,
      0.55,
      10,
      {
        tile: "iron",
        top: false,
      }
    );
    inside.prism(
      cauldronAt[0],
      cauldronAt[1],
      cauldronY + 0.32,
      cauldronY + 0.62,
      0.55,
      0.48,
      10,
      {
        tile: "iron",
        top: false,
      }
    );
    inside.prism(
      cauldronAt[0],
      cauldronAt[1],
      cauldronY - 0.02,
      cauldronY + 0.02,
      0.43,
      0.43,
      10,
      {
        tile: "iron",
        bottom: true,
      }
    );
    for (let k = 0; k < 3; k += 1) {
      const theta = k * 2.094 + 0.3;
      inside.box(
        cauldronAt[0] + Math.cos(theta) * 0.42 - 0.03,
        floorY,
        cauldronAt[1] + Math.sin(theta) * 0.42 - 0.03,
        cauldronAt[0] + Math.cos(theta) * 0.42 + 0.03,
        cauldronY + 0.1,
        cauldronAt[1] + Math.sin(theta) * 0.42 + 0.03,
        { tile: "iron" }
      );
    }
    fires.push({
      p: [cauldronAt[0], floorY + 0.05, cauldronAt[1]],
      w: 0.55,
      h: 0.4,
      dir: [0, 0, 1],
    });
    world.cyl(cauldronAt[0], cauldronAt[1], 0.58, floorY, cauldronY + 0.62, {
      cast: false,
      house: 3,
    });
    room.lights.push({
      p: [cauldronAt[0], cauldronY + 1.2, cauldronAt[1]],
      col: new THREE.Color("#70ff90"),
      k: 1.1,
      r: 4.5,
    });
  };
  const ball = () => {
    // the crystal ball on its pedestal
    inside.prism(ballAt[0], ballAt[1], floorY, floorY + 0.9, 0.22, 0.14, 8, {
      tile: "stone",
    });
    inside.prism(
      ballAt[0],
      ballAt[1],
      floorY + 0.9,
      floorY + 1.0,
      0.24,
      0.24,
      8,
      {
        tile: "bronze",
      }
    );
    world.cyl(ballAt[0], ballAt[1], 0.26, floorY, floorY + 1.0, {
      cast: false,
      house: 3,
    });
    room.lights.push({
      p: [ballAt[0], floorY + 1.6, ballAt[1]],
      col: new THREE.Color("#7ab0ff"),
      k: 0.9,
      r: 3.5,
    });
  };
  const ladder = () => {
    // a ladder up to a hatch in the ceiling
    {
      const [ladderX, ladderZ] = wallSpot(3, 0.2, 0.5),
        yaw = facing(3),
        side = [Math.cos(yaw), 0, -Math.sin(yaw)];
      inside.fadeId = ids[FACE[3]];
      for (const sgn of [-1, 1]) {
        rbox(
          inside,
          [
            ladderX + side[0] * 0.26 * sgn,
            floorY + ceilH / 2,
            ladderZ + side[2] * 0.26 * sgn,
          ],
          [0.04, ceilH / 2, 0.04],
          [0, yaw, 0],
          { tile: "wood" }
        );
      }
      for (let k = 1; k < 12; k += 1) {
        rbox(
          inside,
          [ladderX, floorY + k * 0.42, ladderZ],
          [0.26, 0.025, 0.025],
          [0, yaw, 0],
          {
            tile: "wood",
          }
        );
      }
      inside.fadeId = ids.roof;
      rbox(
        inside,
        [
          ladderX + Math.sin(yaw) * 0.1,
          ceilY - 0.03,
          ladderZ + Math.cos(yaw) * 0.1,
        ],
        [0.45, 0.03, 0.45],
        [0, yaw, 0],
        { tile: "planks" }
      );
      inside.fadeId = 0;
      world.orientedBoxes.push({
        c: [ladderX, floorY + 1.3, ladderZ],
        h: [0.32, 1.3, 0.08],
        yaw,
      });
    }
  };
  const rug = () => {
    // a rug by the desk; a stool
    rbox(
      inside,
      [
        deskAt[0] + deskFwd[0] * 1.3,
        floorY + 0.012,
        deskAt[1] + deskFwd[2] * 1.3,
      ],
      [1.0, 0.012, 0.7],
      [0, dyaw, 0],
      { tile: "rug" }
    );
    {
      const [x, z] = [
        deskAt[0] + deskFwd[0] * 0.85 + deskSide[0] * 0.3,
        deskAt[1] + deskFwd[2] * 0.85 + deskSide[2] * 0.3,
      ];
      inside.prism(x, z, floorY + 0.45, floorY + 0.5, 0.22, 0.22, 8, {
        tile: "wood",
        bottom: true,
      });
      for (let k = 0; k < 3; k += 1) {
        const theta = k * 2.094;
        inside.box(
          x + Math.cos(theta) * 0.15 - 0.025,
          floorY,
          z + Math.sin(theta) * 0.15 - 0.025,
          x + Math.cos(theta) * 0.15 + 0.025,
          floorY + 0.45,
          z + Math.sin(theta) * 0.15 + 0.025,
          { tile: "wood" }
        );
      }
    }
    room.lights.push({
      p: [towerX + 0.4, floorY + 1.0, towerZ],
      col: new THREE.Color("#b080ff"),
      k: 0.9,
      r: 5,
    });
  };
  const colliders = () => {
    // the walls' colliders: turned slabs for each face (two beside the door, one over it)
    for (let i = 0; i < sides; i += 1) {
      if (i === DOOR) {
        const [doorFrom, doorTo] = doorS((outerR + innerR) / 2);
        slab(i, 0, doorFrom, floorY - 0.5, drumY);
        slab(i, doorTo, 1, floorY - 0.5, drumY);
        slab(i, doorFrom, doorTo, floorY + doorH, drumY);
      } else {
        slab(i, 0, 1, floorY - 0.5, drumY);
      }
    }
    for (const [x0, z0, x1, z1] of [
      [towerX - 2.9, towerZ - 2.9, towerX + 2.9, towerZ + 2.9],
    ]) {
      world.box(x0, floorY, z0, x1, drumY, z1, { solid: false }); // its shadow on the bake
    }
  };
  foundation();
  bridge();
  arches();
  landing();
  parapets();
  lowerDrum();
  door();
  lancets();
  stringCourse();
  upperDrum();
  balcony();
  telescope();
  roof();
  crystalsOnLedge();
  floorAndWalls();
  ceiling();
  bookcases();
  potions();
  desk();
  cauldron();
  ball();
  ladder();
  rug();
  colliders();
  world.rooms.push(room);
  return {
    room,
    y0: floorY,
    Y1: ceilY,
    osric,
    doorStar: (() => {
      const doorMid = lerp3(
        cornerAt(DOOR, outerR, floorY),
        cornerAt(DOOR + 1, outerR, floorY),
        0.5
      );
      return new THREE.Vector3(
        doorMid[0] - 0.05,
        floorY + doorH + 0.6,
        doorMid[2]
      );
    })(),
    centre: new THREE.Vector3(towerX + 0.3, floorY, towerZ),
    cauldron: new THREE.Vector3(cauldronAt[0], cauldronY + 0.6, cauldronAt[1]),
    ball: new THREE.Vector3(ballAt[0], floorY + 1.22, ballAt[1]),
    bottles,
    crystals,
    orrery: new THREE.Vector3(towerX + 1.1, ceilY - 0.8, towerZ + 0.9),
    windows: [0, 2, 4, 6].map((k) => {
      const theta = (k * Math.PI) / 4 + Math.PI / 8;
      return {
        p: new THREE.Vector3(
          ucx + Math.cos(theta) * (upperTopR + 0.09),
          deckY - 1.9,
          ucz + Math.sin(theta) * (upperTopR + 0.09)
        ),
        n: new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta)),
      };
    }),
    vane: new THREE.Vector3(apex[0], apex[1] + 1.4, apex[2]),
    bridge: new THREE.Vector3(towerX, floorY, (PIERS[0] + PIERS[1]) / 2 + 0.6), // the deck over the middle arch (a skull waits there)
  };
}
