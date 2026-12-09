// The far lands' building pieces, low enough in detail for a backdrop: pitched roofs, lit windows,
// little houses, round towers and spires, glowing halos, and the ring tiles the ground is laid in.
import * as THREE from "three";
import type { Builder } from "@df/render/mesh/builder.ts";
import { mat } from "@df/render/material/material.ts";
import type { Rng } from "@df/core/math/random.ts";
import { lerp } from "@df/core/math/scalar.ts";
import { bedK } from "../hollowmere/terrain.ts";
import { farmland, forest, outside, VALLEY_X, VALLEY_Z } from "./heights.ts";
import { ringAngle } from "@df/core/math/ring.ts";

// ---------- building pieces ----------
// a pitched roof over x0..x1, z0..z1 from height y, the ridge rh above it, running along x (or along z)
export function farGable(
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
// a far window, lit brighter than the village's GLOW so it carries through the fog
const FAR_GLOW = { mode: 2, k: 1.15 };
// a lit window on the face of a box
export function windowOn(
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
      hint: FAR_GLOW,
    }
  );
}
// a little house: walls, a pitched roof, lit windows on the side that faces the valley
export function farHouse(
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
  farGable(builder, x0, z0, x1, z1, y1, hgt * 0.55, roof, width > depth);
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
export function tower(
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
export function spire(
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
      rad = lerp(r0, r1, t ** 0.7),
      y = lerp(y0, y1, t);
    pts.push(
      Array.from({ length: n }, (_, i) => {
        const angle = ringAngle(i, n, 0, j * 0.3),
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
export function halo(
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
export function ringPoint(
  dist: number,
  bearing: number,
  bearings: number,
  H: (x: number, z: number) => number
) {
  const angle = ringAngle(bearing, bearings),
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
export function groundQuad(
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
export function keepWindows(builder: Builder, x: number, y: number, z: number) {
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
