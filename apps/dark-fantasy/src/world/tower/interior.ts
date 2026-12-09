// Inside the Stargazer's Tower: the flagstones and the inner walls (fade groups 16-20), the beamed ceiling,
// the bookcases, the potion shelf, the desk under the window, the cauldron over its fire, the crystal ball,
// the ladder up to the hatch, the rug. Passes over the tower's frame (frame.ts).
import type { TowerFrame } from "./frame.ts";
import * as THREE from "three";

export function floorAndWalls(frame: TowerFrame) {
  const {
    DOOR,
    FACE,
    ceilY,
    cornerAt,
    doorH,
    doorS,
    floorY,
    ids,
    innerR,
    inside,
    piece,
    sides,
    towerX,
    towerZ,
  } = frame;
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
}

export function ceiling(frame: TowerFrame) {
  const {
    ang,
    ceilY,
    cornerAt,
    ids,
    innerR,
    inside,
    rbox,
    sides,
    towerX,
    towerZ,
  } = frame;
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
}

export function bookcases(frame: TowerFrame) {
  const { FACE, facing, fires, floorY, ids, inside, rbox, wallSpot, world } =
    frame;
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
}

export function potions(frame: TowerFrame) {
  const { FACE, bottles, floorY, ids, inside, rbox, shelf, syaw } = frame;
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
}

export function desk(frame: TowerFrame) {
  const {
    deskAt,
    deskFwd,
    deskSide,
    dyaw,
    fires,
    floorY,
    inside,
    rbox,
    room,
    world,
  } = frame;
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
    inside.prism(x, z, floorY + 0.87, floorY + 1.05 + u * 0.1, 0.03, 0.03, 5, {
      tile: "sail",
      top: false,
      hint: { k: 1.3 },
    });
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
}

export function cauldron(frame: TowerFrame) {
  const { cauldronAt, cauldronY, fires, floorY, inside, room, world } = frame;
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
}

export function ball(frame: TowerFrame) {
  const { ballAt, floorY, inside, room, world } = frame;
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
}

export function ladder(frame: TowerFrame) {
  const {
    FACE,
    ceilH,
    ceilY,
    facing,
    floorY,
    ids,
    inside,
    rbox,
    wallSpot,
    world,
  } = frame;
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
}

export function rug(frame: TowerFrame) {
  const {
    deskAt,
    deskFwd,
    deskSide,
    dyaw,
    floorY,
    inside,
    rbox,
    room,
    towerX,
    towerZ,
  } = frame;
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
}
