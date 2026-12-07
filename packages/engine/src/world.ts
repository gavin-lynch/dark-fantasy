// The collision world: boxes, cylinders (and rings), spheres, and the terrain height field. The
// queries everything else uses — ground underfoot, pushing out of walls, ceilings, sun/shadow rays,
// camera clearance — plus STEP, the highest ledge you walk up without jumping.
import * as THREE from "three";
import { clamp } from "@df/core/math/vec3.ts";

export const STEP = 0.48;

/** a direction or point as plain x, y, z (a THREE.Vector3 is one) */
export interface Xyz {
  x: number;
  y: number;
  z: number;
}
/** a colour as plain r, g, b (a THREE.Color is one; so is a light read back from level.json) */
export interface Rgb {
  r: number;
  g: number;
  b: number;
}
/** a baked point light: a lantern, brazier, torch or candle */
export interface PointLight {
  p: number[];
  col: Rgb;
  k: number;
  r: number;
}
export interface RoomWindow {
  p: number[];
  n: number[];
}
export interface RoomDoor {
  center: number[];
  w: number;
  h: number;
  u: number[];
  out: number[];
  y0: number;
  /** the fade id of the wall it stands in */
  fade?: number;
  /** a doorway with no swinging door body */
  noPhys?: boolean;
}
/** one inner face of a round room: the camera is beyond it past distance d along n (x, z) */
export interface RoomPlane {
  f: string;
  n: number[];
  d: number;
}
/** an enterable room: its floor plan and height, the walls and roof that fade, its own light */
export interface Room {
  hi: number;
  name: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y0: number;
  y1: number;
  yaw: number;
  /** the fade id of each wall face (s, n, e, w) and the roof */
  ids: Record<string, number>;
  round?: { x: number; z: number; r: number };
  planes?: RoomPlane[];
  windows: RoomWindow[];
  doors: RoomDoor[];
  lights: PointLight[];
  amb: Rgb;
  outer: { x0: number; z0: number; x1: number; z1: number; top: number };
  w: number;
}
/** a turned box: centre, half extents, yaw (a physics collider only) */
export interface OrientedBox {
  c: [number, number, number];
  h: [number, number, number];
  yaw: number;
}
/** where the feet stand: the terrain, or the box or cylinder top under them */
export interface GroundHit {
  y: number;
  what: "terrain" | CollBox | CollCyl;
}
interface FootPos {
  x: number;
  z: number;
}

export interface CollBox {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  house?: unknown;
}
export interface CollCyl {
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
  ri: number;
  innerTop: number;
  house: unknown;
}
export interface CollSphere {
  x: number;
  y: number;
  z: number;
  r: number;
}
export interface WorldBoxOpts {
  solid?: boolean;
  cast?: boolean;
  house?: unknown;
}
export interface CylOpts {
  ri?: number;
  innerTop?: number;
  house?: unknown;
  cast?: boolean;
}

// push a standing cylinder out of one box it can't step onto; true if it was touching
function pushOutOfBox(
  box: CollBox,
  pos: FootPos,
  radius: number,
  feet: number,
  height: number,
  lim: number
): boolean {
  if (box.y1 <= lim || box.y0 >= feet + height) {
    return false;
  }
  const nearX = clamp(pos.x, box.x0, box.x1),
    nearZ = clamp(pos.z, box.z0, box.z1);
  const dx = pos.x - nearX,
    dz = pos.z - nearZ,
    dist = Math.hypot(dx, dz);
  if (dist >= radius) {
    return false;
  }
  if (dist > 1e-5) {
    pos.x = nearX + (dx / dist) * radius;
    pos.z = nearZ + (dz / dist) * radius;
    return true;
  }
  const depths = [
      pos.x - box.x0 + radius,
      box.x1 - pos.x + radius,
      pos.z - box.z0 + radius,
      box.z1 - pos.z + radius,
    ],
    minDepth = Math.min(...depths);
  if (minDepth === depths[0]) {
    pos.x = box.x0 - radius;
  } else if (minDepth === depths[1]) {
    pos.x = box.x1 + radius;
  } else if (minDepth === depths[2]) {
    pos.z = box.z0 - radius;
  } else {
    pos.z = box.z1 + radius;
  }
  return true;
}
// the same for a round pillar, or the inside of a ring
function pushOutOfCyl(
  cyl: CollCyl,
  pos: FootPos,
  radius: number,
  feet: number,
  height: number,
  lim: number
): boolean {
  if (cyl.y0 >= feet + height) {
    return false;
  }
  const dx = pos.x - cyl.x,
    dz = pos.z - cyl.z,
    dist = Math.hypot(dx, dz) || 1e-5;
  if (cyl.ri > 0 && dist < cyl.ri) {
    // inside a ring (the fountain basin): its inner wall
    if (cyl.y1 > lim && dist > cyl.ri - radius) {
      pos.x = cyl.x + (dx / dist) * (cyl.ri - radius);
      pos.z = cyl.z + (dz / dist) * (cyl.ri - radius);
      return true;
    }
    return false;
  }
  if (cyl.y1 <= lim) {
    return false;
  }
  if (dist < cyl.r + radius) {
    pos.x = cyl.x + (dx / dist) * (cyl.r + radius);
    pos.z = cyl.z + (dz / dist) * (cyl.r + radius);
    return true;
  }
  return false;
}
// does the ray from (px, py, pz) along (dx, dy, dz) pass through this box? (not if it starts inside: its own roof, say)
function rayHitsBox(
  box: CollBox,
  px: number,
  py: number,
  pz: number,
  dx: number,
  dy: number,
  dz: number
) {
  if (
    px > box.x0 - 0.01 &&
    px < box.x1 + 0.01 &&
    py > box.y0 - 0.01 &&
    py < box.y1 + 0.01 &&
    pz > box.z0 - 0.01 &&
    pz < box.z1 + 0.01
  ) {
    return false; // starts inside (its own roof, say)
  }
  let tNear = 0.02,
    tFar = 80;
  for (const [from, dir, lo, hi] of [
    [px, dx, box.x0, box.x1],
    [py, dy, box.y0, box.y1],
    [pz, dz, box.z0, box.z1],
  ]) {
    if (Math.abs(dir) < 1e-6) {
      if (from < lo || from > hi) {
        return false;
      }
      continue;
    }
    let tLo = (lo - from) / dir,
      tHi = (hi - from) / dir;
    if (tLo > tHi) {
      [tLo, tHi] = [tHi, tLo];
    }
    tNear = Math.max(tNear, tLo);
    tFar = Math.min(tFar, tHi);
    if (tNear > tFar) {
      break;
    }
  }
  return tNear <= tFar;
}
function rayHitsSphere(
  sphere: CollSphere,
  px: number,
  py: number,
  pz: number,
  dx: number,
  dy: number,
  dz: number
) {
  const ox = px - sphere.x,
    oy = py - sphere.y,
    oz = pz - sphere.z,
    halfB = ox * dx + oy * dy + oz * dz,
    cTerm = ox * ox + oy * oy + oz * oz - sphere.r * sphere.r;
  const disc = halfB * halfB - cTerm;
  return disc > 0 && -halfB + Math.sqrt(disc) > 0.05 && cTerm > 0;
}

export class World {
  boxes: CollBox[];
  casters: CollBox[];
  cell: number;
  cylinders: CollCyl[];
  heights: Float32Array;
  lights: PointLight[];
  n: number;
  orientedBoxes: OrientedBox[];
  rooms: Room[];
  spheres: CollSphere[];
  originX: number;
  originZ: number;
  /** the sun's direction, for shadow queries (the game's sky decides it) */
  sunDir: Xyz;
  /** the water's rest height (the game's WATER_Y); the wave functions take it */
  waterY: number;

  constructor(sunDir: Xyz) {
    this.sunDir = sunDir;
    this.waterY = 0;
    this.boxes = [];
    this.cylinders = [];
    this.casters = [];
    this.spheres = [];
    this.rooms = [];
    this.lights = [];
    this.orientedBoxes = []; // obbs: turned boxes { c, h, yaw } (colliders only)
    this.originX = -72;
    this.originZ = -120;
    this.cell = 2;
    this.n = 92;
    this.heights = new Float32Array((this.n + 1) * (this.n + 1));
  }
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    { solid = true, cast = true, house: houseId = null }: WorldBoxOpts = {}
  ): CollBox {
    const collBox: CollBox = { x0, y0, z0, x1, y1, z1, house: houseId };
    if (solid) {
      this.boxes.push(collBox);
    }
    if (cast) {
      this.casters.push(collBox);
    }
    return collBox;
  }
  cyl(
    x: number,
    z: number,
    radius: number,
    y0: number,
    y1: number,
    opts: CylOpts = {}
  ): CollCyl {
    const cyl: CollCyl = {
      x,
      z,
      r: radius,
      y0,
      y1,
      ri: opts.ri ?? 0,
      innerTop: opts.innerTop ?? y0,
      house: opts.house ?? null,
    };
    this.cylinders.push(cyl);
    if (opts.cast !== false) {
      this.casters.push({
        x0: x - radius * 0.85,
        y0,
        z0: z - radius * 0.85,
        x1: x + radius * 0.85,
        y1,
        z1: z + radius * 0.85,
      });
    }
    return cyl;
  }
  sphere(x: number, y: number, z: number, r: number): void {
    this.spheres.push({ x, y, z, r });
  }

  // the height field (triangulated the same way the mesh is)
  hAt(i: number, j: number): number {
    const col = clamp(i, 0, this.n);
    const row = clamp(j, 0, this.n);
    return this.heights[row * (this.n + 1) + col];
  }
  H(x: number, z: number): number {
    const gridX = (x - this.originX) / this.cell,
      gridZ = (z - this.originZ) / this.cell;
    const i = clamp(Math.floor(gridX), 0, this.n - 1),
      j = clamp(Math.floor(gridZ), 0, this.n - 1);
    const u = clamp(gridX - i, 0, 1),
      v = clamp(gridZ - j, 0, 1);
    const h00 = this.hAt(i, j),
      h10 = this.hAt(i + 1, j),
      h01 = this.hAt(i, j + 1),
      h11 = this.hAt(i + 1, j + 1);
    return u + v >= 1
      ? h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11)
      : h00 + u * (h10 - h00) + v * (h01 - h00);
  }
  // uphill gradient of the height field
  grad(x: number, z: number): [number, number] {
    const eps = 0.2;
    return [
      (this.H(x + eps, z) - this.H(x - eps, z)) / (2 * eps),
      (this.H(x, z + eps) - this.H(x, z - eps)) / (2 * eps),
    ];
  }
  // the highest surface under a circle that the feet can stand on (no higher than feet + STEP)
  ground(x: number, z: number, feet: number, radius = 0.3): GroundHit {
    let groundY = this.H(x, z),
      what: GroundHit["what"] = "terrain";
    const lim = feet + STEP,
      inset = radius * 0.7;
    for (const b of this.boxes) {
      if (b.y1 > lim || b.y1 <= groundY) {
        continue;
      }
      if (
        x + inset > b.x0 &&
        x - inset < b.x1 &&
        z + inset > b.z0 &&
        z - inset < b.z1
      ) {
        groundY = b.y1;
        what = b;
      }
    }
    for (const cyl of this.cylinders) {
      const dist = Math.hypot(x - cyl.x, z - cyl.z);
      if (dist > cyl.r + inset) {
        continue;
      }
      if (cyl.ri > 0 && dist < cyl.ri - inset) {
        if (cyl.innerTop <= lim && cyl.innerTop > groundY) {
          groundY = cyl.innerTop;
          what = cyl;
        }
        continue;
      }
      if (cyl.y1 <= lim && cyl.y1 > groundY) {
        groundY = cyl.y1;
        what = cyl;
      }
    }
    return { y: groundY, what };
  }
  // push a standing cylinder (feet .. feet + ht, radius r) out of everything it can't step onto
  push(pos: FootPos, radius: number, feet: number, height: number): boolean {
    const lim = feet + STEP;
    let hit = false;
    for (const b of this.boxes) {
      if (pushOutOfBox(b, pos, radius, feet, height, lim)) {
        hit = true;
      }
    }
    for (const cyl of this.cylinders) {
      if (pushOutOfCyl(cyl, pos, radius, feet, height, lim)) {
        hit = true;
      }
    }
    return hit;
  }
  // the lowest thing overhead (for bumping your head)
  ceiling(
    x: number,
    z: number,
    radius: number,
    feet: number,
    _ht?: number
  ): number {
    let lowest = Number.POSITIVE_INFINITY;
    for (const b of this.boxes) {
      if (
        b.y0 > feet + 0.2 &&
        b.y0 < lowest &&
        x + radius > b.x0 &&
        x - radius < b.x1 &&
        z + radius > b.z0 &&
        z - radius < b.z1
      ) {
        lowest = b.y0;
      }
    }
    for (const cyl of this.cylinders) {
      if (
        cyl.y0 > feet + 0.2 &&
        cyl.y0 < lowest &&
        Math.hypot(x - cyl.x, z - cyl.z) < cyl.r + radius * 0.5
      ) {
        lowest = cyl.y0;
      }
    }
    return lowest;
  }
  // is the sun visible from p? (boxes, tree crowns, and the height field)
  sunlit(point: readonly number[], dir: Xyz = this.sunDir): boolean {
    const [px, py, pz] = point,
      [dx, dy, dz] = [dir.x, dir.y, dir.z];
    for (const b of this.casters) {
      if (rayHitsBox(b, px, py, pz, dx, dy, dz)) {
        return false;
      }
    }
    for (const sphere of this.spheres) {
      if (rayHitsSphere(sphere, px, py, pz, dx, dy, dz)) {
        return false;
      }
    }
    for (let t = 0.6; t < 90; t += 0.9) {
      const y = py + dy * t;
      if (y > 24) {
        break;
      }
      if (y < this.H(px + dx * t, pz + dz * t) - 0.05) {
        return false;
      }
    }
    return true;
  }
  // how far along a -> b before something solid (for the camera)
  clearance(
    from: THREE.Vector3Like,
    to: THREE.Vector3,
    pad = 0.25,
    ignore: unknown = null
  ): number {
    const dir = to.clone().sub(from),
      dist = dir.length();
    dir.normalize();
    const probe = new THREE.Vector3();
    for (let t = 0.3; t <= dist; t += 0.15) {
      probe.copy(from).addScaledVector(dir, t);
      if (probe.y < this.H(probe.x, probe.z) + pad) {
        return t - 0.15;
      }
      for (const box of this.boxes) {
        if (
          (ignore === null || box.house !== ignore) &&
          probe.x > box.x0 - pad &&
          probe.x < box.x1 + pad &&
          probe.y > box.y0 - pad &&
          probe.y < box.y1 + pad &&
          probe.z > box.z0 - pad &&
          probe.z < box.z1 + pad
        ) {
          return t - 0.15;
        }
      }
      for (const cyl of this.cylinders) {
        if (
          cyl.ri === 0 &&
          (ignore === null || cyl.house !== ignore) &&
          probe.y > cyl.y0 &&
          probe.y < cyl.y1 + pad &&
          Math.hypot(probe.x - cyl.x, probe.z - cyl.z) < cyl.r + pad
        ) {
          return t - 0.15;
        }
      }
    }
    return dist;
  }
}
