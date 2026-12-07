// The lands beyond the valley, so the world runs on to the horizon instead of stopping at the cliffs and the
// mere's edge. None of it can be reached: it's a backdrop built the way PS1 games built theirs, with big
// triangles, texture windows, light baked into vertex colours, and the long fog tail fading it in layers.
//  - north, behind the keep: a wooded valley; the gorge runs on up it to the Weeping Falls, which pour off a
//    great scarp; snow peaks behind. North-east, Duskmourne: a far castle on a rock spire, a violet beacon on top
//  - east: the plateau rolls on into farm country (fields, farmsteads with lit windows, turning windmills) and woods
//  - south: the mere opens into a lake 250 m across: Sword Isle (a colossal blade driven into a rock), a ruined
//    chapel on an islet with a broken causeway, two ships with lanterns, a town on the far shore and the Lantern Bearer, a
//    colossal hooded statue holding a fire basket aloft on a headland
//  - west: high moor, a ruined watchtower with its beacon fire, a ring of standing stones
// The ground is a ring mesh round the valley's own height field (the grid in level-spec.ts: x -72..112, z -120..64): the
// first ring tucks just under the valley's edge, then it blends out into the far landscape over 70 m.

import { bake } from "@df/render/bake/bake.ts";
import { Builder } from "@df/render/mesh/builder.ts";
import type { MatMesh } from "@df/render/material/material.ts";
import { mat } from "@df/render/material/material.ts";
import { rng } from "@df/render/material/psx.ts";
import { smoothstep } from "@df/core/math/scalar.ts";
import { clamp } from "@df/core/math/scalar.ts";
import type { World } from "@df/sim/world.ts";
import * as THREE from "three";
import type { buildLevel } from "../level.ts";
import { LIGHT, SUN } from "../../content/lights.ts";
import { rbox } from "../shared/structures.ts";
import { bedK } from "../hollowmere/terrain.ts";

type Rng = () => number;

/** The slice of the built level the far lands read, and the wisp spots they hand back. */
export type FarLevel = Pick<
  Awaited<ReturnType<typeof buildLevel>>,
  "world" | "atlas" | "meshes" | "fireMat"
> & { farWisps?: number[][] };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const VALLEY_X = 20,
  VALLEY_Z = -28,
  HALF = 92;
// signed distance outside the valley's square of ground
const outside = (x: number, z: number) => {
  const qx = Math.abs(x - VALLEY_X) - HALF,
    qz = Math.abs(z - VALLEY_Z) - HALF;
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0)
  );
};

// value noise
const hash2 = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43_758.5453;
  return s - Math.floor(s);
};
function vnoise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j,
    su = u * u * (3 - 2 * u),
    sv = v * v * (3 - 2 * v);
  const a = hash2(i, j),
    b = hash2(i + 1, j),
    c = hash2(i, j + 1),
    d = hash2(i + 1, j + 1);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
const fbm = (x: number, z: number, octaves = 4) => {
  let sum = 0,
    amp = 0.5,
    freq = 1,
    total = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * vnoise(x * freq + i * 17.3, z * freq - i * 9.1);
    total += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / total;
};
const ridge = (x: number, z: number, octaves = 4) => {
  let sum = 0,
    amp = 0.5,
    freq = 1,
    total = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum +=
      amp *
      (1 - Math.abs(2 * vnoise(x * freq - i * 5.7, z * freq + i * 13.1) - 1));
    total += amp;
    amp *= 0.5;
    freq *= 2.13;
  }
  return sum / total;
};

// ---------- where things are ----------
const FALLS = { x: -84, z: -321, top: 104, foot: 3.4 }; // the Weeping Falls, at the head of the gorge's valley
const TARN = { x: -83, z: -302, r: 20, y: 3.2 };
const DUSK = { x: 205, z: -258, top: 80 }; // Duskmourne, on its rock spire
const ISLES = [
  { x: -78, z: 150, r: 28, h: 10 },
  { x: 104, z: 122, r: 18, h: 6.5 },
  { x: 18, z: 196, r: 9, h: 5 },
  { x: -168, z: 108, r: 11, h: 6 },
  { x: 160, z: 150, r: 7, h: 4 },
];
const TOWN = { x0: -212, x1: -96 }; // along the far shore
const BEARER = { x: 218, z: 178 }; // the Lantern Bearer's headland
const WATCH = { x: -176, z: -44 };
const STONES = { x: -150, z: -178 };
const FARMS = [
  [165, -42],
  [214, -112],
  [276, -46],
  [330, -136],
  [186, -178],
];
const MILLS = [
  [192, -72],
  [258, -150],
  [308, -86],
];

// the far shore of the lake, wandering, with the Lantern Bearer's headland pushing out
const farShore = (x: number) =>
  232 +
  46 * Math.sin(x * 0.0105 + 0.8) +
  20 * Math.sin(x * 0.033 + 2.1) -
  72 * Math.exp(-(((x - 218) / 42) ** 2));
function lakeK(x: number, z: number) {
  const nearZ = 11 + 5 * Math.sin(x * 0.02 + 1),
    farZ = farShore(x);
  const ends =
    1 - smoothstep(440, 580, Math.abs(x - 20) + 40 * Math.sin(z * 0.013));
  return (
    smoothstep(nearZ, nearZ + 16, z) *
    (1 - smoothstep(farZ - 28, farZ, z)) *
    ends
  );
}
const forest = (x: number, z: number) =>
  fbm(x / 95 + 5, z / 95 - 8, 3) +
  0.12 * smoothstep(-125, -150, z) * (1 - smoothstep(-280, -300, z)); // thicker in the valley behind the keep
const farmland = (x: number, z: number) =>
  x > 128 && x < 430 && z > -215 && z < -2;
// the gorge's valley, running on north from the valley's edge to the tarn under the falls
function gorge(z: number) {
  const t = clamp((-120 - z) / 182, 0, 1);
  return {
    x: mix(-39.5, TARN.x, smoothstep(0, 1, t)) + 10 * Math.sin(t * Math.PI * 2),
    y: 1.2 + 3 * t,
    hw: 7 + 12 * t,
  };
}

// the far landscape itself
function landH(x: number, z: number) {
  const dist = Math.max(0, outside(x, z)),
    radius = Math.hypot(x - VALLEY_X, z - VALLEY_Z) || 1,
    dirX = (x - VALLEY_X) / radius,
    dirZ = (z - VALLEY_Z) / radius;
  const broadNoise = fbm(x / 170, z / 170),
    fineNoise = fbm(x / 55 + 31, z / 55 - 17, 3);
  let height = 5 + 14 * broadNoise + 5 * fineNoise;
  height += 20 * smoothstep(-70, -120, x) * (1 - smoothstep(0, 30, z) * 0.6); // the west moor stands high, level with the cliffs
  height += 9 * smoothstep(100, 140, x) * (1 - smoothstep(-10, 20, z)); // the east plateau rolls on
  height += 16 * smoothstep(240, 310, z); // the far shore rises into hills
  // the falls' massif: a high shoulder of rock the falls pour off, only round them (the rest of the north is peaks)
  const massifK = Math.exp(
    -(((x - FALLS.x) / 75) ** 2) - ((z - FALLS.z + 40) / 70) ** 2 * 0.5
  );
  height +=
    (62 + 95 * ridge(x / 70 + 2, z / 70 - 1) ** 1.6) *
    smoothstep(FALLS.z + 8, FALLS.z - 22, z) *
    massifK;
  // the great range, ridged peaks: close behind the scarp in the north, further off round the rest
  const northK = smoothstep(0.2, 0.8, -dirZ),
    westK = smoothstep(0.2, 0.8, -dirX),
    eastK = smoothstep(0.2, 0.8, dirX);
  const start = 420 - 220 * northK - 160 * westK * (1 - northK) - 20 * eastK;
  height +=
    smoothstep(start - 40, start + 170, dist) *
    (35 + 180 * ridge(x / 210 + 3, z / 210 - 5) ** 2.2);
  // the gorge's valley and the tarn
  const gorgeHere = gorge(z),
    gorgeK =
      (1 -
        smoothstep(
          gorgeHere.hw,
          gorgeHere.hw + 24,
          Math.abs(x - gorgeHere.x)
        )) *
      smoothstep(-118, -126, z) *
      (1 - smoothstep(-298, -310, z));
  height = mix(height, gorgeHere.y + 2 * vnoise(x / 9, z / 9), gorgeK);
  height = mix(
    height,
    0.4,
    1 -
      smoothstep(
        TARN.r * 0.55,
        TARN.r * 1.35,
        Math.hypot(x - TARN.x, z - TARN.z)
      )
  );
  // the lake, and the islands in it
  height = mix(height, -4.5, lakeK(x, z));
  for (const isle of ISLES) {
    const k = Math.max(
      0,
      1 - Math.hypot(x - isle.x, z - isle.z) ** 2 / (isle.r * isle.r)
    );
    if (k > 0) {
      height = Math.max(
        height,
        (isle.h + 5.5) * k ** 0.7 * (0.85 + 0.3 * fineNoise) - 5.5
      );
    }
  }
  return height;
}
// the ground anywhere outside: the valley's own edge, blending out into the far landscape
function farH(world: Pick<World, "H">, x: number, z: number) {
  const dist = outside(x, z);
  if (dist < 0) {
    return world.H(x, z) - 0.6;
  }
  const edge = world.H(clamp(x, -72, 112), clamp(z, -120, 64));
  return mix(edge, landH(x, z), smoothstep(0, 70, dist));
}

// ---------- building pieces ----------
// a pitched roof over x0..x1, z0..z1 from height y, the ridge rh above it, running along x (or along z)
function gable(
  builder: Builder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  ridgeH: number,
  tile: string,
  alongX: boolean,
  endTile = "plaster"
) {
  const overhang = 0.35;
  if (alongX) {
    const midZ = (z0 + z1) / 2,
      ridgeStart = [x0 - overhang, y + ridgeH, midZ],
      ridgeEnd = [x1 + overhang, y + ridgeH, midZ];
    builder.patch(
      [x0 - overhang, y - 0.25, z1 + overhang],
      [x1 + overhang, y - 0.25, z1 + overhang],
      ridgeEnd,
      ridgeStart,
      {
        tile,
        nu: 1,
        nv: 1,
        uRep: (x1 - x0) / 2,
        vRep: 1.5,
        want: [0, 1, 1],
      }
    );
    builder.patch(
      [x1 + overhang, y - 0.25, z0 - overhang],
      [x0 - overhang, y - 0.25, z0 - overhang],
      ridgeStart,
      ridgeEnd,
      {
        tile,
        nu: 1,
        nv: 1,
        uRep: (x1 - x0) / 2,
        vRep: 1.5,
        want: [0, 1, -1],
      }
    );
    builder.tri(
      [x0, y, z0],
      [x0, y, z1],
      [x0, y + ridgeH, midZ],
      [0, 0],
      [2, 0],
      [1, 1],
      endTile,
      { want: [-1, 0, 0] }
    );
    builder.tri(
      [x1, y, z1],
      [x1, y, z0],
      [x1, y + ridgeH, midZ],
      [0, 0],
      [2, 0],
      [1, 1],
      endTile,
      { want: [1, 0, 0] }
    );
  } else {
    const midX = (x0 + x1) / 2,
      ridgeStart = [midX, y + ridgeH, z0 - overhang],
      ridgeEnd = [midX, y + ridgeH, z1 + overhang];
    builder.patch(
      [x1 + overhang, y - 0.25, z1 + overhang],
      [x1 + overhang, y - 0.25, z0 - overhang],
      ridgeStart,
      ridgeEnd,
      {
        tile,
        nu: 1,
        nv: 1,
        uRep: (z1 - z0) / 2,
        vRep: 1.5,
        want: [1, 1, 0],
      }
    );
    builder.patch(
      [x0 - overhang, y - 0.25, z0 - overhang],
      [x0 - overhang, y - 0.25, z1 + overhang],
      ridgeEnd,
      ridgeStart,
      {
        tile,
        nu: 1,
        nv: 1,
        uRep: (z1 - z0) / 2,
        vRep: 1.5,
        want: [-1, 1, 0],
      }
    );
    builder.tri(
      [x0, y, z1],
      [x1, y, z1],
      [midX, y + ridgeH, z1],
      [0, 0],
      [2, 0],
      [1, 1],
      endTile,
      { want: [0, 0, 1] }
    );
    builder.tri(
      [x1, y, z0],
      [x0, y, z0],
      [midX, y + ridgeH, z0],
      [0, 0],
      [2, 0],
      [1, 1],
      endTile,
      { want: [0, 0, -1] }
    );
  }
}
const GLOW = { mode: 2, k: 1.15 };
// a lit window on the face of a box
function windowOn(
  builder: Builder,
  x: number,
  y: number,
  z: number,
  out: number[],
  width = 0.9,
  height = 1.2
) {
  const across = [out[2], 0, -out[0]],
    center = [x + out[0] * 0.04, y, z + out[2] * 0.04];
  const cornerA = [
      center[0] - (across[0] * width) / 2,
      y - height / 2,
      center[2] - (across[2] * width) / 2,
    ],
    cornerB = [
      center[0] + (across[0] * width) / 2,
      y - height / 2,
      center[2] + (across[2] * width) / 2,
    ];
  builder.patch(
    cornerA,
    cornerB,
    [cornerB[0], y + height / 2, cornerB[2]],
    [cornerA[0], y + height / 2, cornerA[2]],
    {
      tile: "window",
      nu: 1,
      nv: 1,
      uRep: 1,
      vRep: 1,
      want: out,
      hint: GLOW,
    }
  );
}
// a little house: walls, a pitched roof, lit windows on the side that faces the valley
function house(
  builder: Builder,
  x: number,
  z: number,
  width: number,
  depth: number,
  hgt: number,
  groundY: number,
  roof: string,
  rand: Rng,
  face = [0, 0, -1]
) {
  const x0 = x - width / 2,
    x1 = x + width / 2,
    z0 = z - depth / 2,
    z1 = z + depth / 2,
    y0 = groundY - 2.5,
    y1 = groundY + hgt;
  builder.box(x0, y0, z0, x1, y1, z1, {
    tiles: { side: rand() < 0.3 ? "stone" : "plaster", top: roof },
    scale: 3,
    skip: ["bottom", "top"],
  });
  gable(builder, x0, z0, x1, z1, y1, hgt * 0.55, roof, width > depth);
  const n = Math.max(1, Math.round((Math.abs(face[0]) ? depth : width) / 3));
  for (let i = 0; i < n; i += 1) {
    if (rand() < 0.3) {
      continue;
    }
    const along = (i + 0.5) / n - 0.5,
      winX = face[0] ? x + (face[0] * width) / 2 : x + along * width * 0.8,
      winZ = face[2] ? z + (face[2] * depth) / 2 : z + along * depth * 0.8;
    windowOn(builder, winX, groundY + hgt * 0.55, winZ, face);
  }
}
// a round tower with a conical roof (or none)
function tower(
  builder: Builder,
  x: number,
  z: number,
  y0: number,
  y1: number,
  rad: number,
  sides: number,
  tile: string,
  roof: string | null,
  roofH: number
) {
  builder.prism(x, z, y0, y1, rad, rad * 0.94, sides, {
    tile,
    scale: 3,
    top: !roof,
  });
  if (roof) {
    builder.prism(x, z, y1, y1 + roofH, rad * 1.25, 0, sides, {
      tile: roof,
      uRep: sides / 2,
      vRep: 2,
    });
  }
}
// a rock spire: a jittered stack of rings, flat on top
function spire(
  builder: Builder,
  x: number,
  z: number,
  y0: number,
  y1: number,
  r0: number,
  r1: number,
  rand: Rng,
  tile = "rock"
) {
  const n = 9,
    rings = 6,
    pts: number[][][] = [];
  for (let j = 0; j <= rings; j += 1) {
    const t = j / rings,
      rad = mix(r0, r1, t ** 0.7),
      y = mix(y0, y1, t);
    pts.push(
      Array.from({ length: n }, (_, i) => {
        const angle = (i / n) * Math.PI * 2 + j * 0.3,
          radK = j === rings ? 1 : 0.8 + rand() * 0.4;
        const jitter = j > 0 && j < rings ? (rand() - 0.5) * 4 : 0;
        return [
          x + Math.cos(angle) * rad * radK,
          y + jitter,
          z + Math.sin(angle) * rad * radK,
        ];
      })
    );
  }
  for (let j = 0; j < rings; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const a = pts[j][i],
        b = pts[j][(i + 1) % n],
        c = pts[j + 1][(i + 1) % n],
        d = pts[j + 1][i];
      builder.patch(a, b, c, d, {
        tile,
        nu: 1,
        nv: 1,
        uRep: 3,
        vRep: 3,
        want: [(a[0] + b[0]) / 2 - x, 0.2, (a[2] + b[2]) / 2 - z],
      });
    }
  }
  const top = pts[rings];
  for (let i = 0; i < n; i += 1) {
    builder.tri(
      [x, y1, z],
      top[i],
      top[(i + 1) % n],
      [0.5, 1],
      [0, 0],
      [1, 0],
      "rockGrass",
      { want: [0, 1, 0] }
    );
  }
}
// a glowing halo (beacons, lamps, wisps): an unlit, added-on lump that pulses
function halo(
  group: THREE.Group<THREE.Object3DEventMap>,
  pos: number[],
  col: string,
  size: number,
  intensity = 0.5
) {
  const mesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 0),
    mat({
      color: col,
      mode: "unlit",
      blend: "add",
      intensity,
      fog: false,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  mesh.position.fromArray(pos);
  mesh.scale.setScalar(size);
  mesh.renderOrder = 3;
  group.add(mesh);
  return mesh;
}

// one point of a ground ring: out along bearing i until the valley's edge is d metres away; its height and normal
function ringPoint(
  dist: number,
  bearing: number,
  bearings: number,
  H: (x: number, z: number) => number
) {
  const angle = (bearing / bearings) * Math.PI * 2,
    dirX = Math.cos(angle),
    dirZ = Math.sin(angle);
  let lo = 0,
    hi = 2500;
  for (let k = 0; k < 40; k += 1) {
    const mid = (lo + hi) / 2;
    if (outside(VALLEY_X + dirX * mid, VALLEY_Z + dirZ * mid) < dist) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const x = VALLEY_X + dirX * lo,
    z = VALLEY_Z + dirZ * lo,
    step = Math.max(3, dist * 0.04);
  const normal = [
      -(H(x + step, z) - H(x - step, z)) / (2 * step),
      1,
      -(H(x, z + step) - H(x, z - step)) / (2 * step),
    ],
    len = Math.hypot(...normal);
  return { p: [x, H(x, z), z], n: normal.map((v) => v / len), d: dist };
}

type RingPoint = ReturnType<typeof ringPoint>;

// which tile (and brightness) a quad of the far ground gets, by height, slope, fields, woods
function groundTile(
  height: number,
  normalY: number,
  centerX: number,
  centerZ: number,
  roll: number
) {
  if (height < -2.5) {
    return { tile: "seaRock", k2: bedK(height) };
  }
  if (height < -1) {
    return { tile: "sand", k2: 0.75 };
  }
  if (height < 1.4) {
    return { tile: "sand", k2: 1 };
  }
  return { tile: landTile(height, normalY, centerX, centerZ, roll), k2: 1 };
}

function landTile(
  height: number,
  normalY: number,
  centerX: number,
  centerZ: number,
  roll: number
) {
  if (normalY < 0.6) {
    return height > 120 ? "snow" : "rock";
  }
  if (height > 132) {
    return "snow";
  }
  if (height > 98) {
    return roll < 0.5 ? "rock" : "rockGrass";
  }
  if (farmland(centerX, centerZ) && normalY > 0.9) {
    return "fields";
  }
  if (forest(centerX, centerZ) > 0.53) {
    return "canopy";
  }
  if (roll < 0.12) {
    return "flowers";
  }
  return roll < 0.65 ? "grassDark" : "grass";
}

// the texture scale grows with distance: the valley's own 2 m scale at its edge, easing out
function groundScale(dist: number) {
  if (dist < 20) {
    return 2;
  }
  if (dist < 60) {
    return 3;
  }
  if (dist < 150) {
    return 6;
  }
  return dist < 350 ? 12 : 24;
}

// two triangles of the ring between bearings i and i+1
function groundQuad(
  builder: Builder,
  rand: Rng,
  a: RingPoint,
  b: RingPoint,
  c: RingPoint,
  d: RingPoint
) {
  const centerX = (a.p[0] + b.p[0] + c.p[0] + d.p[0]) / 4,
    centerZ = (a.p[2] + b.p[2] + c.p[2] + d.p[2]) / 4;
  const height = (a.p[1] + b.p[1] + c.p[1] + d.p[1]) / 4,
    normalY = (a.n[1] + b.n[1] + c.n[1] + d.n[1]) / 4,
    roll = rand();
  const { tile, k2: brightness } = groundTile(
    height,
    normalY,
    centerX,
    centerZ,
    roll
  );
  const texScale = groundScale(a.d);
  const uvf = (p: number[]) => [p[0] / texScale, -p[2] / texScale];
  builder.tri(a.p, b.p, c.p, uvf(a.p), uvf(b.p), uvf(c.p), tile, {
    want: [0, 1, 0],
    ns: [a.n, b.n, c.n],
    hint: { k: brightness },
  });
  builder.tri(a.p, c.p, d.p, uvf(a.p), uvf(c.p), uvf(d.p), tile, {
    want: [0, 1, 0],
    ns: [a.n, c.n, d.n],
    hint: { k: brightness },
  });
}

// four rows of windows, two on each face of Duskmourne's keep
function keepWindows(builder: Builder, x: number, y: number, z: number) {
  for (let k = 0; k < 4; k += 1) {
    for (const [faceX, faceZ, out] of [
      [x, z - 9, [0, 0, -1]],
      [x, z + 9, [0, 0, 1]],
      [x - 9, z, [-1, 0, 0]],
      [x + 9, z, [1, 0, 0]],
    ] as [number, number, number[]][]) {
      for (const offset of [-4, 4]) {
        windowOn(
          builder,
          faceX + (out[2] ? offset : 0),
          y + 12 + k * 8,
          faceZ + (out[0] ? offset : 0),
          out,
          1.4,
          2.6
        );
      }
    }
  }
}

export function buildFar(scene: THREE.Scene, level: FarLevel) {
  const { world, atlas } = level,
    rand = rng(808);
  const landBuilder = new Builder(),
    cardBuilder = new Builder(),
    waterBuilder = new Builder(),
    fireBuilder = new Builder(); // ground and buildings; cut-out cards; water; fires
  const group = new THREE.Group();
  scene.add(group);
  const lights: {
    p: number[];
    col: THREE.Color;
    k: number;
    r: number;
  }[] = []; // warm pools baked into the far ground (town, farms, beacons)
  const H = (x: number, z: number) => farH(world, x, z);

  const ground = () => {
    // --- the ground: rings round the valley ---
    const RINGS = [
        -4, 3, 10, 18, 28, 40, 54, 70, 88, 108, 130, 155, 182, 212, 246, 285,
        330, 385, 450, 530, 630, 760, 920,
      ],
      bearings = 256;
    const ring = RINGS.map((dist) =>
      Array.from({ length: bearings }, (_, i) =>
        ringPoint(dist, i, bearings, H)
      )
    );
    for (let k = 0; k < RINGS.length - 1; k += 1) {
      for (let i = 0; i < bearings; i += 1) {
        groundQuad(
          landBuilder,
          rand,
          ring[k][i],
          ring[k][(i + 1) % bearings],
          ring[k + 1][(i + 1) % bearings],
          ring[k + 1][i]
        );
      }
    }
  };
  ground();
  const woods = () => {
    // --- the woods: low-poly firs, thick behind the keep and across the hills ---
    for (let gridX = -760; gridX < 820; gridX += 10) {
      for (let gridZ = -760; gridZ < 760; gridZ += 10) {
        const x = gridX + (rand() - 0.5) * 8,
          z = gridZ + (rand() - 0.5) * 8,
          dist = outside(x, z);
        if (
          dist < 4 ||
          dist > 360 ||
          forest(x, z) < 0.55 ||
          farmland(x, z) ||
          lakeK(x, z) > 0.05
        ) {
          continue;
        }
        const y = H(x, z);
        if (
          y < 2 ||
          y > 92 ||
          Math.hypot(x - DUSK.x, z - DUSK.z) < 60 ||
          Math.hypot(x - TARN.x, z - TARN.z) < 30
        ) {
          continue;
        }
        const scale = 0.8 + rand() * 0.6,
          height = (9 + rand() * 5) * scale;
        landBuilder.prism(x, z, y - 1.5, y + height, 2.6 * scale, 0, 5, {
          tile: "canopy",
          a0: rand() * 6,
          top: false,
          uRep: 2,
          vRep: 2,
          hint: { k: 0.92 + rand() * 0.16 },
        });
      }
    }
  };
  woods();
  const farWater = () => {
    // --- the far water: the lake runs on beyond the valley's own water ---
    // (the lake's water is one sheet out to the horizon: level.js; only the tarn's is here)
    waterBuilder.patch(
      [TARN.x - 24, TARN.y, TARN.z + 24],
      [TARN.x + 24, TARN.y, TARN.z + 24],
      [TARN.x + 24, TARN.y, TARN.z - 24],
      [TARN.x - 24, TARN.y, TARN.z - 24],
      {
        tile: "water",
        nu: 4,
        nv: 4,
        uv: "world",
        uDir: [1, 0, 0],
        vDir: [0, 0, -1],
        scale: 4,
        want: [0, 1, 0],
      }
    );
  };
  farWater();
  const swordIsle = () => {
    // --- Sword Isle: a colossal blade driven into the rock, runes still burning down it ---
    const swRot = [0.06, 0.5, 0.2],
      swC = [-76, 17, 148];
    const bladeAt = rbox(landBuilder, swC, [1.7, 21, 0.45], swRot, {
      tile: "iron",
    });
    rbox(landBuilder, bladeAt(0, 22.1, 0), [9, 1.1, 1.3], swRot, {
      tile: "bronze",
    });
    rbox(landBuilder, bladeAt(0, 27.6, 0), [0.9, 4.4, 0.9], swRot, {
      tile: "wood",
    });
    rbox(landBuilder, bladeAt(0, 33.6, 0), [1.7, 1.6, 1.7], swRot, {
      tile: "bronze",
    });
    const runes = new Builder();
    for (let i = 0; i < 7; i += 1) {
      for (const side of [-1, 1]) {
        rbox(
          runes,
          bladeAt(i % 2 ? 0.3 : -0.3, -10 + i * 4.4, side * 0.48),
          [0.35 + (i % 3) * 0.12, 0.8, 0.05],
          swRot,
          { tile: "snow" }
        );
      }
    }
    for (let i = 0; i < 5; i += 1) {
      const angle = rand() * 6.28,
        dist = 8 + rand() * 12;
      spire(
        landBuilder,
        -78 + Math.cos(angle) * dist,
        150 + Math.sin(angle) * dist,
        -5,
        2 + rand() * 6,
        3 + rand() * 2,
        1 + rand(),
        rand,
        "seaRock"
      );
    }
    return { sw: bladeAt, runes };
  };
  const { sw: bladeAt, runes } = swordIsle();
  const chapelIsle = () => {
    // --- Chapel Isle: a ruined chapel, its roof long gone; a broken causeway running off toward the far shore ---
    {
      const groundY = H(104, 122) - 0.3,
        x0 = 97,
        x1 = 111,
        z0 = 118.5,
        z1 = 125.5,
        wallT = 0.8,
        wallTile = { tile: "castle", scale: 3 };
      landBuilder.box(x0, groundY - 2, z0, x1, groundY + 0.4, z1, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 3,
        skip: ["bottom"],
      });
      for (let i = 0; i < 4; i += 1) {
        const bayX0 = x0 + i * 3.5,
          bayX1 = bayX0 + 3.5,
          northH = [7, 5.5, 7, 3][i],
          southH = [7, 7, 2.5, 6][i];
        landBuilder.box(
          bayX0,
          groundY,
          z0,
          bayX1 - (i < 3 ? 1.2 : 0),
          groundY + northH,
          z0 + wallT,
          wallTile
        );
        landBuilder.box(
          bayX0,
          groundY,
          z1 - wallT,
          bayX1 - (i % 2 ? 1.2 : 0),
          groundY + southH,
          z1,
          wallTile
        );
      }
      landBuilder.box(x0, groundY, z0, x0 + wallT, groundY + 8, z1, wallTile);
      landBuilder.tri(
        [x0, groundY + 8, z1],
        [x0, groundY + 8, z0],
        [x0, groundY + 12, (z0 + z1) / 2],
        [0, 0],
        [3, 0],
        [1.5, 1.5],
        "castle",
        { want: [-1, 0, 0] }
      ); // the west gable
      landBuilder.tri(
        [x0 + wallT, groundY + 8, z0],
        [x0 + wallT, groundY + 8, z1],
        [x0 + wallT, groundY + 12, (z0 + z1) / 2],
        [0, 0],
        [3, 0],
        [1.5, 1.5],
        "castle",
        { want: [1, 0, 0] }
      );
      landBuilder.box(
        x0 - 0.2,
        groundY + 12,
        121.4,
        x0 + 1.0,
        groundY + 14,
        122.6,
        {
          tile: "castle",
        }
      ); // the bell-cote
      landBuilder.box(
        x1 - wallT,
        groundY,
        z0,
        x1,
        groundY + 4,
        z0 + 3,
        wallTile
      ); // what's left of the east end
      for (const [x, z, size] of [
        [100, 128.5, 1.5],
        [110, 116, 1.3],
        [94, 120, 1.1],
      ]) {
        cardBuilder.cards(
          x,
          H(x, z) - 0.2,
          z,
          4.2 * size,
          5.4 * size,
          "deadTree",
          {
            n: 2,
            a0: rand() * Math.PI,
          }
        );
      }
      lights.push({
        p: [104, groundY + 2, 122],
        col: new THREE.Color("#6ae8d0"),
        k: 1.6,
        r: 12,
      });
      level.farWisps = [[104, groundY + 2.5, 122]];
      // the causeway: piers striding off across the water, some spans fallen
      for (let i = 0; i < 7; i += 1) {
        const z = 134 + i * 16,
          x = 112 + i * 2.2;
        landBuilder.box(
          x - 1.6,
          -5,
          z - 1.6,
          x + 1.6,
          8.5 - (i === 4 ? 4 : 0),
          z + 1.6,
          {
            tiles: { side: "castle", top: "castleTop" },
            scale: 3,
          }
        );
        if (i < 6 && i !== 2 && i !== 4) {
          landBuilder.box(x - 1.4, 8.5, z + 1.6, x + 3.6, 10.2, z + 14.4, {
            tiles: { side: "castle", top: "castleTop" },
            scale: 3,
          });
        }
      }
    }
  };
  chapelIsle();
  const farTown = () => {
    // --- the far town on the south shore, climbing its hill; a church on top, a quay with lamps ---
    for (let x = TOWN.x0; x < TOWN.x1; x += 9) {
      const shoreZ = farShore(x);
      for (let row = 0; row < 4; row += 1) {
        if (rand() < 0.25) {
          continue;
        }
        const houseX = x + (rand() - 0.5) * 3,
          houseZ = shoreZ + 6 + row * 10 + (rand() - 0.5) * 3,
          groundY = H(houseX, houseZ);
        if (groundY < 1) {
          continue;
        }
        house(
          landBuilder,
          houseX,
          houseZ,
          5 + rand() * 2.5,
          4.5 + rand() * 2,
          3.8 + rand() * 2.2,
          groundY,
          pick(rand, ["roofRed", "roof", "roofTeal", "roofPlum", "roofRed"]),
          rand
        );
        if (rand() < 0.6) {
          lights.push({
            p: [houseX, groundY + 2, houseZ - 4],
            col: new THREE.Color("#ffb060"),
            k: 1.0,
            r: 9,
          });
        }
      }
    }
    {
      const churchX = -150,
        churchZ = farShore(-150) + 46,
        groundY = H(churchX, churchZ);
      landBuilder.box(
        churchX - 3,
        groundY - 3,
        churchZ - 3,
        churchX + 3,
        groundY + 19,
        churchZ + 3,
        {
          tiles: { side: "stone", top: "roof" },
          scale: 3,
        }
      );
      landBuilder.prism(
        churchX,
        churchZ,
        groundY + 19,
        groundY + 31,
        4.4,
        0,
        4,
        {
          tile: "roofTeal",
          a0: Math.PI / 4,
          uRep: 2,
          vRep: 3,
        }
      );
      windowOn(
        landBuilder,
        churchX,
        groundY + 14,
        churchZ - 3,
        [0, 0, -1],
        1.2,
        2.4
      );
      landBuilder.box(
        churchX - 3.5,
        groundY - 3,
        churchZ + 3,
        churchX + 3.5,
        groundY + 8,
        churchZ + 16,
        {
          tiles: { side: "stone", top: "roof" },
          scale: 3,
          skip: ["top"],
        }
      );
      gable(
        landBuilder,
        churchX - 3.5,
        churchZ + 3,
        churchX + 3.5,
        churchZ + 16,
        groundY + 8,
        4.5,
        "roof",
        false,
        "stone"
      );
      lights.push({
        p: [churchX, groundY + 4, churchZ - 6],
        col: new THREE.Color("#ffb060"),
        k: 1.2,
        r: 14,
      });
      // the quay
      const quayZ = farShore(-150) - 3;
      landBuilder.box(-200, -3, quayZ, -105, 1.6, quayZ + 5, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 3,
      });
      for (let x = -192; x < -105; x += 21) {
        landBuilder.box(x - 0.3, 1.6, quayZ + 0.6, x + 0.3, 5, quayZ + 1.2, {
          tile: "iron",
        });
        landBuilder.box(x - 0.6, 5, quayZ + 0.3, x + 0.6, 6.2, quayZ + 1.5, {
          tile: "lamp",
          hint: { mode: 2, k: 1.3 },
        });
        lights.push({
          p: [x, 4, quayZ + 1],
          col: new THREE.Color("#ffa850"),
          k: 1.4,
          r: 10,
        });
      }
    }
  };
  farTown();
  const lanternBearer = () => {
    // --- the Lantern Bearer on its headland: a colossal hooded figure of stone facing the valley, one arm raised to hold
    //     a great iron fire basket high over the lake, a beacon for the boats (fire, as a light was kept in a darker
    //     age); the other arm across its breast; the dark under its hood. A keeper's hut behind it ---
    let lantern: number[] = [0, 0, 0];
    {
      const bearer = {
        x: BEARER.x,
        z: BEARER.z,
        g: H(BEARER.x, BEARER.z) - 0.5,
      };
      const faceLen = Math.hypot(VALLEY_X - bearer.x, VALLEY_Z - bearer.z),
        facing = [
          (VALLEY_X - bearer.x) / faceLen,
          (VALLEY_Z - bearer.z) / faceLen,
        ],
        side = [facing[1], -facing[0]];
      const local = (ahead: number, across: number, y: number) => [
        bearer.x + facing[0] * ahead + side[0] * across,
        y,
        bearer.z + facing[1] * ahead + side[1] * across,
      ];
      const lerp3 = (a: number[], b: number[], t: number) => [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ];
      const { g: groundY } = bearer;
      landBuilder.prism(
        bearer.x,
        bearer.z,
        groundY - 3,
        groundY + 3,
        7.2,
        6.0,
        9,
        {
          tile: "seaRock",
          uRep: 4,
          vRep: 1,
        }
      ); // the crag it stands on
      landBuilder.prism(
        bearer.x,
        bearer.z,
        groundY + 3,
        groundY + 4.6,
        5.6,
        5.3,
        8,
        {
          tile: "castleTop",
          uRep: 4,
          vRep: 0.4,
        }
      ); // its plinth
      landBuilder.prism(
        bearer.x,
        bearer.z,
        groundY + 4.6,
        groundY + 12,
        5.2,
        4.1,
        10,
        {
          tile: "castle",
          top: false,
          uRep: 5,
          vRep: 2,
        }
      ); // the robe, flaring at the foot
      landBuilder.prism(
        bearer.x,
        bearer.z,
        groundY + 12,
        groundY + 21,
        4.1,
        3.1,
        10,
        {
          tile: "castle",
          top: false,
          uRep: 5,
          vRep: 2,
        }
      );
      landBuilder.prism(
        bearer.x,
        bearer.z,
        groundY + 21,
        groundY + 22.4,
        3.1,
        1.9,
        10,
        {
          tile: "castle",
          uRep: 4,
          vRep: 0.5,
        }
      ); // the shoulders
      const hoodC = local(0.45, 0, 0),
        hoodPeak = local(0.8, 0, 0);
      landBuilder.prism(
        hoodC[0],
        hoodC[2],
        groundY + 21.8,
        groundY + 25.4,
        2.05,
        1.65,
        8,
        {
          tile: "castle",
          top: false,
          uRep: 2,
          vRep: 1,
        }
      ); // the hood
      landBuilder.prism(
        hoodPeak[0],
        hoodPeak[2],
        groundY + 25.4,
        groundY + 27.8,
        1.65,
        0.12,
        8,
        {
          tile: "castle",
          uRep: 2,
          vRep: 1,
        }
      ); // its peak, leaning forward
      {
        const faceC = local(0.45 + 1.9, 0, groundY + 23.5),
          halfW = 0.95,
          facePt = (across: number, y: number) => [
            faceC[0] + side[0] * across,
            faceC[1] + y,
            faceC[2] + side[1] * across,
          ];
        landBuilder.patch(
          facePt(-halfW, -1.1),
          facePt(halfW, -1.1),
          facePt(halfW * 0.8, 1.2),
          facePt(-halfW * 0.8, 1.2),
          {
            tile: "iron",
            nu: 1,
            nv: 1,
            uRep: 0.5,
            vRep: 0.5,
            want: [facing[0], 0, facing[1]],
            hint: { k: 0.3 },
          }
        );
      }
      // the raised arm (a long block from the shoulder to the fist), its sleeve falling back from it
      const shoulder = local(0, 2.6, groundY + 21.0),
        hand = local(0.3, 4.4, groundY + 29.4),
        arm = [
          hand[0] - shoulder[0],
          hand[1] - shoulder[1],
          hand[2] - shoulder[2],
        ];
      const armLen = Math.hypot(...arm),
        rot = [
          0,
          Math.atan2(-arm[2], arm[0]),
          -Math.atan2(Math.hypot(arm[0], arm[2]), arm[1]),
        ];
      rbox(
        landBuilder,
        lerp3(shoulder, hand, 0.5),
        [0.62, armLen / 2, 0.62],
        rot,
        {
          tile: "castle",
        }
      );
      rbox(
        landBuilder,
        lerp3(shoulder, hand, 0.24),
        [1.05, armLen * 0.24, 1.05],
        rot,
        {
          tile: "castle",
        }
      );
      // the other arm across its breast
      rbox(
        landBuilder,
        local(3.4, -0.3, groundY + 17.2),
        [1.9, 0.6, 0.6],
        [0, Math.atan2(-side[1], side[0]), 0.25],
        { tile: "castle" }
      );
      // the fist and the iron fire basket in it, burning
      landBuilder.prism(
        hand[0],
        hand[2],
        hand[1] - 0.5,
        hand[1] + 0.3,
        0.55,
        0.7,
        6,
        {
          tile: "castle",
        }
      );
      landBuilder.prism(
        hand[0],
        hand[2],
        hand[1] + 0.3,
        hand[1] + 1.9,
        0.9,
        2.0,
        8,
        {
          tile: "iron",
          top: false,
          uRep: 3,
          vRep: 1,
        }
      );
      landBuilder.prism(
        hand[0],
        hand[2],
        hand[1] + 1.2,
        hand[1] + 1.3,
        1.6,
        1.6,
        8,
        {
          tile: "iron",
          top: true,
          uRep: 3,
          vRep: 0.1,
        }
      ); // the coals' grate
      fireBuilder.cards(hand[0], hand[1] + 1.25, hand[2], 3.8, 5.2, "fire", {
        n: 3,
        hint: {},
      });
      lantern = [hand[0], hand[1] + 3.0, hand[2]];
      lights.push({
        p: lantern,
        col: new THREE.Color("#ff9a40"),
        k: 1.8,
        r: 28,
      });
      house(
        landBuilder,
        bearer.x - 14,
        bearer.z + 8,
        6,
        5,
        3.6,
        H(bearer.x - 14, bearer.z + 8),
        "roofRed",
        rand,
        [0, 0, -1]
      );
    }
    return { lantern };
  };
  const { lantern } = lanternBearer();
  const farms = () => {
    // --- farm country east: farmsteads with lit windows; windmills (their sails turn) ---
    for (const [x, z] of FARMS) {
      const groundY = H(x, z);
      house(
        landBuilder,
        x,
        z,
        7,
        5.5,
        4.2,
        groundY,
        pick(rand, ["roofRed", "roof", "roofPlum"]),
        rand,
        [-1, 0, 0]
      );
      const barnX = x + 2,
        barnZ = z + 9,
        barnY = H(barnX, barnZ);
      landBuilder.box(
        barnX - 5,
        barnY - 2.5,
        barnZ - 3,
        barnX + 5,
        barnY + 4.5,
        barnZ + 3,
        {
          tiles: { side: "planks", top: "roof" },
          scale: 3,
          skip: ["top"],
        }
      );
      gable(
        landBuilder,
        barnX - 5,
        barnZ - 3,
        barnX + 5,
        barnZ + 3,
        barnY + 4.5,
        3.4,
        "hay",
        true,
        "planks"
      );
      lights.push({
        p: [x - 4.5, groundY + 2, z],
        col: new THREE.Color("#ffb060"),
        k: 1.1,
        r: 10,
      });
    }
    const mills = MILLS.map(([x, z]) => {
      const groundY = H(x, z) - 0.5;
      landBuilder.prism(x, z, groundY - 2, groundY + 13, 3.2, 2.3, 8, {
        tile: "plaster",
        top: false,
        uRep: 4,
        vRep: 3,
      });
      landBuilder.prism(x, z, groundY + 13, groundY + 17, 2.9, 0, 8, {
        tile: "roof",
        uRep: 4,
        vRep: 2,
      });
      windowOn(landBuilder, x - 2.75, groundY + 8, z, [-1, 0, 0], 0.8, 1.1);
      return [x - 3.1, groundY + 13.5, z];
    });
    return { mills };
  };
  const { mills } = farms();
  const moor = () => {
    // --- the west moor: a ruined watchtower with a beacon fire; a ring of standing stones ---
    const watchTower = { g: H(WATCH.x, WATCH.z) - 0.5 };
    landBuilder.prism(
      WATCH.x,
      WATCH.z,
      watchTower.g - 3,
      watchTower.g + 18,
      5.6,
      5.0,
      10,
      {
        tile: "castle",
        scale: 3,
        top: false,
      }
    );
    landBuilder.prism(
      WATCH.x,
      WATCH.z,
      watchTower.g + 17.5,
      watchTower.g + 18.2,
      5.0,
      5.0,
      10,
      {
        tile: "castleTop",
      }
    );
    for (let i = 0; i < 10; i += 1) {
      if (i === 3 || i === 4) {
        continue; // a fallen stretch of the parapet
      }
      const angle = ((i + 0.5) / 10) * Math.PI * 2,
        px = WATCH.x + Math.cos(angle) * 4.6,
        pz = WATCH.z + Math.sin(angle) * 4.6;
      landBuilder.box(
        px - 0.8,
        watchTower.g + 18,
        pz - 0.8,
        px + 0.8,
        watchTower.g + 19.4 + (i % 3) * 0.9,
        pz + 0.8,
        { tiles: { side: "castle", top: "castleTop" }, scale: 3 }
      );
    }
    for (let i = 0; i < 6; i += 1) {
      const angle = 0.4 + rand() * 1.4,
        dist = 7 + rand() * 5;
      spire(
        landBuilder,
        WATCH.x + Math.cos(angle) * dist,
        WATCH.z + Math.sin(angle) * dist,
        watchTower.g - 1,
        watchTower.g + 0.8 + rand() * 1.4,
        1.2 + rand(),
        0.6,
        rand,
        "castle"
      );
    }
    fireBuilder.cards(WATCH.x, watchTower.g + 18.2, WATCH.z, 4.2, 5.2, "fire", {
      n: 3,
      hint: {},
    });
    lights.push({
      p: [WATCH.x, watchTower.g + 21, WATCH.z],
      col: new THREE.Color("#ff8a3a"),
      k: 1.8,
      r: 22,
    });
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI * 2 + 0.2,
        x = STONES.x + Math.cos(angle) * 11,
        z = STONES.z + Math.sin(angle) * 11,
        groundY = H(x, z);
      rbox(
        landBuilder,
        [x, groundY + 1.6, z],
        [0.8, 2.9 + (i % 3) * 0.5, 0.5],
        [0.06 * (i % 2 ? 1 : -1), -angle, 0.05],
        { tile: "stone" }
      );
    }
    rbox(
      landBuilder,
      [STONES.x, H(STONES.x, STONES.z) + 0.5, STONES.z],
      [1.8, 0.8, 1.0],
      [0, 0.3, 0],
      { tile: "stone" }
    );
    lights.push({
      p: [STONES.x, H(STONES.x, STONES.z) + 2, STONES.z],
      col: new THREE.Color("#6ae8d0"),
      k: 1.5,
      r: 16,
    });
    return { wt: watchTower };
  };
  const { wt: watchTower } = moor();
  const duskBase = () => {
    // --- Duskmourne: a castle on a rock spire to the north-east, a violet beacon burning on its tallest tower ---
    const spireBase = { g: H(DUSK.x, DUSK.z) - 4 };
    spire(landBuilder, DUSK.x, DUSK.z, spireBase.g, DUSK.top, 44, 30, rand);
    const { x, z } = DUSK,
      y = DUSK.top;
    landBuilder.prism(x, z, y - 1, y + 14, 25, 25, 10, {
      tile: "castle",
      scale: 4,
      uRep: 20,
      vRep: 4,
    });
    for (let i = 0; i < 20; i += 1) {
      const a = ((i + 0.5) / 20) * Math.PI * 2;
      landBuilder.box(
        x + Math.cos(a) * 24 - 1,
        y + 14,
        z + Math.sin(a) * 24 - 1,
        x + Math.cos(a) * 24 + 1,
        y + 16.5,
        z + Math.sin(a) * 24 + 1,
        { tiles: { side: "castle", top: "castleTop" }, scale: 3 }
      );
    }
  };
  duskBase();
  const duskTowers = () => {
    const { x, z } = DUSK,
      y = DUSK.top;
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2 + 0.3,
        towerX = x + Math.cos(angle) * 24,
        towerZ = z + Math.sin(angle) * 24;
      tower(
        landBuilder,
        towerX,
        towerZ,
        y - 2,
        y + 30 + (i % 2) * 6,
        5,
        8,
        "castle",
        "roofTeal",
        12
      );
      for (const k of [0.4, 0.7]) {
        windowOn(
          landBuilder,
          towerX + Math.cos(angle) * 5.05,
          y + 30 * k,
          towerZ + Math.sin(angle) * 5.05,
          [Math.cos(angle), 0, Math.sin(angle)],
          1.2,
          2.2
        );
      }
    }
  };
  duskTowers();
  const duskKeep = () => {
    const { x, z } = DUSK,
      y = DUSK.top;
    landBuilder.box(x - 9, y - 1, z - 9, x + 9, y + 44, z + 9, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 4,
    });
    keepWindows(landBuilder, x, y, z);
    for (const [cx2, cz2] of [
      [-8, -8],
      [8, -8],
      [-8, 8],
      [8, 8],
    ]) {
      tower(
        landBuilder,
        x + cx2,
        z + cz2,
        y + 44,
        y + 52,
        2.4,
        6,
        "castle",
        "roofTeal",
        8
      );
    }
  };
  duskKeep();
  const duskBeacon = () => {
    const { x, z } = DUSK,
      y = DUSK.top;
    tower(landBuilder, x, z, y + 44, y + 66, 4.2, 8, "castle", null, 0); // the beacon tower: open on top, the violet fire in it
    for (let i = 0; i < 8; i += 1) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      landBuilder.box(
        x + Math.cos(a) * 4 - 0.7,
        y + 66,
        z + Math.sin(a) * 4 - 0.7,
        x + Math.cos(a) * 4 + 0.7,
        y + 68.5,
        z + Math.sin(a) * 4 + 0.7,
        { tiles: { side: "castle", top: "castleTop" }, scale: 3 }
      );
    }
    windowOn(landBuilder, x, y + 58, z + 4.3, [0, 0, 1], 1.4, 3);
    windowOn(landBuilder, x - 4.3, y + 58, z, [-1, 0, 0], 1.4, 3);
    windowOn(landBuilder, x, y + 58, z - 4.3, [0, 0, -1], 1.4, 3);
    lights.push({
      p: [x, y + 20, z - 30],
      col: new THREE.Color("#c070ff"),
      k: 0.8,
      r: 40,
    });
  };
  duskBeacon();
  const falls = () => {
    // --- the Weeping Falls, pouring off the scarp into a tarn at the head of the gorge's valley ---
    for (let i = 0; i < 8; i += 1) {
      const a0 = Math.PI * (0.12 + i * 0.095),
        a1 = a0 + Math.PI * 0.095,
        radius = 26,
        wob = (k: number) => 2 * Math.sin(k * 3.1);
      const scarpPt = (a: number, y: number) => [
        FALLS.x + Math.cos(a) * (radius + wob(a + y)),
        y,
        FALLS.z + 25 - Math.sin(a) * (radius + wob(a - y)),
      ];
      for (let j = 0; j < 4; j += 1) {
        const y0 = -2 + j * 28,
          y1 = y0 + 28;
        landBuilder.patch(
          scarpPt(a1, y0),
          scarpPt(a0, y0),
          scarpPt(a0, y1),
          scarpPt(a1, y1),
          {
            tile: j === 3 ? "rockGrass" : "rock",
            nu: 1,
            nv: 1,
            uRep: 3,
            vRep: j === 3 ? 1 : 3,
            want: [-Math.cos((a0 + a1) / 2), 0.1, Math.sin((a0 + a1) / 2)],
          }
        );
      }
    }
    const fallsMat = mat({
      map: atlas,
      tiled: true,
      mode: "unlit",
      color: "#f4fcff",
      intensity: 1.35,
      scroll: [0, 1.6],
      side: THREE.DoubleSide,
    });
    const sprayMat = mat({
      map: atlas,
      tiled: true,
      mode: "unlit",
      blend: "add",
      color: "#9ad8ff",
      intensity: 0.55,
      scroll: [0.02, 0.9],
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fallsBuilder = new Builder(),
      sprayBuilder = new Builder(),
      fallsZ = FALLS.z + 0.6;
    fallsBuilder.patch(
      [FALLS.x - 5, FALLS.foot, fallsZ],
      [FALLS.x + 5, FALLS.foot, fallsZ],
      [FALLS.x + 3.6, FALLS.top, fallsZ - 1.5],
      [FALLS.x - 3.6, FALLS.top, fallsZ - 1.5],
      { tile: "snow", nu: 1, nv: 8, uRep: 3, vRep: 10, want: [0, 0, 1] }
    );
    sprayBuilder.patch(
      [FALLS.x - 10, FALLS.foot, fallsZ + 1],
      [FALLS.x + 10, FALLS.foot, fallsZ + 1],
      [FALLS.x + 5, FALLS.top - 6, fallsZ - 0.5],
      [FALLS.x - 5, FALLS.top - 6, fallsZ - 0.5],
      { tile: "water", nu: 1, nv: 6, uRep: 2, vRep: 9, want: [0, 0, 1] }
    );
    for (const [b, material] of [
      [fallsBuilder, fallsMat],
      [sprayBuilder, sprayMat],
    ] as const) {
      const mesh = new THREE.Mesh(b.geometry(), material);
      mesh.renderOrder = 2;
      group.add(mesh);
    }
    const mists: { m: MatMesh; ph: number }[] = [];
    for (let i = 0; i < 5; i += 1) {
      const mistBuilder = new Builder();
      mistBuilder.cards(0, 0, 0, 10, 8, "smoke", { n: 2, hint: {} });
      const mist = new THREE.Mesh(
        mistBuilder.geometry(),
        mat({
          map: atlas,
          tiled: true,
          mode: "unlit",
          blend: "add",
          color: "#bfe8ff",
          intensity: 0.5,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      mist.position.set(
        FALLS.x + (i - 2) * 3,
        FALLS.foot - 1,
        fallsZ + 3 + (i % 2) * 3
      );
      mist.renderOrder = 3;
      group.add(mist);
      mists.push({ m: mist, ph: i * 1.3 });
    }
    return { mists };
  };
  const { mists } = falls();
  const bakeMeshes = () => {
    // --- bake and make meshes ---
    const stub: Pick<World, "sunlit" | "H" | "boxes" | "rooms" | "lights"> = {
      sunlit: () => true,
      H: () => -1e9,
      boxes: [],
      rooms: [],
      lights,
    };
    const farMat = mat({ map: atlas, tiled: true, mode: "prelit" }),
      cardMat = mat({
        map: atlas,
        tiled: true,
        mode: "prelit",
        side: THREE.DoubleSide,
      });
    for (const [b, material] of [
      [landBuilder, farMat],
      [cardBuilder, cardMat],
    ] as const) {
      const mesh = new THREE.Mesh(
        b.geometry({ colors: bake(b, stub as World, LIGHT, SUN) }),
        material
      );
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    const water = new THREE.Mesh(
      waterBuilder.geometry({
        colors: new Float32Array(waterBuilder.positions.length).fill(0.95),
      }),
      level.meshes.water.material
    );
    water.renderOrder = 2;
    water.matrixAutoUpdate = false;
    group.add(water);
    const runeMesh = new THREE.Mesh(
      runes.geometry(),
      mat({
        map: atlas,
        tiled: true,
        mode: "unlit",
        color: "#6af4ff",
        intensity: 1.2,
      })
    );
    group.add(runeMesh);
    if (fireBuilder.positions.length) {
      const fire = new THREE.Mesh(fireBuilder.geometry(), level.fireMat);
      fire.renderOrder = 3;
      group.add(fire);
    }
  };
  bakeMeshes();
  const movers = () => {
    // --- things that move or glow ---
    const beacons = [
      {
        m: halo(group, [DUSK.x, DUSK.top + 69, DUSK.z], "#d070ff", 7, 0.55),
        base: 7,
        sp: 1.6,
      },
      {
        m: halo(group, [DUSK.x, DUSK.top + 68, DUSK.z], "#ffffff", 2.6, 0.7),
        base: 2.6,
        sp: 2.3,
      },
      {
        m: halo(
          group,
          [WATCH.x, watchTower.g + 21, WATCH.z],
          "#ff9a40",
          5,
          0.35
        ),
        base: 5,
        sp: 5,
      },
      { m: halo(group, lantern, "#ff8a30", 4.6, 0.36), base: 4.6, sp: 4.4 },
      {
        m: halo(
          group,
          [STONES.x, H(STONES.x, STONES.z) + 2.4, STONES.z],
          "#6ae8d0",
          2.6,
          0.4
        ),
        base: 2.6,
        sp: 1.1,
      },
      {
        m: halo(group, [104, H(104, 122) + 2.6, 122], "#6ae8d0", 1.8, 0.45),
        base: 1.8,
        sp: 1.4,
      },
      {
        m: halo(group, bladeAt(0, -2, 0.5), "#6af4ff", 7, 0.16),
        base: 7,
        sp: 0.8,
      },
    ];
    // windmill sails
    const sailGeo = (() => {
      const sailBuilder = new Builder();
      for (let k = 0; k < 4; k += 1) {
        const angle = (k * Math.PI) / 2,
          cosA = Math.cos(angle),
          sinA = Math.sin(angle),
          sailPt = (u: number, v: number) => [
            0,
            cosA * u - sinA * v,
            sinA * u + cosA * v,
          ];
        sailBuilder.patch(
          sailPt(0.6, -0.25),
          sailPt(9.5, -0.25),
          sailPt(9.5, 0.25),
          sailPt(0.6, 0.25),
          {
            tile: "wood",
            nu: 1,
            nv: 1,
            uRep: 3,
            vRep: 1,
            want: [-1, 0, 0],
          }
        );
        sailBuilder.patch(
          sailPt(2, 0.25),
          sailPt(9.2, 0.25),
          sailPt(9.2, 2.6),
          sailPt(2, 2.6),
          {
            tile: "sail",
            nu: 1,
            nv: 1,
            uRep: 1,
            vRep: 1,
            want: [-1, 0, 0],
          }
        );
      }
      return sailBuilder.geometry({
        colors: new Float32Array(sailBuilder.positions.length).fill(0.8),
      });
    })();
    const sailMat = mat({
      map: atlas,
      tiled: true,
      mode: "prelit",
      side: THREE.DoubleSide,
    });
    const sails = mills.map((pos, i) => {
      const sail = new THREE.Mesh(sailGeo, sailMat);
      sail.position.fromArray(pos);
      sail.rotation.x = i;
      group.add(sail);
      return sail;
    });
    // two ships with lanterns: one crossing the lake, one riding at anchor off the town
    const shipGeo = (() => {
      const hullBuilder = new Builder();
      hullBuilder.prism(0, 0, -1.2, 1.4, 2.2, 2.8, 8, {
        tile: "hull",
        top: true,
        capTile: "planks",
        uRep: 4,
        vRep: 1,
      });
      const hullGeo = hullBuilder.geometry();
      hullGeo.scale(3.2, 1, 1);
      const rigBuilder = new Builder();
      rigBuilder.box(-0.25, 1.4, -0.25, 0.25, 15, 0.25, { tile: "wood" });
      rigBuilder.patch(
        [0, 4, -3.6],
        [0, 4, 3.6],
        [0, 13.5, 3.0],
        [0, 13.5, -3.0],
        {
          tile: "sail",
          nu: 1,
          nv: 1,
          uRep: 1,
          vRep: 1,
        }
      );
      rigBuilder.box(-8.2, 1.4, -0.9, -5.5, 3.6, 0.9, {
        tiles: { side: "planks", top: "wood" },
      }); // the stern castle, a lantern on its rail
      rigBuilder.box(-9.0, 2.6, -0.3, -8.4, 3.4, 0.3, {
        tile: "lamp",
        hint: { mode: 2, k: 1.4 },
      });
      rigBuilder.patch(
        [0, 14.5, 0],
        [-3.5, 14.2, 0],
        [-3.5, 13.8, 0],
        [0, 13.6, 0],
        {
          tile: "banner",
          nu: 1,
          nv: 1,
          uRep: 1,
          vRep: 1,
        }
      );
      return [hullGeo, rigBuilder.geometry()];
    })();
    const shipMat = mat({
      map: atlas,
      tiled: true,
      mode: "lit",
      side: THREE.DoubleSide,
      amb: 0.35,
    });
    const ships = [
      { x: -260, z: 172, v: 1.6, yaw: 0 },
      { x: -124, z: farShore(-124) - 20, v: 0, yaw: 0.4 },
    ].map((ship) => {
      const g = new THREE.Group();
      for (const geo of shipGeo) {
        g.add(new THREE.Mesh(geo, shipMat));
      }
      g.scale.setScalar(1.2);
      halo(g, [-8.7, 3, 0], "#ffb060", 1.1, 0.6);
      group.add(g);
      return { ...ship, g };
    });
    return { beacons, sails, ships };
  };
  const { beacons, sails, ships } = movers();
  return {
    group,
    H,
    update(dt: number, t: number) {
      for (const beacon of beacons) {
        beacon.m.scale.setScalar(
          beacon.base *
            (0.9 +
              0.12 * Math.sin(t * beacon.sp) +
              0.05 * Math.sin(t * beacon.sp * 3.7))
        );
      }
      for (const sail of sails) {
        sail.rotation.x -= dt * 0.6;
      }
      for (const mist of mists) {
        const phase = (t * 0.35 + mist.ph) % 1;
        mist.m.scale.setScalar(0.7 + phase * 0.8);
        mist.m.position.y = FALLS.foot - 1 + phase * 5;
        mist.m.material.uniforms.uColor.value.setScalar(
          0.5 * Math.sin(phase * Math.PI)
        );
      }
      for (const ship of ships) {
        if (ship.v) {
          ship.x += ship.v * dt;
          if (ship.x > 330) {
            ship.x = -330;
          }
          ship.z = 172 + 10 * Math.sin(ship.x * 0.012);
          ship.yaw = -Math.atan2(10 * 0.012 * Math.cos(ship.x * 0.012), 1);
        }
        ship.g.position.set(
          ship.x,
          0.3 + Math.sin(t * 0.8 + ship.x) * 0.25,
          ship.z
        );
        ship.g.rotation.set(
          Math.sin(t * 0.7 + ship.x) * 0.04,
          ship.yaw,
          Math.sin(t * 0.9) * 0.05
        );
      }
    },
  };
}
const pick = <T>(rand: Rng, options: readonly T[]) =>
  options[Math.trunc(rand() * options.length)];
