// The Stargazer's Tower's shell: the eight-sided lower drum, the door through it, the glowing lancets, the
// string course, the leaning upper drum with its balcony and telescope, the crooked roof, and the walls'
// colliders. Passes over the tower's frame (frame.ts).
import { rbox } from "@df/render/mesh/shapes.ts";
import { decal } from "@df/render/mesh/decal.ts";
import { GLOW } from "../shared/walls.ts";
import type { TowerFrame } from "./frame.ts";
import { lerp3, norm, mul, add } from "@df/core/math/vec3.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import { turn } from "@df/core/math/ring.ts";

export function lowerDrum(frame: TowerFrame) {
  const {
    DOOR,
    FACE,
    ceilY,
    doorH,
    doorS,
    drumY,
    floorY,
    ids,
    outerR,
    outside,
    piece,
    sides,
  } = frame;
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
}

export function door(frame: TowerFrame) {
  const {
    DOOR,
    FACE,
    cornerAt,
    doorH,
    doorS,
    doorW,
    floorY,
    ids,
    innerR,
    inside,
    outN,
    outerR,
    outside,
    room,
    springY,
  } = frame;
  // the door: jambs, an arch filled in at its corners, a soffit (the leaf itself is a physics door: @df/runtime/props)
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
    outside.patch(lerp3(outL, inL, sillT), lerp3(outR, inR, sillT), inR, inL, {
      tile: "castleTop",
      nu: 1,
      nv: 1,
      uRep: 0.65,
      vRep: 0.3,
      want: [0, 1, 0],
    });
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
}

export function lancets(frame: TowerFrame) {
  const { decals, FACE, cornerAt, floorY, ids, innerR, outN, outerR, room } =
    frame;
  // tall lancets, lit, on the east, south and north faces
  for (const i of [0, 2, 4]) {
    const outMid = lerp3(
      cornerAt(i, outerR, 0),
      cornerAt(i + 1, outerR, 0),
      0.5
    );
    decals.fadeId = ids[FACE[i]];
    decal(
      decals,
      [outMid[0], floorY + 2.6, outMid[2]],
      outN(i),
      0.9,
      2.2,
      "castleWin",
      GLOW
    );
    decal(
      decals,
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
}

export function stringCourse(frame: TowerFrame) {
  const {
    cornerAt,
    drumY,
    ids,
    outerR,
    outside,
    sides,
    startAngle,
    towerX,
    towerZ,
    ucx,
    ucz,
    upperBaseR,
  } = frame;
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
}

export function upperDrum(frame: TowerFrame) {
  const {
    decals,
    deckY,
    drumY,
    ids,
    outside,
    sides,
    startAngle,
    ucx,
    ucz,
    upperBaseR,
    upperTopR,
  } = frame;
  // ---- the upper drum, leaning a little; round windows (their glow is magic.ts's) ----
  outside.prism(ucx, ucz, drumY - 0.2, deckY, upperBaseR, upperTopR, sides, {
    tile: "castle",
    a0: startAngle,
    top: false,
    nv: 3,
    uRep: 8,
    vRep: 2.2,
  });
  decals.fadeId = ids.roof;
  {
    const spot = [ucx - upperTopR * 0.98, deckY - 2.2, ucz];
    decal(decals, spot, [-1, 0, 0], 0.9, 1.8, "doorArch");
  }
}

export function balcony(frame: TowerFrame) {
  const { deckY, outside, ucx, ucz, upperTopR } = frame;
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
    const theta = turn(k, 4);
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
    const theta = turn(k, 8),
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
}

export function telescope(frame: TowerFrame) {
  const { deckY, outside, ucx, ucz } = frame;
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
}

export function roof(frame: TowerFrame) {
  const {
    RY0,
    RY1,
    RY2,
    ang,
    apex,
    neckR,
    outN,
    outside,
    sides,
    startAngle,
    tipCenter,
    tipR,
    ucx,
    ucz,
    upperTopR,
  } = frame;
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
}

export function colliders(frame: TowerFrame) {
  const {
    DOOR,
    doorH,
    doorS,
    drumY,
    floorY,
    innerR,
    outerR,
    sides,
    slab,
    towerX,
    towerZ,
    world,
  } = frame;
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
}
