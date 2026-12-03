// The collision world: boxes, cylinders (and rings), spheres, and the terrain height field. The
// queries everything else uses — ground underfoot, pushing out of walls, ceilings, sun/shadow rays,
// camera clearance — plus STEP, the highest ledge you walk up without jumping.
import * as THREE from "three";

export const STEP = 0.48;

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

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
function pushOutOfBox(b, pos, r, feet, ht, lim) {
  if (b.y1 <= lim || b.y0 >= feet + ht) {
    return false;
  }
  const cx = clamp(pos.x, b.x0, b.x1),
    cz = clamp(pos.z, b.z0, b.z1);
  const dx = pos.x - cx,
    dz = pos.z - cz,
    d = Math.hypot(dx, dz);
  if (d >= r) {
    return false;
  }
  if (d > 1e-5) {
    pos.x = cx + (dx / d) * r;
    pos.z = cz + (dz / d) * r;
    return true;
  }
  const ex = [
      pos.x - b.x0 + r,
      b.x1 - pos.x + r,
      pos.z - b.z0 + r,
      b.z1 - pos.z + r,
    ],
    m = Math.min(...ex);
  if (m === ex[0]) {
    pos.x = b.x0 - r;
  } else if (m === ex[1]) {
    pos.x = b.x1 + r;
  } else if (m === ex[2]) {
    pos.z = b.z0 - r;
  } else {
    pos.z = b.z1 + r;
  }
  return true;
}
// the same for a round pillar, or the inside of a ring
function pushOutOfCyl(c, pos, r, feet, ht, lim) {
  if (c.y0 >= feet + ht) {
    return false;
  }
  const dx = pos.x - c.x,
    dz = pos.z - c.z,
    d = Math.hypot(dx, dz) || 1e-5;
  if (c.ri > 0 && d < c.ri) {
    // inside a ring (the fountain basin): its inner wall
    if (c.y1 > lim && d > c.ri - r) {
      pos.x = c.x + (dx / d) * (c.ri - r);
      pos.z = c.z + (dz / d) * (c.ri - r);
      return true;
    }
    return false;
  }
  if (c.y1 <= lim) {
    return false;
  }
  if (d < c.r + r) {
    pos.x = c.x + (dx / d) * (c.r + r);
    pos.z = c.z + (dz / d) * (c.r + r);
    return true;
  }
  return false;
}
// does the ray from (px, py, pz) along (dx, dy, dz) pass through this box? (not if it starts inside: its own roof, say)
function rayHitsBox(b, px, py, pz, dx, dy, dz) {
  if (
    px > b.x0 - 0.01 &&
    px < b.x1 + 0.01 &&
    py > b.y0 - 0.01 &&
    py < b.y1 + 0.01 &&
    pz > b.z0 - 0.01 &&
    pz < b.z1 + 0.01
  ) {
    return false; // starts inside (its own roof, say)
  }
  let t0 = 0.02,
    t1 = 80;
  for (const [o, d, lo, hi] of [
    [px, dx, b.x0, b.x1],
    [py, dy, b.y0, b.y1],
    [pz, dz, b.z0, b.z1],
  ]) {
    if (Math.abs(d) < 1e-6) {
      if (o < lo || o > hi) {
        return false;
      }
      continue;
    }
    let ta = (lo - o) / d,
      tb = (hi - o) / d;
    if (ta > tb) {
      [ta, tb] = [tb, ta];
    }
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) {
      break;
    }
  }
  return t0 <= t1;
}
function rayHitsSphere(s, px, py, pz, dx, dy, dz) {
  const ox = px - s.x,
    oy = py - s.y,
    oz = pz - s.z,
    bq = ox * dx + oy * dy + oz * dz,
    cq = ox * ox + oy * oy + oz * oz - s.r * s.r;
  const disc = bq * bq - cq;
  return disc > 0 && -bq + Math.sqrt(disc) > 0.05 && cq > 0;
}

export class World {
  boxes: CollBox[];
  casters: CollBox[];
  cell: number;
  cylinders: CollCyl[];
  heights: Float32Array;
  lights: Record<string, unknown>[];
  n: number;
  orientedBoxes: Record<string, unknown>[];
  rooms: Array<{
    x0?: number;
    x1?: number;
    z0?: number;
    z1?: number;
    y0?: number;
    y1?: number;
    round?: { x: number; z: number; r: number };
    doors?: Array<{ noPhys?: boolean; [key: string]: unknown }>;
    w?: number;
    inside?: unknown;
    name?: string;
    outer?: { x0: number; x1: number; z0: number; z1: number };
    planes?: Array<{
      n: number[];
      d: number;
      f: string;
    }>;
    ids?: {
      n?: number;
      roof?: number;
      s?: number;
      e?: number;
      w?: number;
      [key: string]: number | undefined;
    };
    amb?: { r: number; g: number; b: number };
    lights?: unknown[];
    windows?: unknown[];
    // allow extra game fields without using any
    [key: string]: unknown;
  }>;
  spheres: CollSphere[];
  originX: number;
  originZ: number;
  /** the sun's direction, for shadow queries (the game's sky decides it) */
  sunDir: { x: number; y: number; z: number };
  /** the water's rest height (the game's WATER_Y); the wave functions take it */
  waterY: number;

  constructor(sunDir: { x: number; y: number; z: number }) {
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
    x0,
    y0,
    z0,
    x1,
    y1,
    z1,
    { solid = true, cast = true, house: houseId = null }: WorldBoxOpts = {}
  ) {
    const b = { x0, y0, z0, x1, y1, z1, house: houseId };
    if (solid) {
      this.boxes.push(b);
    }
    if (cast) {
      this.casters.push(b);
    }
    return b;
  }
  cyl(x, z, r, y0, y1, o: CylOpts = {}) {
    const c = {
      x,
      z,
      r,
      y0,
      y1,
      ri: o.ri ?? 0,
      innerTop: o.innerTop ?? y0,
      house: o.house ?? null,
    };
    this.cylinders.push(c);
    if (o.cast !== false) {
      this.casters.push({
        x0: x - r * 0.85,
        y0,
        z0: z - r * 0.85,
        x1: x + r * 0.85,
        y1,
        z1: z + r * 0.85,
      });
    }
    return c;
  }
  sphere(x, y, z, r) {
    this.spheres.push({ x, y, z, r });
  }

  // the height field (triangulated the same way the mesh is)
  hAt(i, j) {
    const ii = clamp(i, 0, this.n);
    const jj = clamp(j, 0, this.n);
    return this.heights[jj * (this.n + 1) + ii];
  }
  H(x, z) {
    const fx = (x - this.originX) / this.cell,
      fz = (z - this.originZ) / this.cell;
    const i = clamp(Math.floor(fx), 0, this.n - 1),
      j = clamp(Math.floor(fz), 0, this.n - 1);
    const u = clamp(fx - i, 0, 1),
      v = clamp(fz - j, 0, 1);
    const h00 = this.hAt(i, j),
      h10 = this.hAt(i + 1, j),
      h01 = this.hAt(i, j + 1),
      h11 = this.hAt(i + 1, j + 1);
    return u + v >= 1
      ? h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11)
      : h00 + u * (h10 - h00) + v * (h01 - h00);
  }
  // uphill gradient of the height field
  grad(x, z) {
    const e = 0.2;
    return [
      (this.H(x + e, z) - this.H(x - e, z)) / (2 * e),
      (this.H(x, z + e) - this.H(x, z - e)) / (2 * e),
    ];
  }
  // the highest surface under a circle that the feet can stand on (no higher than feet + STEP)
  ground(x, z, feet, r = 0.3) {
    let g = this.H(x, z),
      what: string | CollBox | CollCyl = "terrain";
    const lim = feet + STEP,
      rr = r * 0.7;
    for (const b of this.boxes) {
      if (b.y1 > lim || b.y1 <= g) {
        continue;
      }
      if (x + rr > b.x0 && x - rr < b.x1 && z + rr > b.z0 && z - rr < b.z1) {
        g = b.y1;
        what = b;
      }
    }
    for (const c of this.cylinders) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d > c.r + rr) {
        continue;
      }
      if (c.ri > 0 && d < c.ri - rr) {
        if (c.innerTop <= lim && c.innerTop > g) {
          g = c.innerTop;
          what = c;
        }
        continue;
      }
      if (c.y1 <= lim && c.y1 > g) {
        g = c.y1;
        what = c;
      }
    }
    return { y: g, what };
  }
  // push a standing cylinder (feet .. feet + ht, radius r) out of everything it can't step onto
  push(pos, r, feet, ht) {
    const lim = feet + STEP;
    let hit = false;
    for (const b of this.boxes) {
      if (pushOutOfBox(b, pos, r, feet, ht, lim)) {
        hit = true;
      }
    }
    for (const c of this.cylinders) {
      if (pushOutOfCyl(c, pos, r, feet, ht, lim)) {
        hit = true;
      }
    }
    return hit;
  }
  // the lowest thing overhead (for bumping your head)
  ceiling(x, z, r, feet, _ht) {
    let c = Number.POSITIVE_INFINITY;
    for (const b of this.boxes) {
      if (
        b.y0 > feet + 0.2 &&
        b.y0 < c &&
        x + r > b.x0 &&
        x - r < b.x1 &&
        z + r > b.z0 &&
        z - r < b.z1
      ) {
        c = b.y0;
      }
    }
    for (const q of this.cylinders) {
      if (
        q.y0 > feet + 0.2 &&
        q.y0 < c &&
        Math.hypot(x - q.x, z - q.z) < q.r + r * 0.5
      ) {
        c = q.y0;
      }
    }
    return c;
  }
  // is the sun visible from p? (boxes, tree crowns, and the height field)
  sunlit(p, dir = this.sunDir) {
    const [px, py, pz] = p,
      [dx, dy, dz] = [dir.x, dir.y, dir.z];
    for (const b of this.casters) {
      if (rayHitsBox(b, px, py, pz, dx, dy, dz)) {
        return false;
      }
    }
    for (const s of this.spheres) {
      if (rayHitsSphere(s, px, py, pz, dx, dy, dz)) {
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
  clearance(a, b, pad = 0.25, ignore = null) {
    const d = b.clone().sub(a),
      L = d.length();
    d.normalize();
    const p = new THREE.Vector3();
    for (let t = 0.3; t <= L; t += 0.15) {
      p.copy(a).addScaledVector(d, t);
      if (p.y < this.H(p.x, p.z) + pad) {
        return t - 0.15;
      }
      for (const q of this.boxes) {
        if (
          (ignore === null || q.house !== ignore) &&
          p.x > q.x0 - pad &&
          p.x < q.x1 + pad &&
          p.y > q.y0 - pad &&
          p.y < q.y1 + pad &&
          p.z > q.z0 - pad &&
          p.z < q.z1 + pad
        ) {
          return t - 0.15;
        }
      }
      for (const q of this.cylinders) {
        if (
          q.ri === 0 &&
          (ignore === null || q.house !== ignore) &&
          p.y > q.y0 &&
          p.y < q.y1 + pad &&
          Math.hypot(p.x - q.x, p.z - q.z) < q.r + pad
        ) {
          return t - 0.15;
        }
      }
    }
    return L;
  }
}
