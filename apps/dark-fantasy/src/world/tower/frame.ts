// The Stargazer's Tower's frame: where it stands and how it's proportioned (the drum's radii and heights, the
// door, the bridge's piers, the leaning upper drum, the roof), its room record, and the helpers its parts are
// built with (cornerAt, piece, wall, slab, wallSpot). Every pass in tower.ts works against it.
import * as THREE from "three";
import type * as Furniture from "../shared/furniture.ts";
import type * as Shapes from "../shared/shapes.ts";
import type * as Structures from "../shared/structures.ts";
import { lerp3, mul, norm } from "@df/core/math/vec3.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";
import type { FireSpot, WallFace } from "../shared/types.ts";

export const TOWER = { x: 31.0, z: 24.0 };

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

export function towerFrame({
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
  return {
    outside,
    inside,
    BDec,
    world,
    fires,
    rbox,
    decal,
    lamp,
    GLOW,
    towerX,
    towerZ,
    ground,
    sides,
    startAngle,
    outerR,
    innerR,
    floorY,
    ceilH,
    ceilY,
    drumY,
    deckY,
    ids,
    FACE,
    ang,
    cornerAt,
    outN,
    DOOR,
    doorW,
    doorH,
    springY,
    room,
    wallUV,
    piece,
    doorS,
    ledgeR,
    copingR,
    sinEighth,
    cosEighth,
    BZ0,
    halfW,
    PIERS,
    LZ0,
    bot,
    stone2,
    spans,
    landingHalfW,
    NZc,
    landingBaseY,
    wedge,
    wall,
    osric,
    leanX,
    leanZ,
    upperBaseR,
    upperTopR,
    ucx,
    ucz,
    RY0,
    RY1,
    RY2,
    neckR,
    tipR,
    tipCenter,
    apex,
    crystals,
    wallSpot,
    facing,
    shelf,
    syaw,
    bottles,
    deskAt,
    dyaw,
    deskFwd,
    deskSide,
    cauldronAt,
    cauldronY,
    ballAt,
    slab,
  };
}

export type TowerFrame = ReturnType<typeof towerFrame>;
