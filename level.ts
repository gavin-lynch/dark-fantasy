// Hollowmere and Blackspire Keep: the playing area. Built the way PS1 levels were: quads that each pick one tile
// of a shared texture page, light baked into the vertex colours (moon, night sky, shadows, lantern and fire
// light, a little ambient occlusion), and a collision world of boxes, cylinders and a height field.
// biome-ignore lint/style/noExcessiveClassesPerFile: pre-existing game code; clean up incrementally
import * as THREE from "three";
import { mat, rng } from "./ps1.ts";
import { tileUV, makeAtlas, makeSky, SKY_EL0, SKY_EL1 } from "./textures.ts";
import { wizardTower } from "./tower.ts";

// ---------- light ----------
// Endless dusk, kept bright: a big silver moon to the north-west, over the keep's left shoulder; a strong
// blue sky light; a peach afterglow filling in from the south so faces turned from the moon still
// read clearly; warm lantern and fire light on top. (SUN is the moon.)
export const SUN = new THREE.Vector3(-0.5, 0.62, -0.6).normalize();
export const LIGHT = {
  sun: new THREE.Color("#eef0ff"),
  sunK: 1.05,
  sky: new THREE.Color("#88a6e6"),
  skyK: 1.08,
  fillDir: new THREE.Vector3(0.45, 0.4, 0.8).normalize(),
  fill: new THREE.Color("#f4a88c"),
  fillK: 0.42,
  bounce: new THREE.Color("#7a6a7a"),
  bounceK: 0.2,
};
// dawn, once the bells ring again: a low sun in the east, a clear blue sky light, a warm fill
export const DAWN_SUN = new THREE.Vector3(0.78, 0.3, 0.32).normalize();
export const DAWN = {
  sun: new THREE.Color("#ffd49a"),
  sunK: 1.05,
  sky: new THREE.Color("#a8c4f4"),
  skyK: 1.0,
  fill: new THREE.Color("#ffb48a"),
  fillK: 0.3,
};
export const WATER_Y = 0;
export const STEP = 0.48; // the highest ledge you walk up without jumping

// ---------- small vector helpers on [x, y, z] arrays ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp3 = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ---------- geometry builder ----------
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
const TU: any = {};
// biome-ignore lint/suspicious/noReturnAssign: pre-existing game code; clean up incrementally
const tileOf = (name) => (TU[name] ??= tileUV(name));

export class Builder {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  f: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  fadeId: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  h: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  n: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  p: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  t: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  uv: any;

  constructor() {
    this.p = [];
    this.n = [];
    this.uv = [];
    this.t = [];
    this.h = [];
    this.f = [];
    this.fadeId = 0;
  }
  get count() {
    return this.p.length / 3;
  }
  vert(p, n, uv, tile, hint) {
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.uv.push(uv[0], uv[1]);
    this.t.push(tile[0], tile[1], tile[2], tile[3]);
    this.h.push(hint.mode ?? 0, hint.k ?? 1);
    this.f.push(this.fadeId);
  }
  // a triangle facing `want` (swapped if it doesn't), flat normal unless normals are given
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  tri(a, b, c, ua, ub, uc, tileName, { want, hint = {}, ns }: any = {}) {
    let n = norm(cross(sub(b, a), sub(c, a)));
    if (want && dot(n, want) < 0) {
      // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
      [b, c] = [c, b];
      // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
      [ub, uc] = [uc, ub];
      if (ns) {
        ns = [ns[0], ns[2], ns[1]];
      }
      n = mul(n, -1);
    }
    const tile = tileOf(tileName);
    this.vert(a, ns ? ns[0] : n, ua, tile, hint);
    this.vert(b, ns ? ns[1] : n, ub, tile, hint);
    this.vert(c, ns ? ns[2] : n, uc, tile, hint);
  }
  // A quad A B C D (going round), cut into nu x nv cells.
  //  uv: 'param' (s * uRep, t * vRep), 'world' (dot with uDir / vDir over scale), 'cell' (0..1 in every cell)
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  patch(A, B, C, D, o: any = {}) {
    const ab = len(sub(B, A)),
      ad = len(sub(D, A)),
      cell = o.cell ?? 1.6,
      scale = o.scale ?? 2;
    const nu = o.nu ?? Math.max(1, Math.ceil(ab / cell - 0.01)),
      nv = o.nv ?? Math.max(1, Math.ceil(ad / cell - 0.01));
    const want = o.want ?? norm(cross(sub(B, A), sub(D, A)));
    const uDir = o.uDir ?? norm(sub(B, A)),
      vDir = o.vDir ?? norm(sub(D, A));
    const uRep = o.uRep ?? ab / scale,
      vRep = o.vRep ?? ad / scale;
    const P = (s, t) => lerp3(lerp3(A, B, s), lerp3(D, C, s), t);
    const UV = (q, s, t, cs, ct) =>
      o.uv === "world"
        ? [
            dot(q, uDir) / scale + (o.uOff ?? 0),
            dot(q, vDir) / scale + (o.vOff ?? 0),
          ]
        : // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          o.uv === "cell"
          ? [cs, ct]
          : [s * uRep + (o.uOff ?? 0), t * vRep + (o.vOff ?? 0)];
    for (let j = 0; j < nv; j += 1) {
      for (let i = 0; i < nu; i += 1) {
        const s0 = i / nu,
          s1 = (i + 1) / nu,
          t0 = j / nv,
          t1 = (j + 1) / nv;
        const name = typeof o.tile === "function" ? o.tile(i, j) : o.tile;
        if (!name) {
          continue;
        }
        const p00 = P(s0, t0),
          p10 = P(s1, t0),
          p11 = P(s1, t1),
          p01 = P(s0, t1);
        const u00 = UV(p00, s0, t0, 0, 0),
          u10 = UV(p10, s1, t0, 1, 0),
          u11 = UV(p11, s1, t1, 1, 1),
          u01 = UV(p01, s0, t1, 0, 1);
        const hint = o.hint ?? {};
        this.tri(p00, p10, p11, u00, u10, u11, name, { want, hint });
        this.tri(p00, p11, p01, u00, u11, u01, name, { want, hint });
      }
    }
  }
  // axis-aligned box; o.tile or o.tiles {top, bottom, side, n, s, e, w}; o.skip: faces to leave out
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  box(x0, y0, z0, x1, y1, z1, o: any = {}) {
    const F = {
      top: [[x0, y1, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0],
      bottom: [[x0, y0, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0],
      s: [[x0, y0, z1], [1, 0, 0], [0, 1, 0], x1 - x0, y1 - y0],
      n: [[x1, y0, z0], [-1, 0, 0], [0, 1, 0], x1 - x0, y1 - y0],
      e: [[x1, y0, z1], [0, 0, -1], [0, 1, 0], z1 - z0, y1 - y0],
      w: [[x0, y0, z0], [0, 0, 1], [0, 1, 0], z1 - z0, y1 - y0],
    };
    for (const [f, [org, u, v, w, h]] of Object.entries(F)) {
      if (o.skip?.includes(f)) {
        continue;
      }
      const tile = o.tiles
        ? (o.tiles[f] ??
          (f === "top" || f === "bottom" ? o.tiles.top : o.tiles.side) ??
          o.tile)
        : o.tile;
      if (!tile) {
        continue;
      }
      const A = org,
        B = add(org, mul(u, w)),
        C = add(B, mul(v, h)),
        D = add(org, mul(v, h));
      this.patch(A, B, C, D, {
        tile,
        uv: o.uv ?? "world",
        uDir: u,
        vDir: v,
        scale: o.scale ?? 2,
        cell: o.cell ?? 1.6,
        hint: o.hint,
        want: cross(u, v),
      });
    }
  }
  // n-sided prism or frustum around a vertical axis
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  prism(cx, cz, y0, y1, r0, r1, n, o: any = {}) {
    const a0 = o.a0 ?? 0,
      scale = o.scale ?? 2,
      per = (2 * Math.PI * Math.max(r0, r1)) / scale;
    const uRep = o.uRep ?? Math.max(1, Math.round(per));
    const vRep = o.vRep ?? (y1 - y0) / scale;
    for (let k = 0; k < n; k += 1) {
      const a = a0 + (k / n) * Math.PI * 2,
        b = a0 + ((k + 1) / n) * Math.PI * 2;
      const B0 = [cx + Math.cos(a) * r0, y0, cz + Math.sin(a) * r0],
        A0 = [cx + Math.cos(b) * r0, y0, cz + Math.sin(b) * r0];
      const B1 = [cx + Math.cos(a) * r1, y1, cz + Math.sin(a) * r1],
        A1 = [cx + Math.cos(b) * r1, y1, cz + Math.sin(b) * r1];
      const mid = (a + b) / 2,
        out = [
          Math.cos(mid),
          ((r0 - r1) / Math.max(0.01, y1 - y0)) * 0.5,
          Math.sin(mid),
        ];
      const side = typeof o.tile === "function" ? o.tile(k) : o.tile;
      if (!side) {
        continue;
      }
      if (r1 <= 0.001) {
        this.tri(
          A0,
          B0,
          B1,
          [(1 - (k + 1) / n) * uRep, 0],
          [(1 - k / n) * uRep, 0],
          [(1 - (k + 0.5) / n) * uRep, vRep],
          side,
          { want: out, hint: o.hint }
        );
        continue;
      }
      this.patch(A0, B0, B1, A1, {
        tile: side,
        nu: 1,
        nv: o.nv ?? 1,
        uRep: uRep / n,
        vRep,
        uOff: (1 - (k + 1) / n) * uRep,
        want: out,
        hint: o.hint,
      });
    }
    const cap = (y, r, up) => {
      if (r <= 0.001) {
        return;
      }
      for (let k = 0; k < n; k += 1) {
        const a = a0 + (k / n) * Math.PI * 2,
          b = a0 + ((k + 1) / n) * Math.PI * 2;
        const P = (t) => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r],
          uvf = (p) => [p[0] / scale, -p[2] / scale];
        const c = [cx, y, cz],
          pa = P(a),
          pb = P(b);
        this.tri(c, pa, pb, uvf(c), uvf(pa), uvf(pb), o.capTile ?? o.tile, {
          want: [0, up ? 1 : -1, 0],
          hint: o.hint,
        });
      }
    };
    if (o.top !== false) {
      cap(y1, r1, true);
    }
    if (o.bottom) {
      cap(y0, r0, false);
    }
  }
  // crossed cut-out cards (trees, bushes): n vertical quads through one axis
  cards(
    cx,
    y0,
    cz,
    w,
    h,
    tile,
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    { n = 3, a0 = 0, hint = { mode: 1 } }: any = {}
  ) {
    for (let k = 0; k < n; k += 1) {
      const a = a0 + (k / n) * Math.PI,
        dx = (Math.cos(a) * w) / 2,
        dz = (Math.sin(a) * w) / 2;
      const A = [cx - dx, y0, cz - dz],
        B = [cx + dx, y0, cz + dz];
      this.patch(A, B, add(B, [0, h, 0]), add(A, [0, h, 0]), {
        tile,
        nu: 1,
        nv: 1,
        uRep: 1,
        vRep: 1,
        hint,
      });
    }
  }
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  geometry({ colors }: any = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("tile", new THREE.Float32BufferAttribute(this.t, 4));
    g.setAttribute("fade", new THREE.Float32BufferAttribute(this.f, 1));
    if (colors) {
      g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    }
    g.computeBoundingSphere();
    return g;
  }
}

// ---------- the collision world ----------
export class World {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  boxes: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  casters: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  cell: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  cyls: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  hts: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  lights: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  n: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  obbs: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  rooms: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  spheres: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  tx0: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  tz0: any;

  constructor() {
    this.boxes = [];
    this.cyls = [];
    this.casters = [];
    this.spheres = [];
    this.rooms = [];
    this.lights = [];
    this.obbs = []; // obbs: turned boxes { c, h, yaw } (colliders only)
    this.tx0 = -72;
    this.tz0 = -120;
    this.cell = 2;
    this.n = 92;
    this.hts = new Float32Array((this.n + 1) * (this.n + 1));
  }
  box(
    x0,
    y0,
    z0,
    x1,
    y1,
    z1,
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
    { solid = true, cast = true, house = null }: any = {}
  ) {
    const b = { x0, y0, z0, x1, y1, z1, house };
    if (solid) {
      this.boxes.push(b);
    }
    if (cast) {
      this.casters.push(b);
    }
    return b;
  }
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  cyl(x, z, r, y0, y1, o: any = {}) {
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
    this.cyls.push(c);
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
    // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
    i = clamp(i, 0, this.n);
    // biome-ignore lint/style/noParameterAssign: pre-existing game code; clean up incrementally
    j = clamp(j, 0, this.n);
    return this.hts[j * (this.n + 1) + i];
  }
  H(x, z) {
    const fx = (x - this.tx0) / this.cell,
      fz = (z - this.tz0) / this.cell;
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
      what = "terrain";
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
    for (const c of this.cyls) {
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
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  push(pos, r, feet, ht) {
    const lim = feet + STEP;
    let hit = false;
    for (const b of this.boxes) {
      if (b.y1 <= lim || b.y0 >= feet + ht) {
        continue;
      }
      const cx = clamp(pos.x, b.x0, b.x1),
        cz = clamp(pos.z, b.z0, b.z1);
      const dx = pos.x - cx,
        dz = pos.z - cz,
        d = Math.hypot(dx, dz);
      if (d >= r) {
        continue;
      }
      hit = true;
      if (d > 1e-5) {
        pos.x = cx + (dx / d) * r;
        pos.z = cz + (dz / d) * r;
      } else {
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
      }
    }
    for (const c of this.cyls) {
      if (c.y0 >= feet + ht) {
        continue;
      }
      const dx = pos.x - c.x,
        dz = pos.z - c.z,
        d = Math.hypot(dx, dz) || 1e-5;
      if (c.ri > 0 && d < c.ri) {
        // inside a ring (the fountain basin): its inner wall
        if (c.y1 > lim && d > c.ri - r) {
          hit = true;
          pos.x = c.x + (dx / d) * (c.ri - r);
          pos.z = c.z + (dz / d) * (c.ri - r);
        }
        continue;
      }
      if (c.y1 <= lim) {
        continue;
      }
      if (d < c.r + r) {
        hit = true;
        pos.x = c.x + (dx / d) * (c.r + r);
        pos.z = c.z + (dz / d) * (c.r + r);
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
    for (const q of this.cyls) {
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
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  sunlit(p, dir = SUN) {
    const [px, py, pz] = p,
      [dx, dy, dz] = [dir.x, dir.y, dir.z];
    for (const b of this.casters) {
      if (
        px > b.x0 - 0.01 &&
        px < b.x1 + 0.01 &&
        py > b.y0 - 0.01 &&
        py < b.y1 + 0.01 &&
        pz > b.z0 - 0.01 &&
        pz < b.z1 + 0.01
      ) {
        continue; // starts inside (its own roof, say)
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
            t0 = 1;
            t1 = 0;
            break;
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
      if (t0 <= t1) {
        return false;
      }
    }
    for (const s of this.spheres) {
      const ox = px - s.x,
        oy = py - s.y,
        oz = pz - s.z,
        bq = ox * dx + oy * dy + oz * dz,
        cq = ox * ox + oy * oy + oz * oz - s.r * s.r;
      const disc = bq * bq - cq;
      if (disc > 0 && -bq + Math.sqrt(disc) > 0.05 && cq > 0) {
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
      for (const q of this.cyls) {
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

// ---------- the land ----------
// Hollowmere sits on the north shore of a black mere. Behind it the hill rises to Blackspire Keep, 12 m up: the
// Grand Stair climbs straight up its face from behind the bakery to the keep's south gate, three wide flights
// between stone balustrades, with brazier pillars on the landings, and green shoulders of hill rolling up
// either side of it. West of the keep a gorge splits the hills; the
// keep road climbs gently from the village past the graveyard and up the bluff beyond the gorge, then crosses
// the great bridge straight into the keep's west gate.
export const CY = 12; // the hilltop the keep stands on
// [x, z, height]; null = the ground's own height there
const ROAD = [
  [-12.5, -14.6, 1.0],
  [-19.5, -14.8, null],
  [-26, -17, null],
  [-34, -18.5, null],
  [-44, -19.5, null],
  [-54, -22, null],
  [-60, -30, null],
  [-62, -45, null],
  [-61, -62, null],
  [-58.5, -84, CY],
  [-56, -93.5, CY],
  [-53.2, -96, CY],
];
// the Grand Stair: three flights of twelve steps and two landings, 8 m wide, centred on the keep's gate
export const STAIR = {
  hw: 4.0,
  z0: -27,
  steps: 12,
  run: 0.55,
  rise: (CY - 1) / 36,
  land: 3.2,
};
const FLIGHTS = (() => {
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const f = [];
  let z = STAIR.z0,
    y = 1.0;
  for (let i = 0; i < 3; i += 1) {
    const z1 = z - STAIR.steps * STAIR.run,
      y1 = y + STAIR.steps * STAIR.rise;
    f.push({ z0: z, z1, y0: y, y1 });
    z = z1 - (i < 2 ? STAIR.land : 0);
    y = y1;
  }
  return f;
})();
const STAIR_TOP = FLIGHTS[2].z1;
// the stair's line: a ramp under each flight, level on the landings
function stairY(z) {
  if (z >= FLIGHTS[0].z0) {
    return 1.0;
  }
  for (let i = 0; i < 3; i += 1) {
    const F = FLIGHTS[i];
    if (z >= F.z1) {
      return F.y0 + ((F.y1 - F.y0) * (F.z0 - z)) / (F.z0 - F.z1);
    }
    if (i < 2 && z >= FLIGHTS[i + 1].z0) {
      return F.y1;
    }
  }
  return CY;
}
const HILL_W = 24;
// the hill's face: the stair cut down the middle, rolling green shoulders either side, flat on top
function hillH(x, z) {
  if (z > -24) {
    return null;
  }
  if (z < STAIR_TOP - 0.6) {
    return CY;
  }
  const base = stairY(Math.min(z, -24.5)),
    ax = Math.abs(x);
  if (ax < STAIR.hw + 1.0) {
    return base - (z < -27.3 ? 0.6 : 0.3); // well under the steps, so the two never touch
  }
  const f = clamp((-24 - z) / (-24 - STAIR_TOP), 0, 1);
  return (
    base +
    2.4 *
      Math.sin(Math.PI * f) *
      (0.75 + 0.25 * Math.sin(x * 0.33 + z * 0.21)) *
      sm(STAIR.hw + 1.0, STAIR.hw + 7.5, ax)
  );
}
const inStair = (x, z) =>
  Math.abs(x) < STAIR.hw + 2.5 && z < -24.3 && z > STAIR_TOP - 1;
// the paved avenue from the square up to the stair foot, and the forecourt there: the ground itself, flat and flagged
// (raised paving laid over the jittered ground flickered against it once the vertices snap)
const paved = (x, z) => Math.abs(x) < 6.01 && z > -26.01 && z < -15.99;
// paths (mud), as polylines in x, z: just the look of the ground
const PATHS = [
  ROAD.map(([x, z]) => [x, z]),
  [
    [-5, -15],
    [-5, -27],
  ], // the alley up to the road gate
  [
    [1.8, 3],
    [1.9, 7],
    [2.0, 11],
  ], // the square to the jetty
  [
    [-23, -15.6],
    [-27, -11],
    [-30.5, -8],
    [-34, -7.5],
  ], // into the graveyard
  [
    [-34, -18.5],
    [-38, -22],
    [-40, -28],
  ], // down into the gorge
  [
    [15, -4],
    [19, -6],
    [21, -10],
    [21.8, -13],
  ], // stair top to the mill
  [
    [16, -1],
    [17, 3],
    [18, 7],
    [17, 10],
  ], // the terrace ramp down to the shore
  [
    [21.5, -10.5],
    [25.0, -5.0],
    [29.0, -1.0],
    [31.0, 1.2],
  ], // the mill to the Stargazer's bridge
];
function segDist(x, z, pl, f) {
  for (let i = 0; i < pl.length - 1; i += 1) {
    const [ax, az] = pl[i],
      [bx, bz] = pl[i + 1],
      vx = bx - ax,
      vz = bz - az;
    const t = clamp(
      ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz),
      0,
      1
    );
    f(Math.hypot(x - ax - vx * t, z - az - vz * t), i, t);
  }
}
function pathDist(x, z) {
  let best = 99;
  for (const pl of PATHS) {
    // biome-ignore lint/suspicious/noLoopFunc: pre-existing game code; clean up incrementally
    segDist(x, z, pl, (d) => {
      best = Math.min(best, d);
    });
  }
  return best;
}
const inPlaza = (x, z) =>
  x > -12.5 &&
  x < 10.5 &&
  z > -15.5 &&
  z < 6.5 &&
  !(x < -10.5 && z > 4.5) &&
  !(x > 8.5 && z > 4.5);
const inCourt = (x, z) => x > -21.5 && x < 21.5 && z > -105.5 && z < -68.5;
const onTerrace = (x, z) =>
  x > -29 && x < 29 && z > -66.5 && z < STAIR_TOP - 0.2;
const inGraves = (x, z) => x > -39.5 && x < -30 && z > -14.5 && z < -0.5;
const GORGE = (x) => sm(-48, -45, x) * (1 - sm(-34, -31, x));

// the shape of the valley before the road is cut into it
function natural(x, z) {
  let h = 1.0;
  h -= 3.6 * sm(11, 26, z) + 1.6 * sm(26, 42, z); // the shore, then the bed of the mere
  const coast = 1 - sm(10, 24, z);
  const raise = (target, m) => {
    if (m > 0) {
      h += Math.max(0, target - h) * m;
    }
  }; // lift toward a height, by a mask
  raise(4.1, sm(-15, -29, x) * (1 - sm(4, 14, z))); // the graveyard hill
  raise(4.0, sm(11.6, 13.6, x) * (1 - sm(2, 11, z)) * (1 - sm(-30, -38, z))); // the mill terrace (and its ramp down to the shore)
  raise(7.5, sm(-23, -33, z) * sm(31, 35, x)); // wooded ridge east of the crag
  // the hill under the keep: the switchback benches across its face, falling away at the sides; flat on top
  const hh = hillH(x, z);
  if (hh !== null) {
    raise(hh, 1 - sm(HILL_W, HILL_W + 8, Math.abs(x)));
  }
  raise(4.1 + (CY - 4.1) * sm(-20, -72, z), sm(-44, -50, x)); // the bluff west of the gorge, climbing gently north
  raise(22, sm(-64, -70, x) * coast); // cliffs at the west end
  raise(15, sm(40, 46, x) * (1 - sm(4, 16, z)) * coast); // cliffs east
  const gz = sm(-18, -26, z) * GORGE(x); // the gorge, opening into the valley by the graveyard
  raise(
    CY,
    (1 - sm(29, 34, Math.abs(x))) * sm(STAIR_TOP + 0.3, STAIR_TOP - 1.2, z)
  ); // the hilltop, out to the gorge's edge
  if (gz > 0) {
    h += (0.8 + 0.6 * Math.sin(z * 0.4) - h) * gz;
  }
  if (z > -6.01 && z < -1.99 && x < 13.99 && x > 7) {
    h = Math.min(h, 1.0); // the stair cut
  }
  if (inPlaza(x, z)) {
    h = 1.0;
  }
  if (inCourt(x, z) || onTerrace(x, z)) {
    h = CY;
  }
  return h;
}
const ROADY = ROAD.map(([x, z, y]) => y ?? natural(x, z));
// the road's own height where it runs (it cuts into slopes and runs on banks), and how much it holds the ground
function roadAt(x, z) {
  let best = 99,
    y = 0,
    b2 = 99,
    y2 = 0;
  segDist(x, z, ROAD, (d, i, t) => {
    if (d < best) {
      best = d;
      y = ROADY[i] + (ROADY[i + 1] - ROADY[i]) * t;
    }
  });
  void b2;
  void y2;
  return { y, w: 1 - sm(2.2, 4.6, best) };
}
function baseH(x, z) {
  let h = natural(x, z);
  const rd = roadAt(x, z);
  if (rd.w > 0 && !inPlaza(x, z)) {
    h += (rd.y - h) * rd.w;
  }
  return h;
}

// the lake bed's light falls off with depth, the same in the valley and beyond it, so there's no seam under the water
export const bedK = (h) => Math.max(0.62, Math.min(1, 1 - (-h - 2.5) * 0.14));
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function buildTerrain(B, W) {
  const N = W.n,
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    cell = W.cell,
    r = rng(5);
  for (let j = 0; j <= N; j += 1) {
    for (let i = 0; i <= N; i += 1) {
      const x = W.tx0 + i * cell,
        z = W.tz0 + j * cell;
      let h = paved(x, z) ? 1.0 : baseH(x, z);
      if (Math.abs(x) < 10.01 && z > -102.01 && z < -85.99) {
        h = CY - 0.5; // under the great hall's floor: well below it, so the two never touch
      }
      const flat =
        paved(x, z) ||
        inPlaza(x, z) ||
        pathDist(x, z) < 2.6 ||
        (z > -6.5 && z < -1.5 && x > 6 && x < 15) ||
        inCourt(x, z) ||
        onTerrace(x, z) ||
        inStair(x, z);
      if (!flat) {
        h += (r() - 0.5) * 0.22 * (h > 0.5 ? 1 : 0.5);
      }
      W.hts[j * (N + 1) + i] = h;
    }
  }
  const nAt = (i, j) =>
    norm([
      -(W.hAt(i + 1, j) - W.hAt(i - 1, j)) / (2 * cell),
      1,
      -(W.hAt(i, j + 1) - W.hAt(i, j - 1)) / (2 * cell),
    ]);
  const tr = rng(9);
  for (let j = 0; j < N; j += 1) {
    for (let i = 0; i < N; i += 1) {
      const x0 = W.tx0 + i * cell,
        z0 = W.tz0 + j * cell,
        x1 = x0 + cell,
        z1 = z0 + cell,
        cx = x0 + 1,
        cz = z0 + 1;
      const h00 = W.hAt(i, j),
        h10 = W.hAt(i + 1, j),
        h01 = W.hAt(i, j + 1),
        h11 = W.hAt(i + 1, j + 1);
      const hi = Math.max(h00, h10, h01, h11),
        lo = Math.min(h00, h10, h01, h11),
        hm = (h00 + h10 + h01 + h11) / 4;
      const steep = hi - lo > 1.5;
      const pd = pathDist(cx, cz),
        rv = tr();
      // biome-ignore lint/suspicious/noImplicitAnyLet: pre-existing game code; clean up incrementally
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      let tile;
      if (inCourt(cx, cz)) {
        tile = "cobble";
      } else if (
        paved(cx, cz) ||
        (Math.abs(cx) < STAIR.hw && cz > -28.01 && cz < -15)
      ) {
        tile = "cobble"; // the square's setts run on up the avenue to the first step
      } else if (inStair(cx, cz) && Math.abs(cx) < STAIR.hw + 0.6) {
        tile = "castleTop";
      } else if (steep) {
        tile = hi > 3 && hm > hi - 1.4 ? "rockGrass" : "rock";
      } else if (hm < 0.75 || cz > 11.5) {
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        tile = hm < -2.5 ? "seaRock" : hm < 0.3 ? "mud" : "sand";
      } else if (inPlaza(cx, cz)) {
        tile = "cobble";
      } else if (onTerrace(cx, cz)) {
        tile = "castleTop";
      } else if (pd < 1.8) {
        tile = hm > 9 ? "dirt" : "mud";
      } else if (inGraves(cx, cz)) {
        tile = rv < 0.2 ? "flowers" : "grassDark";
      } else if (GORGE(cx) > 0.5 && cz < -20) {
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        tile = rv < 0.25 ? "rock" : rv < 0.4 ? "flowers" : "grassDark";
      } else if (cz < -24.5 || hm > 6) {
        tile = rv < 0.08 ? "flowers" : "grassDark";
      } else {
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        tile = rv < 0.08 ? "flowers" : rv < 0.3 ? "grassDark" : "grass";
      }
      const a = [x0, h01, z1],
        b = [x1, h11, z1],
        c = [x1, h10, z0],
        d = [x0, h00, z0];
      const na = nAt(i, j + 1),
        nb = nAt(i + 1, j + 1),
        nc = nAt(i + 1, j),
        nd = nAt(i, j);
      // uvs: from above on flat cells; on steep ones from the side, so rock isn't stretched down the cliff
      const fn = norm(cross(sub(b, a), sub(d, a)));
      const uvf = steep
        ? // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          Math.abs(fn[0]) > Math.abs(fn[2])
          ? (p) => [(p[2] / 2) * Math.sign(fn[0]), p[1] / 2]
          : (p) => [(-p[0] / 2) * Math.sign(fn[2]), p[1] / 2]
        : (p) => [p[0] / 2, -p[2] / 2];
      const hint = tile === "seaRock" ? { k: bedK(hm) } : undefined; // the bed darkens with depth (as far.js's does)
      B.tri(a, b, c, uvf(a), uvf(b), uvf(c), tile, {
        want: [0, 1, 0],
        ns: [na, nb, nc],
        hint,
      });
      B.tri(a, c, d, uvf(a), uvf(c), uvf(d), tile, {
        want: [0, 1, 0],
        ns: [na, nc, nd],
        hint,
      });
    }
  }
}

// ---------- buildings and props ----------
const GLOW = { mode: 2, k: 0.95 }; // a lit window: drawn at full brightness
// walls as a grid of 1.25 m cells, so windows and doors are their own tiles (no decals to flicker)
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
function walls(B, x0, z0, x1, z1, y0, wallH, open: any = {}) {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  const faces: any = {
    s: [[x0, y0, z1], [1, 0, 0], x1 - x0],
    n: [[x1, y0, z0], [-1, 0, 0], x1 - x0],
    e: [[x1, y0, z1], [0, 0, -1], z1 - z0],
    w: [[x0, y0, z0], [0, 0, 1], z1 - z0],
  };
  const rows = [0.8, 1.25, wallH - 2.05];
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  for (const [f, [o, u, L]] of Object.entries(faces) as any) {
    const cols = Math.max(1, Math.round(L / 1.25)),
      cw = L / cols,
      want = cross(u, [0, 1, 0]);
    const ops = (open[f] || []).map((q) => ({
      ...q,
      col: Math.min(cols - 1, Math.floor(q.at * cols)),
    }));
    for (let ci = 0; ci < cols; ci += 1) {
      let y = y0;
      for (let ri = 0; ri < rows.length; ri += 1) {
        const h = rows[ri],
          op = ops.find((q) => q.col === ci);
        let tile = "plaster",
          uv = "world",
          hh = h,
          hint: { mode?: number; k?: number } | undefined;
        if (op && op.k === "door") {
          if (ri === 0) {
            tile = "door";
            uv = "cell";
            hh = rows[0] + rows[1];
          } else if (ri === 1) {
            continue;
          }
        } // the door already covers this row (and moved y past it)
        if (op && op.k === "window" && (ri === 1 || (ri === 2 && op.up))) {
          tile = op.dark ? "windowIn" : "window";
          uv = "cell";
          hint = op.dark ? undefined : GLOW;
        }
        const A = add(o, mul(u, ci * cw));
        A[1] = y;
        const Bq = add(A, mul(u, cw)),
          C = add(Bq, [0, hh, 0]),
          D = add(A, [0, hh, 0]);
        B.patch(A, Bq, C, D, {
          tile,
          uv,
          uDir: u,
          vDir: [0, 1, 0],
          scale: 2,
          nu: 1,
          nv: uv === "cell" ? 1 : Math.ceil(hh / 1.3),
          want,
          hint,
        });
        if (tile === "window") {
          // a window box of flowers under it
          const p0 = add(add(A, mul(u, cw * 0.1)), [0, -0.22, 0]),
            p1 = add(add(A, mul(u, cw * 0.9)), mul(want, 0.3));
          B.box(
            Math.min(p0[0], p1[0]),
            p0[1],
            Math.min(p0[2], p1[2]),
            Math.max(p0[0], p1[0]),
            A[1] + 0.02,
            Math.max(p0[2], p1[2]),
            { tiles: { top: "flowers", side: "wood" }, skip: ["bottom"] }
          );
        }
        y += hh;
      }
    }
  }
}

// a gable roof; ridge along 'x' or 'z'
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function gable(
  B,
  W,
  x0,
  z0,
  x1,
  z1,
  yEave,
  rise,
  ridge,
  oh = 0.45,
  endTile = "plaster",
  roofTile = "roof"
) {
  const X = ridge === "x";
  const a0 = (X ? x0 : z0) - oh,
    a1 = (X ? x1 : z1) + oh,
    c0 = X ? z0 : x0,
    c1 = X ? z1 : x1,
    cm = (c0 + c1) / 2,
    half = (c1 - c0) / 2;
  const P = (a, y, c) => (X ? [a, y, c] : [c, y, a]);
  const yE = yEave - (oh * rise) / half,
    yR = yEave + rise;
  for (const s of [1, -1]) {
    const ce = s > 0 ? c1 + oh : c0 - oh;
    const A = P(a0, yE, ce),
      Bq = P(a1, yE, ce),
      C = P(a1, yR, cm),
      D = P(a0, yR, cm);
    const want = P(0, 1, ((s * rise) / half) * 0.5 + s * 0.4);
    B.patch(A, Bq, C, D, {
      tile: roofTile,
      want,
      uRep: (a1 - a0) / 2,
      vRep: len(sub(D, A)) / 2,
      cell: 1.6,
    });
    B.patch(A, Bq, C, D, {
      tile: "wood",
      want: mul(want, -1),
      uRep: (a1 - a0) / 2,
      vRep: len(sub(D, A)) / 2,
      cell: 2,
      hint: { k: 0.8 },
    });
    // fascia board along the eave, and the barge boards along the gable edges
    B.patch(
      P(a0, yE - 0.16, ce),
      P(a1, yE - 0.16, ce),
      P(a1, yE, ce),
      P(a0, yE, ce),
      { tile: "wood", want: P(0, 0, s), uRep: (a1 - a0) / 2, vRep: 0.1 }
    );
    for (const ae of [a0, a1]) {
      B.patch(
        P(ae, yE - 0.16, ce),
        P(ae, yR - 0.16, cm),
        P(ae, yR, cm),
        P(ae, yE, ce),
        {
          tile: "wood",
          want: P(ae === a1 ? 1 : -1, 0, 0),
          uRep: 1.5,
          vRep: 0.1,
          nu: 1,
          nv: 1,
        }
      );
    }
  }
  // the gable ends (triangles above the wall)
  for (const ae of [X ? x0 : z0, X ? x1 : z1]) {
    const sgn = ae === (X ? x1 : z1) ? 1 : -1;
    const A = P(ae, yEave, c0),
      Bq = P(ae, yEave, c1),
      C = P(ae, yR, cm);
    const uvf = (p) => [(X ? p[2] : p[0]) / 2, p[1] / 2];
    B.tri(A, Bq, C, uvf(A), uvf(Bq), uvf(C), endTile, { want: P(sgn, 0, 0) });
  }
  // ridge cap
  if (X) {
    B.box(a0, yR - 0.06, cm - 0.16, a1, yR + 0.1, cm + 0.16, {
      tile: roofTile,
      hint: { k: 0.8 },
      skip: ["bottom"],
    });
  } else {
    B.box(cm - 0.16, yR - 0.06, a0, cm + 0.16, yR + 0.1, a1, {
      tile: roofTile,
      hint: { k: 0.8 },
      skip: ["bottom"],
    });
  }
  // shadow caster for the roof
  if (X) {
    W.box(a0, yEave, c0 - oh, a1, yEave + rise * 0.6, c1 + oh, {
      solid: false,
    });
  } else {
    W.box(c0 - oh, yEave, a0, c1 + oh, yEave + rise * 0.6, a1, {
      solid: false,
    });
  }
}

// a timber-framed house: stone plinth, black oak corner posts and a jetty beam, a steep slate roof, lit windows
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
// biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
function house(B, W, o: any) {
  const {
    x0,
    z0,
    x1,
    z1,
    wallH = 3.0,
    rise = 2.6,
    ridge = "x",
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    open = {} as any,
  } = o;
  const base =
    o.base ?? Math.max(W.H(x0, z0), W.H(x1, z0), W.H(x0, z1), W.H(x1, z1), 1.0);
  B.box(x0 - 0.12, base - 1.6, z0 - 0.12, x1 + 0.12, base + 0.32, z1 + 0.12, {
    tile: "stone",
    skip: ["bottom"],
  });
  const y0 = base + 0.32,
    y1 = y0 + wallH;
  walls(B, x0, z0, x1, z1, y0, wallH, open);
  timbers(B, x0, z0, x1, z1, y0, y1);
  gable(
    B,
    W,
    x0,
    z0,
    x1,
    z1,
    y1,
    rise,
    ridge,
    0.45,
    "plaster",
    o.roof ?? "roof"
  );
  W.box(x0 - 0.12, base - 1.6, z0 - 0.12, x1 + 0.12, y1, z1 + 0.12);
  // a stone step in front of each door
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  for (const [f, list] of Object.entries(open) as any) {
    for (const q of list) {
      if (q.k === "door") {
        const L = f === "s" || f === "n" ? x1 - x0 : z1 - z0,
          cols = Math.max(1, Math.round(L / 1.25)),
          cw = L / cols,
          col = Math.min(cols - 1, Math.floor(q.at * cols));
        const c = (f === "s" || f === "w" ? col + 0.5 : cols - col - 0.5) * cw;
        // biome-ignore lint/suspicious/noImplicitAnyLet: pre-existing game code; clean up incrementally
        // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
        let bx;
        if (f === "s") {
          bx = [x0 + c - 0.8, z1 + 0.12, x0 + c + 0.8, z1 + 0.75];
        }
        if (f === "n") {
          bx = [x0 + c - 0.8, z0 - 0.75, x0 + c + 0.8, z0 - 0.12];
        }
        if (f === "e") {
          bx = [x1 + 0.12, z0 + c - 0.8, x1 + 0.75, z0 + c + 0.8];
        }
        if (f === "w") {
          bx = [x0 - 0.75, z0 + c - 0.8, x0 - 0.12, z0 + c + 0.8];
        }
        B.box(bx[0], base - 0.6, bx[1], bx[2], base + 0.16, bx[3], {
          tile: "stone",
          skip: ["bottom"],
        });
        W.box(bx[0], base - 0.6, bx[1], bx[2], base + 0.16, bx[3]);
        const D = {
          s: [
            [x0 + c, z1],
            [1, 0],
            [0, 1],
          ],
          n: [
            [x0 + c, z0],
            [-1, 0],
            [0, -1],
          ],
          e: [
            [x1, z0 + c],
            [0, -1],
            [1, 0],
          ],
          w: [
            [x0, z0 + c],
            [0, 1],
            [-1, 0],
          ],
        }[f];
        doorLamp(
          B,
          W,
          [D[0][0] + D[1][0] * 0.95, y0 + 2.1, D[0][1] + D[1][1] * 0.95],
          [D[2][0], 0, D[2][1]]
        );
      }
    }
  }
  if (o.chimney) {
    chimney(B, W, o.chimney, y1, rise);
  }
  return { base, y0, y1 };
}
// a notice board's little roof: a narrow slate gable just wider than the board, boarded underneath, closed at the ends
function noticeRoof(B, x, z) {
  const hx = 0.36,
    yE = 2.44,
    yR = 2.72,
    za = z - 1.2,
    zb = z + 1.2,
    sl = Math.hypot(hx, yR - yE);
  for (const s of [1, -1]) {
    const A = [x + s * hx, yE, za],
      Bq = [x + s * hx, yE, zb],
      C = [x, yR, zb],
      D = [x, yR, za],
      want = [s * 0.6, 0.8, 0];
    B.patch(A, Bq, C, D, {
      tile: "roof",
      want,
      uRep: (zb - za) / 2,
      vRep: sl / 2,
      nu: 2,
      nv: 1,
    });
    B.patch(A, Bq, C, D, {
      tile: "wood",
      want: mul(want, -1),
      uRep: (zb - za) / 2,
      vRep: sl / 2,
      nu: 2,
      nv: 1,
      hint: { k: 0.8 },
    });
  }
  for (const ze of [za, zb]) {
    const a = [x - hx, yE, ze],
      b = [x + hx, yE, ze],
      c = [x, yR, ze],
      uv = (q) => [q[0] / 2, q[1] / 2];
    B.tri(a, b, c, uv(a), uv(b), uv(c), "wood", {
      want: [0, 0, ze < z ? -1 : 1],
    });
  }
  B.box(x - 0.05, yR - 0.03, za - 0.02, x + 0.05, yR + 0.04, zb + 0.02, {
    tile: "wood",
    hint: { k: 0.8 },
    skip: ["bottom"],
  });
}

// a little iron lantern on a bracket by a door
function doorLamp(B, W, p, out) {
  const q = add(p, mul(out, 0.32)),
    lo = [
      Math.min(p[0], q[0]) - 0.025,
      p[1] + 0.3,
      Math.min(p[2], q[2]) - 0.025,
    ],
    hi = [
      Math.max(p[0], q[0]) + 0.025,
      p[1] + 0.36,
      Math.max(p[2], q[2]) + 0.025,
    ];
  B.box(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], { tile: "iron" });
  B.prism(q[0], q[2], p[1] - 0.05, p[1] + 0.25, 0.11, 0.13, 4, {
    tile: "lamp",
    a0: Math.PI / 4,
    top: false,
    hint: { mode: 2, k: 1.3 },
  });
  B.prism(q[0], q[2], p[1] + 0.25, p[1] + 0.36, 0.17, 0.02, 4, {
    tile: "iron",
    a0: Math.PI / 4,
  });
  W.lights.push({
    p: add(q, [0, 0, 0]),
    col: new THREE.Color("#ffb060"),
    k: 0.95,
    r: 5.5,
  });
}
function timbers(B, x0, z0, x1, z1, y0, y1) {
  for (const [x, z] of [
    [x0, z0],
    [x1, z0],
    [x0, z1],
    [x1, z1],
  ]) {
    B.box(x - 0.1, y0 - 0.02, z - 0.1, x + 0.1, y1, z + 0.1, {
      tile: "wood",
      skip: ["bottom", "top"],
      hint: { k: 0.7 },
    });
  }
  B.box(x0 - 0.1, y0 + 2.06, z0 - 0.1, x1 + 0.1, y0 + 2.22, z1 + 0.1, {
    tile: "wood",
    skip: [],
    hint: { k: 0.7 },
  });
}
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
const CHIMNEYS = [];
function chimney(B, W, [cx, cz], y1, rise) {
  B.box(cx - 0.35, y1 - 0.2, cz - 0.35, cx + 0.35, y1 + rise + 0.9, cz + 0.35, {
    tile: "stone",
    skip: ["bottom"],
  });
  B.box(
    cx - 0.42,
    y1 + rise + 0.9,
    cz - 0.42,
    cx + 0.42,
    y1 + rise + 1.05,
    cz + 0.42,
    { tile: "stone", hint: { k: 0.9 } }
  );
  W.box(cx - 0.35, y1, cz - 0.35, cx + 0.35, y1 + rise + 1.05, cz + 0.35, {
    solid: false,
  });
  CHIMNEYS.push([cx, y1 + rise + 1.1, cz]);
}

// a box turned by a rotation (yaw, then tilt) about its centre: headstones, braces, crosses
export function rbox(
  B,
  c,
  h,
  rot,
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  { tile = "stone", front = null, hint, top = true }: any = {}
) {
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rot[0], rot[1], rot[2], "YXZ")
  );
  const P = (x, y, z) =>
    new THREE.Vector3(x * h[0], y * h[1], z * h[2])
      .applyQuaternion(q)
      .add(new THREE.Vector3(...c))
      .toArray();
  const v = [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ].map(([x, y, z]) => P(x, y, z));
  for (const [a, b, cc, d, f] of [
    [4, 5, 6, 7, "s"],
    [1, 0, 3, 2, "n"],
    [5, 1, 2, 6, "e"],
    [0, 4, 7, 3, "w"],
    [7, 6, 2, 3, "top"],
  ]) {
    if (f === "top" && !top) {
      continue;
    }
    const t = (f === "s" || f === "n") && front ? front : tile,
      one = t === front;
    B.patch(v[a], v[b], v[cc], v[d], {
      tile: t,
      nu: 1,
      nv: 1,
      uRep: one ? 1 : len(sub(v[b], v[a])) / 2,
      vRep: one ? 1 : len(sub(v[d], v[a])) / 2,
      want: norm(cross(sub(v[b], v[a]), sub(v[d], v[a]))),
      hint,
    });
  }
  return (x, y, z) =>
    new THREE.Vector3(x, y, z)
      .applyQuaternion(q)
      .add(new THREE.Vector3(...c))
      .toArray(); // local -> world
}

// a half turn about (cx, cz): wraps a builder so furniture laid out for one spot is set down at the mirror-image
// spot facing the other way (box faces and their tiles swap sides; patches and prisms turn with it)
function halfTurn(cx, cz) {
  const X = (x) => 2 * cx - x,
    Z = (z) => 2 * cz - z,
    P = (p) => [X(p[0]), p[1], Z(p[2])],
    V = (v) => v && [-v[0], v[1], -v[2]];
  const swap = { n: "s", s: "n", e: "w", w: "e" },
    keys = (o) =>
      o &&
      Object.fromEntries(Object.entries(o).map(([k, v]) => [swap[k] ?? k, v]));
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  const opts = (o: any = {}) => ({
    ...o,
    tiles: keys(o.tiles),
    skip: o.skip?.map((f) => swap[f] ?? f),
    want: V(o.want),
    uDir: V(o.uDir),
    vDir: V(o.vDir),
  });
  const bx = (f) => (x0, y0, z0, x1, y1, z1, o) =>
    f(
      Math.min(X(x0), X(x1)),
      y0,
      Math.min(Z(z0), Z(z1)),
      Math.max(X(x0), X(x1)),
      y1,
      Math.max(Z(z0), Z(z1)),
      o
    );
  return {
    X,
    Z,
    P,
    V,
    B: (B) => ({
      box: (...a) =>
        (
          bx(
            (...b) => B.box(b[0], b[1], b[2], b[3], b[4], b[5], opts(b[6]))
            // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
          ) as any
        )(...a),
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
      prism: (x, z, y0, y1, r0, r1, n, o: any = {}) =>
        B.prism(X(x), Z(z), y0, y1, r0, r1, n, {
          ...o,
          a0: (o.a0 ?? 0) + Math.PI,
        }),
      patch: (A, Bq, C, D, o) => B.patch(P(A), P(Bq), P(C), P(D), opts(o)),
    }),
    W: (W) => ({
      box: bx((...b) => W.box(b[0], b[1], b[2], b[3], b[4], b[5], b[6])),
    }),
  };
}

// crates, barrels, pots and balls are physics props (physics.js): the level only says where they start
// biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
let PROPS = [];
function crate(_B, _W, x, y, z, s = 1, o = {}) {
  PROPS.push({ kind: "crate", x, y, z, s, ...o });
}
function barrel(_B, _W, x, y, z) {
  PROPS.push({ kind: "barrel", x, y, z });
}
// an iron lantern post; its light is baked into the ground round it
function lamp(B, W, x, z, g = W.H(x, z)) {
  B.prism(x, z, g, g + 0.3, 0.22, 0.18, 6, { tile: "iron" });
  B.prism(x, z, g + 0.3, g + 3.0, 0.07, 0.06, 5, { tile: "iron", top: false });
  B.prism(x, z, g + 3.0, g + 3.45, 0.2, 0.24, 4, {
    tile: "lamp",
    a0: Math.PI / 4,
    uRep: 4,
    vRep: 1,
    top: false,
    hint: { mode: 2, k: 1.25 },
  });
  B.prism(x, z, g + 3.45, g + 3.75, 0.32, 0.02, 4, {
    tile: "iron",
    a0: Math.PI / 4,
  });
  W.cyl(x, z, 0.2, g, g + 3.8);
  W.lights.push({
    p: [x, g + 3.2, z],
    col: new THREE.Color("#ffb060"),
    k: 1.4,
    r: 8.5,
  });
}
// an iron brazier with a fire in it
function brazier(B, W, fires, x, y, z, s = 1) {
  B.prism(x, z, y, y + 0.95 * s, 0.09, 0.07, 4, { tile: "iron", top: false });
  B.prism(x, z, y, y + 0.12, 0.35 * s, 0.3 * s, 6, { tile: "iron" });
  B.prism(x, z, y + 0.9 * s, y + 1.25 * s, 0.22 * s, 0.46 * s, 6, {
    tile: "iron",
    capTile: "iron",
  });
  fires.push({
    p: [x, y + 1.1 * s, z],
    w: 0.85 * s,
    h: 0.95 * s,
    dir: [0, 0, 1],
  });
  W.cyl(x, z, 0.42 * s, y, y + 1.25 * s);
  W.lights.push({
    p: [x, y + 1.8 * s, z],
    col: new THREE.Color("#ff8a3a"),
    k: 1.7,
    r: 8.5,
  });
}
// a dead tree: a grey trunk and a crown of bare, twisted branches
function _tree(B, BD, W, x, z, s = 1, r = Math.random) {
  const g = W.H(x, z) - 0.1;
  B.prism(x, z, g, g + 2.6 * s, 0.24 * s, 0.12 * s, 6, {
    tile: "bark",
    top: false,
    uRep: 1,
    vRep: 1.2,
  });
  BD.cards(x, g + 1.6 * s, z, 3.8 * s, 3.6 * s, "leaves", {
    n: 3,
    a0: r() * Math.PI,
  });
  W.cyl(x, z, 0.28 * s, g, g + 3.0 * s, { cast: false });
}
function _deadTree(BD, W, x, z, s = 1, r = Math.random) {
  BD.cards(x, W.H(x, z) - 0.15, z, 4.2 * s, 5.4 * s, "deadTree", {
    n: 2,
    a0: r() * Math.PI,
  });
  W.cyl(x, z, 0.25 * s, W.H(x, z), W.H(x, z) + 3 * s, { cast: false });
}
function _pine(BD, W, x, z, s = 1, r = Math.random) {
  const g = W.H(x, z) - 0.15;
  BD.cards(x, g, z, 3.0 * s, 5.6 * s, "pine", { n: 3, a0: r() * Math.PI });
  W.cyl(x, z, 0.3 * s, g, g + 4 * s, { cast: false });
  W.sphere(x, g + 2.6 * s, z, 1.2 * s);
}
function bush(BD, W, x, z, s = 1, r = Math.random) {
  BD.cards(x, W.H(x, z) - 0.05, z, 1.7 * s, 1.5 * s, "bush", {
    n: 2,
    a0: r() * Math.PI,
  });
}
function reeds(BD, W, x, z, s = 1, r = Math.random) {
  BD.cards(x, W.H(x, z) - 0.1, z, 1.8 * s, 1.5 * s, "reeds", {
    n: 2,
    a0: r() * Math.PI,
  });
}
// a low-poly boulder: a squashed, jittered octagonal lump
function rock(B, W, x, z, s, h, tile = "seaRock", r = Math.random) {
  const g = W.H(x, z) - 0.4,
    n = 7,
    rings = [
      [0, 1],
      [0.55, 1.08],
      [0.9, 0.72],
      [1, 0.25],
    ];
  const pts = rings.map(([t, k]) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + t;
      const rr = s * k * (0.8 + r() * 0.4);
      return [
        x + Math.cos(a) * rr,
        g + t * h + (r() - 0.5) * 0.2,
        z + Math.sin(a) * rr,
      ];
    })
  );
  for (let j = 0; j < rings.length - 1; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const a = pts[j][i],
        b = pts[j][(i + 1) % n],
        c = pts[j + 1][(i + 1) % n],
        d = pts[j + 1][i];
      const out = norm([(a[0] + b[0]) / 2 - x, 0.3, (a[2] + b[2]) / 2 - z]);
      B.patch(a, b, c, d, {
        tile,
        nu: 1,
        nv: 1,
        uRep: 1,
        vRep: h / 2,
        want: out,
      });
    }
  }
  const topC = [x, g + h + 0.1, z],
    ring = pts[rings.length - 1];
  for (let i = 0; i < n; i += 1) {
    B.tri(topC, ring[i], ring[(i + 1) % n], [0.5, 1], [0, 0], [1, 0], tile, {
      want: [0, 1, 0],
    });
  }
  W.cyl(x, z, s * 0.85, g, g + h * 0.9);
}
// a flat picture on a wall (a window, a banner, a door), facing `out`, centred at c
function decal(Bx, c, out, w, h, tile, hint?) {
  const side = norm(cross([0, 1, 0], out)),
    o = add(c, mul(out, 0.02));
  const A = add(add(o, mul(side, -w / 2)), [0, -h / 2, 0]),
    Bq = add(add(o, mul(side, w / 2)), [0, -h / 2, 0]);
  Bx.patch(A, Bq, add(Bq, [0, h, 0]), add(A, [0, h, 0]), {
    tile,
    nu: 1,
    nv: 1,
    uRep: 1,
    vRep: 1,
    want: out,
    hint,
  });
}

// ---------- the graveyard on the west hill ----------
function graveyard(B, BD, BDec, W, _fires, r) {
  const X0 = -39,
    X1 = -30.5,
    Z0 = -14,
    Z1 = -1;
  // iron railings all round, with a gate on the east side
  const fence = (ax, az, bx, bz) => {
    const ga = W.H(ax, az),
      gb = W.H(bx, bz),
      L = Math.hypot(bx - ax, bz - az);
    BD.patch(
      [ax, ga - 0.1, az],
      [bx, gb - 0.1, bz],
      [bx, gb + 1.35, bz],
      [ax, ga + 1.35, az],
      {
        tile: "fence",
        nu: Math.max(1, Math.round(L / 2)),
        nv: 1,
        uRep: L / 2,
        vRep: 1,
      }
    );
    W.box(
      Math.min(ax, bx) - 0.06,
      Math.min(ga, gb) - 0.4,
      Math.min(az, bz) - 0.06,
      Math.max(ax, bx) + 0.06,
      Math.max(ga, gb) + 1.3,
      Math.max(az, bz) + 0.06,
      { cast: false }
    );
  };
  fence(X0, Z0, X1, Z0);
  fence(X0, Z1, X1, Z1);
  fence(X0, Z0, X0, Z1);
  fence(X1, Z0, X1, -9.1);
  fence(X1, -6.9, X1, Z1);
  for (const z of [-9.1, -6.9]) {
    const g = W.H(X1, z);
    B.prism(X1, z, g - 0.3, g + 1.75, 0.24, 0.22, 4, {
      tile: "stone",
      a0: Math.PI / 4,
    });
    B.prism(X1, z, g + 1.75, g + 2.05, 0.3, 0.02, 4, {
      tile: "stone",
      a0: Math.PI / 4,
    });
    W.cyl(X1, z, 0.28, g - 0.3, g + 2.05);
  }
  {
    const g = W.H(X1, -6.9);
    B.prism(X1 + 0.32, -6.9, g + 1.3, g + 1.62, 0.12, 0.14, 4, {
      tile: "lamp",
      a0: Math.PI / 4,
      top: false,
      hint: { mode: 2, k: 1.3 },
    });
    W.lights.push({
      p: [X1 + 0.6, g + 1.5, -6.9],
      col: new THREE.Color("#ffb060"),
      k: 1.1,
      r: 6,
    });
  }
  // headstones, crosses and a few low tombs, leaning, facing the gate
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 6; j += 1) {
      const x = -37.8 + i * 2.0 + (r() - 0.5) * 0.5,
        z = -12.6 + j * 2.1 + (r() - 0.5) * 0.5,
        g = W.H(x, z);
      if (r() < 0.15 || (x > -34 && z > -9.5 && z < -6.5)) {
        continue; // keep the path in clear
      }
      const k = r(),
        yaw = Math.PI / 2 + (r() - 0.5) * 0.35,
        tx = (r() - 0.5) * 0.24,
        tz = (r() - 0.5) * 0.16;
      if (k < 0.55) {
        rbox(B, [x, g + 0.36, z], [0.3, 0.46, 0.075], [tx, yaw, tz], {
          front: "grave",
        });
      } else if (k < 0.82) {
        const L = rbox(B, [x, g + 0.5, z], [0.065, 0.62, 0.065], [tx, yaw, tz]);
        rbox(B, L(0, 0.32, 0), [0.28, 0.07, 0.07], [tx, yaw, tz]);
      } else {
        rbox(
          B,
          [x, g + 0.15, z],
          [0.5, 0.25, 0.95],
          [0, yaw - Math.PI / 2 + (r() - 0.5) * 0.1, 0],
          { tile: "stone" }
        );
      }
      W.box(x - 0.3, g - 0.3, z - 0.3, x + 0.3, g + 0.85, z + 0.3, {
        cast: false,
      });
    }
  }
  // the crypt at the back: a stone house with a gable, two columns, a door and an ossuary niche
  const cx0 = -38.6,
    cx1 = -35.0,
    cz0 = -10.4,
    cz1 = -5.6,
    g = Math.max(W.H(cx0, cz0), W.H(cx1, cz0), W.H(cx0, cz1), W.H(cx1, cz1));
  B.box(cx0, g - 1.2, cz0, cx1, g + 3.1, cz1, {
    tile: "castle",
    scale: 2,
    skip: ["bottom"],
  });
  gable(
    B,
    W,
    cx0,
    cz0,
    cx1,
    cz1,
    g + 3.1,
    1.5,
    "x",
    0.35,
    "castle",
    "roofPlum"
  );
  W.box(cx0, g - 1.2, cz0, cx1, g + 3.1, cz1);
  for (const z of [cz0 + 0.6, cz1 - 0.6]) {
    B.prism(cx1 + 0.3, z, g, g + 3.1, 0.2, 0.18, 8, { tile: "stone" });
    W.cyl(cx1 + 0.3, z, 0.22, g, g + 3.1);
  }
  B.box(cx1, g - 0.3, cz0 + 0.2, cx1 + 1.1, g + 0.2, cz1 - 0.2, {
    tile: "stone",
    skip: ["bottom"],
  });
  W.box(cx1, g - 0.3, cz0 + 0.2, cx1 + 1.1, g + 0.2, cz1 - 0.2);
  decal(BDec, [cx1, g + 1.45, (cz0 + cz1) / 2], [1, 0, 0], 1.5, 2.5, "gate");
  decal(BDec, [(cx0 + cx1) / 2, g + 1.6, cz1], [0, 0, 1], 1.4, 1.4, "skulls");
  decal(BDec, [(cx0 + cx1) / 2, g + 1.6, cz0], [0, 0, -1], 1.4, 1.4, "skulls");
  for (const z of [cz0 + 0.55, cz1 - 0.55]) {
    B.prism(cx1 + 0.8, z, g + 0.2, g + 0.42, 0.045, 0.045, 5, {
      tile: "sail",
      hint: { k: 1.3 },
    });
    B.prism(cx1 + 0.8, z, g + 0.42, g + 0.5, 0.02, 0.0, 4, {
      tile: "candle",
      hint: { mode: 2, k: 1.6 },
    });
  }
  W.lights.push({
    p: [cx1 + 1.0, g + 0.9, (cz0 + cz1) / 2],
    col: new THREE.Color("#ffc070"),
    k: 1.0,
    r: 4.5,
  });
  return { crypt: [cx1 + 1.6, g, (cz0 + cz1) / 2] };
}

// a gibbet by the keep road: a post, an arm and a hanging iron cage
function gibbet(B, BD, W, x, z) {
  const g = W.H(x, z);
  B.box(x - 0.14, g - 0.4, z - 0.14, x + 0.14, g + 5.0, z + 0.14, {
    tile: "wood",
    skip: ["bottom"],
  });
  B.box(x - 0.14, g + 4.62, z - 0.1, x + 1.9, g + 4.86, z + 0.1, {
    tile: "wood",
  });
  rbox(B, [x + 0.5, g + 4.25, z], [0.07, 0.62, 0.07], [0, 0, 0.78], {
    tile: "wood",
  });
  B.box(x + 1.55, g + 3.75, z - 0.02, x + 1.59, g + 4.62, z + 0.02, {
    tile: "iron",
  });
  BD.prism(x + 1.57, z, g + 2.15, g + 3.6, 0.42, 0.42, 6, {
    tile: "portcullis",
    top: false,
    uRep: 2,
    vRep: 1,
  });
  B.prism(x + 1.57, z, g + 3.6, g + 3.8, 0.45, 0.06, 6, { tile: "iron" });
  B.prism(x + 1.57, z, g + 2.05, g + 2.15, 0.45, 0.45, 6, {
    tile: "iron",
    bottom: true,
  });
  W.cyl(x, z, 0.2, g - 0.4, g + 5.0);
  W.cyl(x + 1.57, z, 0.45, g + 2.05, g + 3.8);
}

// ---------- the Grand Stair ----------
// Three flights of solid stone steps between sloping balustrades with copings; pedestals at the ends of every
// flight, braziers burning on the landings' corner pillars, banners on poles, stone knights at the top looking
// down, a paved forecourt at the foot behind the bakery, and an arched gate in the alley that leads to it.
function grandStair(B, BD, _BDec, W, fires) {
  const { hw, steps, run, rise } = STAIR,
    bw = 0.55,
    tiles = { top: "castleTop", side: "stone" };
  // biome-ignore lint/complexity/noForEach: pre-existing game code; clean up incrementally
  FLIGHTS.forEach((F) => {
    for (let k = 0; k < steps; k += 1) {
      const za = F.z0 - (k + 1) * run,
        zb = F.z0 - k * run,
        top = F.y0 + (k + 1) * rise;
      B.box(-hw, top - 0.9, za, hw, top, zb, {
        tiles,
        scale: 2,
        skip: ["bottom", "e", "w"],
      });
      B.box(-hw, top - 0.07, zb, hw, top + 0.01, zb + 0.06, {
        tile: "stone",
        scale: 2,
        skip: ["bottom"],
      }); // a nosing (in front, not lying over the tread)
      W.box(-hw, top - 1.0, za, hw, top, zb);
    }
    // the balustrades: sloping walls with a coping, following the flight
    const lo = (z) => F.y0 + ((F.y1 - F.y0) * (F.z0 - z)) / (F.z0 - F.z1);
    for (const s of [-1, 1]) {
      const xi = s * hw,
        xo = s * (hw + bw),
        P = (x, z, dy) => [x, lo(z) + dy, z],
        // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
        z0 = F.z0,
        // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
        z1 = F.z1;
      B.patch(
        P(xi, z0, -0.9),
        P(xi, z1, -0.9),
        P(xi, z1, 1.05),
        P(xi, z0, 1.05),
        {
          tile: "castle",
          nu: 4,
          nv: 1,
          uRep: (z0 - z1) / 2,
          vRep: 1.0,
          want: [-s, 0, 0],
        }
      );
      B.patch(
        P(xo, z0, -1.6),
        P(xo, z1, -1.6),
        P(xo, z1, 1.05),
        P(xo, z0, 1.05),
        {
          tile: "castle",
          nu: 4,
          nv: 1,
          uRep: (z0 - z1) / 2,
          vRep: 1.3,
          want: [s, 0, 0],
        }
      );
      B.patch(
        P(xi - s * 0.08, z0, 1.05),
        P(xi - s * 0.08, z1, 1.05),
        P(xo + s * 0.08, z1, 1.05),
        P(xo + s * 0.08, z0, 1.05),
        {
          tile: "castleTop",
          nu: 4,
          nv: 1,
          uRep: (z0 - z1) / 2,
          vRep: 0.3,
          want: [0, 1, 0],
        }
      );
      for (const [xa, nx] of [
        [xi - s * 0.08, -s],
        [xo + s * 0.08, s],
      ]) {
        B.patch(
          P(xa, z0, 0.9),
          P(xa, z1, 0.9),
          P(xa, z1, 1.05),
          P(xa, z0, 1.05),
          { tile: "stone", nu: 2, nv: 1, uRep: 1, vRep: 0.1, want: [nx, 0, 0] }
        );
      }
      for (let k = 0; k < steps; k += 1) {
        const za = z0 - (k + 1) * run,
          zb = z0 - k * run,
          top = F.y0 + (k + 1) * rise;
        W.box(
          Math.min(xi, xo),
          top - 1.0,
          za,
          Math.max(xi, xo),
          top + 1.05,
          zb,
          { cast: false }
        );
      }
      // pedestals at both ends of the flight
      for (const [z, y] of [
        [z0 + 0.4, F.y0],
        [z1 - 0.4, F.y1],
      ]) {
        const x = s * (hw + bw / 2);
        B.box(x - 0.55, y - 0.6, z - 0.55, x + 0.55, y + 1.5, z + 0.55, {
          tiles: { side: "castle", top: "castleTop" },
          scale: 2,
          skip: ["bottom"],
        });
        B.box(x - 0.68, y + 1.5, z - 0.68, x + 0.68, y + 1.68, z + 0.68, {
          tiles: { side: "stone", top: "castleTop" },
          scale: 2,
        });
        W.box(x - 0.55, y - 0.6, z - 0.55, x + 0.55, y + 1.68, z + 0.55);
      }
    }
  });
  // the landings: flagged platforms wider than the flights, a low wall round their open sides, braziers, banners
  for (let i = 0; i < 2; i += 1) {
    const y = FLIGHTS[i].y1,
      za = FLIGHTS[i + 1].z0,
      zb = FLIGHTS[i].z1,
      ww = hw + 2.2;
    B.box(-ww, y - 1.4, za, ww, y, zb, { tiles, scale: 2, skip: ["bottom"] });
    W.box(-ww, y - 1.4, za, ww, y, zb);
    for (const s of [-1, 1]) {
      const x0 = Math.min(s * ww, s * (ww - 0.5)),
        x1 = Math.max(s * ww, s * (ww - 0.5));
      B.box(x0, y, za + 0.05, x1, y + 0.8, zb - 0.05, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 2,
        skip: ["bottom"],
      });
      W.box(x0, y, za + 0.05, x1, y + 0.8, zb - 0.05, { cast: false });
      brazier(B, W, fires, s * (ww - 0.25), y + 0.8, (za + zb) / 2, 0.85);
      const bx = s * (ww + 0.7),
        bz = (za + zb) / 2;
      B.prism(bx, bz, y - 1.0, y + 6.0, 0.08, 0.06, 5, { tile: "wood" });
      B.prism(bx, bz, y + 6.0, y + 6.3, 0.12, 0.02, 4, { tile: "bronze" });
      B.box(bx - 0.04, y + 5.7, bz - 1.0, bx + 0.04, y + 5.78, bz + 1.0, {
        tile: "wood",
      });
      BD.patch(
        [bx, y + 3.2, bz - 0.95],
        [bx, y + 3.2, bz + 0.95],
        [bx, y + 5.7, bz + 0.95],
        [bx, y + 5.7, bz - 0.95],
        { tile: "banner", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [s, 0, 0] }
      );
      W.cyl(bx, bz, 0.12, y - 1.0, y + 6.0);
    }
  }
  // the forecourt at the foot, behind the houses, where the Pilgrim Gate stands over the first step
  // stone knights at the top, either side, looking down the stair
  for (const s of [-1, 1]) {
    statue(B, W, s * (hw + 3.4), CY, STAIR_TOP - 2.2);
  }
  // the avenue from the square to the foot of the stair, where the bakery used to stand; the Pilgrim Gate at its end
  // (its flags are the ground itself, see paved()); a low stone kerb down either side
  for (const s of [-1, 1]) {
    B.box(s * 6.0 - 0.14, 0.85, -24.0, s * 6.0 + 0.14, 1.14, -16.0, {
      tile: "stone",
      scale: 2,
      skip: ["bottom"],
    });
    W.box(s * 6.0 - 0.14, 0.85, -24.0, s * 6.0 + 0.14, 1.14, -16.0, {
      cast: false,
    });
  }
  for (const s of [-1, 1]) {
    lamp(B, W, s * 5.3, -21.0, 1.0);
  }
  const gz0 = -26.3,
    gz1 = -25.1,
    cast2 = (a0, y0, b0, a1, y1, b1, sc = 2) => {
      B.box(a0, y0, b0, a1, y1, b1, {
        tiles: { side: "castle", top: "castleTop" },
        scale: sc,
        skip: ["bottom"],
      });
      W.box(a0, y0, b0, a1, y1, b1);
    };
  for (const [x0, x1] of [
    [-6.3, -5.0],
    [5.0, 6.2],
  ]) {
    cast2(x0, 0.9, gz0, x1, 6.9, gz1);
    B.box(x0 - 0.12, 6.9, gz0 - 0.12, x1 + 0.12, 7.15, gz1 + 0.12, {
      tiles: { side: "stone", top: "castleTop" },
      scale: 2,
    });
  }
  cast2(-5.0, 5.7, gz0, 5.0, 6.9, gz1);
  for (let x = -6.3; x < 6.0; x += 1.05) {
    cast2(x, 7.15, gz0 + 0.15, x + 0.55, 7.75, gz1 - 0.15);
  }
  for (const [zf, nz] of [
    [gz1, 1],
    [gz0, -1],
  ]) {
    for (const s of [-1, 1]) {
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      const pts = [];
      for (let i = 0; i <= 7; i += 1) {
        const tt = i / 7,
          k = (Math.PI / 2) * 0.8;
        pts.push([
          s * (5.0 - (5.0 * (1 - Math.cos(tt * k))) / (1 - Math.cos(k))),
          4.3 + (1.4 * Math.sin(tt * k)) / Math.sin(k),
          zf + nz * 0.01,
        ]);
      }
      const corner = [s * 5.0, 5.7, zf + nz * 0.01];
      for (let i = 0; i < 7; i += 1) {
        B.tri(
          corner,
          pts[i],
          pts[i + 1],
          [corner[0] / 2, corner[1] / 2],
          [pts[i][0] / 2, pts[i][1] / 2],
          [pts[i + 1][0] / 2, pts[i + 1][1] / 2],
          "castle",
          { want: [0, 0, nz] }
        );
      }
    }
  }
  for (const s of [-1, 1]) {
    decal(BD, [s * 5.65, 3.4, gz1 + 0.03], [0, 0, 1], 1.1, 3.6, "banner", {
      k: 1.05,
    });
    B.box(s * 4.9 - 0.05, 3.7, gz1 - 0.05, s * 4.9 + 0.05, 3.8, gz1 + 0.35, {
      tile: "iron",
    });
    fires.push({
      p: [s * 4.9, 3.8, gz1 + 0.3],
      w: 0.35,
      h: 0.5,
      dir: [0, 0, 1],
    });
    W.lights.push({
      p: [s * 4.9, 4.1, gz1 + 0.9],
      col: new THREE.Color("#ff9a48"),
      k: 1.2,
      r: 6.5,
    });
  }
  return { landing2: [0, FLIGHTS[1].y1, (FLIGHTS[1].z1 + FLIGHTS[2].z0) / 2] };
}

// ---------- Blackspire Keep ----------
// On the crag top: curtain walls 48 x 42 m round a courtyard, machicolated and buttressed, with a wall-walk all
// the way round behind a parapet; a round tower at each corner under a tall verdigris spire with a flag; a great
// gatehouse with a pointed arch and the portcullis drawn up; two grand stairs up to the wall-walk; a bell tower
// whose cracked bell still hangs in its belfry; and the keep, 24 x 21 m and 24 m to its battlements, with
// corner turrets, a spire tower and a rose window. Its ground floor is the great hall (see keepHall), shut
// behind a pair of great doors until the shards are found.
export const KEEP = { X: 24, ZS: -66, ZN: -108, T: 3 };
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function castle(B, BD, BDec, W, fires) {
  const { X, ZS, ZN, T } = KEEP,
    top = CY + 10;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  const cast = (x0, y0, z0, x1, y1, z1, sc = 3, under = false, o: any = {}) => {
    B.box(x0, y0, z0, x1, y1, z1, {
      tiles: { side: "castle", top: "castleTop", bottom: "castleTop" },
      scale: sc,
      skip: under ? [] : ["bottom"],
    });
    if (o.solid !== false) {
      W.box(x0, y0, z0, x1, y1, z1, {
        cast: o.cast ?? true,
        house: o.house ?? null,
      });
    }
  };
  const deco = (x0, y0, z0, x1, y1, z1, sc = 2) =>
    B.box(x0, y0, z0, x1, y1, z1, {
      tiles: { side: "castle", top: "castleTop", bottom: "castle" },
      scale: sc,
    });
  // --- the curtain walls ---
  cast(-X, CY - 5, ZS - T, -2.8, top, ZS);
  cast(2.8, CY - 5, ZS - T, X, top, ZS);
  cast(-2.8, CY + 6.5, ZS - T, 2.8, top, ZS, 3, true);
  cast(-X, CY - 5, ZN, X, top, ZN + T);
  const WG = -96,
    wg0 = WG - 2.6,
    wg1 = WG + 2.6; // the west gate's passage (the bridge comes in here)
  cast(-X, CY - 5, ZN + T, -X + T, top, wg0);
  cast(-X, CY - 5, wg1, -X + T, top, ZS - T);
  cast(-X, CY + 5.5, wg0, -X + T, top, wg1, 3, true);
  cast(X - T, CY - 5, ZN + T, X, top, ZS - T);
  const towers = [
    [-25.6, -64.4],
    [25.6, -64.4],
    [-25.6, -109.6],
    [25.6, -109.6],
  ];
  const nearTower = (x, z, pad = 5.0) =>
    towers.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < pad);
  const gateZone = (x, z) =>
    (z > ZS - 4 && Math.abs(x) < 9.5) || (x < -X + 4 && Math.abs(z - WG) < 6);
  // the outer edge: a machicolated band on corbels, and merlons on it
  const edges = [
    { a0: -X, a1: X, fixed: ZS, axis: "x", out: 1 },
    { a0: -X, a1: X, fixed: ZN, axis: "x", out: -1 },
    { a0: ZN, a1: ZS, fixed: -X, axis: "z", out: -1 },
    { a0: ZN, a1: ZS, fixed: X, axis: "z", out: 1 },
  ];
  for (const e of edges) {
    const P = (a, d) =>
      e.axis === "x" ? [a, e.fixed + d * e.out] : [e.fixed + d * e.out, a];
    for (let a = e.a0 + 0.5; a < e.a1 - 0.5; a += 1.0) {
      const [x, z] = P(a + 0.5, 0.3);
      if (nearTower(x, z) || gateZone(x, z)) {
        continue;
      }
      const [ax, az] = P(a, 0),
        [bx, bz] = P(a + 1.0, 0.6);
      const x0 = Math.min(ax, bx),
        x1 = Math.max(ax, bx),
        z0 = Math.min(az, bz),
        z1 = Math.max(az, bz);
      deco(x0, top - 0.8, z0, x1, top + 0.05, z1); // the band
      const cw = 0.3,
        c0 = e.axis === "x" ? [a + 0.35, a + 0.35 + cw] : null;
      if (e.axis === "x") {
        deco(
          a + 0.35,
          top - 1.9,
          Math.min(e.fixed, e.fixed + 0.55 * e.out),
          a + 0.35 + cw,
          top - 0.8,
          Math.max(e.fixed, e.fixed + 0.55 * e.out)
        );
      } else {
        deco(
          Math.min(e.fixed, e.fixed + 0.55 * e.out),
          top - 1.9,
          a + 0.35,
          Math.max(e.fixed, e.fixed + 0.55 * e.out),
          top - 0.8,
          a + 0.35 + cw
        );
      }
      void c0;
    }
    for (let a = e.a0 + 0.6; a < e.a1 - 1.0; a += 2.0) {
      const [x, z] = P(a + 0.5, 0.3);
      if (nearTower(x, z, 5.4) || gateZone(x, z)) {
        continue;
      }
      const [ax, az] = P(a, -0.1),
        [bx, bz] = P(a + 1.0, 0.6);
      cast(
        Math.min(ax, bx),
        top,
        Math.min(az, bz),
        Math.max(ax, bx),
        top + 1.3,
        Math.max(az, bz),
        2,
        false,
        { cast: false }
      );
    }
  }
  // a parapet along the inside of the wall-walk, open where the stairs come up
  const stairGap = (x, z) =>
    Math.abs(Math.abs(x) - (X - T / 2)) < 2 && z < -81.5 && z > -91.0;
  for (const [x0, z0, x1, z1] of [
    [-X + T, ZS - T, X - T, ZS - T + 0.45],
    [-X + T, ZN + T - 0.45, X - T, ZN + T],
    [-X + T - 0.45, ZN + T, -X + T, ZS - T],
    [X - T, ZN + T, X - T + 0.45, ZS - T],
  ]) {
    const along = x1 - x0 > z1 - z0,
      L = along ? x1 - x0 : z1 - z0,
      n = Math.round(L / 3);
    for (let i = 0; i < n; i += 1) {
      const s0 = (along ? x0 : z0) + (i * L) / n,
        s1 = s0 + L / n - 0.02;
      const bx = along ? [s0, z0, s1, z1] : [x0, s0, x1, s1],
        mx = (bx[0] + bx[2]) / 2,
        mz = (bx[1] + bx[3]) / 2;
      if (stairGap(mx, mz)) {
        continue;
      }
      cast(bx[0], top, bx[1], bx[2], top + 0.9, bx[3], 2, false, {
        cast: false,
      });
    }
  }
  // buttresses down the outer faces
  for (const x of [-16, -11, 11, 16]) {
    cast(x - 0.9, CY - 5, ZS, x + 0.9, top - 3, ZS + 1.3);
    rbox(B, [x, top - 2.6, ZS + 0.5], [0.9, 0.75, 0.6], [0.6, 0, 0], {
      tile: "castle",
    });
  }
  for (const x of [-16, -6, 6, 16]) {
    cast(x - 0.9, CY - 5, ZN - 1.3, x + 0.9, top - 3, ZN);
  }
  for (const z of [-78, -86]) {
    cast(-X - 1.3, CY - 5, z - 0.9, -X, top - 3, z + 0.9);
  }
  for (const z of [-78, -88, -98]) {
    cast(X, CY - 5, z - 0.9, X + 1.3, top - 3, z + 0.9);
  }
  // arrow slits and a few lit windows down the outer faces
  for (let a = -X + 4; a < X - 3; a += 4) {
    if (Math.abs(a) > 11) {
      decal(BDec, [a, CY + 4.5, ZS], [0, 0, 1], 0.9, 1.8, "slit");
    }
  }
  for (let a = ZN + 6; a < ZS - 5; a += 6) {
    if (Math.abs(a - WG) > 6) {
      decal(BDec, [-X, CY + 4.5, a], [-1, 0, 0], 0.9, 1.8, "slit");
    }
    decal(BDec, [X, CY + 4.5, a], [1, 0, 0], 0.9, 1.8, "slit");
  }
  // --- the corner towers: battered drums, a string course, a corbelled parapet, merlons, a verdigris spire, a flag ---
  const C0 = [0, -87];
  for (const [cx, cz] of towers) {
    B.prism(cx, cz, CY - 6, CY + 17, 4.6, 4.3, 12, {
      tile: "castle",
      top: false,
      scale: 3,
      nv: 5,
    });
    B.prism(cx, cz, CY + 8.4, CY + 8.8, 4.62, 4.62, 12, {
      tile: "castleTop",
      top: true,
      scale: 2,
    });
    B.prism(cx, cz, CY + 17, CY + 17.9, 4.3, 4.95, 12, {
      tile: "castle",
      capTile: "castleTop",
      scale: 3,
    });
    for (let k = 0; k < 12; k += 1) {
      const a = ((k + 0.5) / 12) * Math.PI * 2;
      B.prism(
        cx + Math.cos(a) * 4.62,
        cz + Math.sin(a) * 4.62,
        CY + 17.9,
        CY + 19.2,
        0.55,
        0.55,
        4,
        { tile: "castle", a0: a + Math.PI / 4, scale: 2 }
      );
    }
    B.prism(cx, cz, CY + 18.6, CY + 31, 4.8, 0.0, 12, {
      tile: "roofTeal",
      uRep: 8,
      vRep: 6,
    });
    B.prism(cx, cz, CY + 18.6, CY + 18.9, 4.85, 4.8, 12, {
      tile: "bronze",
      top: false,
      uRep: 6,
      vRep: 0.2,
    });
    B.prism(cx, cz, CY + 30.6, CY + 33.4, 0.13, 0.03, 4, { tile: "iron" });
    const out = Math.atan2(cz - C0[1], cx - C0[0]),
      ox = Math.cos(out),
      oz = Math.sin(out);
    // a flag: a short pole off the finial, the banner hanging from it
    rbox(
      B,
      [cx + ox * 0.8, CY + 33.05, cz + oz * 0.8],
      [0.04, 0.04, 0.8],
      [0, Math.atan2(ox, oz), 0],
      { tile: "iron" }
    );
    {
      const F = (u, y) => [cx + ox * u, y, cz + oz * u];
      BD.patch(
        F(0.2, CY + 31.0),
        F(1.5, CY + 31.0),
        F(1.5, CY + 33.0),
        F(0.2, CY + 33.0),
        {
          tile: "banner",
          nu: 1,
          nv: 1,
          uRep: 1,
          vRep: 1,
          want: norm(cross([0, 1, 0], [ox, 0, oz])),
        }
      );
    }
    W.cyl(cx, cz, 4.6, CY - 6, CY + 19.2);
    W.casters.push({
      x0: cx - 3.2,
      y0: CY + 18.6,
      z0: cz - 3.2,
      x1: cx + 3.2,
      y1: CY + 25,
      z1: cz + 3.2,
    });
    for (const [da, y, t] of [
      [-0.55, CY + 5, "castleWin"],
      [0, CY + 11.5, "castleWin"],
      [0.55, CY + 5, "castleWin"],
      [0, CY + 1.5, "slit"],
      [-0.8, CY + 13, "slit"],
      [0.8, CY + 13, "slit"],
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    ] as any[]) {
      const k = Math.round(((out + da) / (Math.PI * 2)) * 12 - 0.5),
        a = ((k + 0.5) / 12) * Math.PI * 2,
        rr = (4.6 - (0.3 * (y - CY + 6)) / 23) * Math.cos(Math.PI / 12) + 0.03;
      decal(
        BDec,
        [cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr],
        [Math.cos(a), 0, Math.sin(a)],
        1.1,
        2.3,
        t,
        t === "castleWin" ? GLOW : undefined
      );
    }
  }
  // --- the gatehouse ---
  const GZ0 = ZS - 0.2,
    GZ1 = ZS + 6.4;
  for (const s of [-1, 1]) {
    const xa = s < 0 ? -8.6 : 2.8,
      xb = s < 0 ? -2.8 : 8.6;
    cast(xa, CY - 5, GZ0, xb, CY + 15, GZ1);
    deco(xa - 0.4, CY + 14, GZ0, xb + 0.4, CY + 15, GZ1 + 0.4);
    for (let a = xa + 0.4; a < xb - 0.3; a += 0.9) {
      deco(a, CY + 13.0, GZ1, a + 0.3, CY + 14, GZ1 + 0.4);
    }
    for (let a = xa - 0.3; a < xb; a += 1.6) {
      cast(a, CY + 15, GZ1 - 0.25, a + 0.9, CY + 16.4, GZ1 + 0.4, 2, false, {
        cast: false,
      });
    }
    for (let a = GZ0 + 0.4; a < GZ1 - 0.6; a += 1.6) {
      const xo = s < 0 ? xa - 0.4 : xb - 0.3;
      cast(xo, CY + 15, a, xo + 0.7, CY + 16.4, a + 0.9, 2, false, {
        cast: false,
      });
    }
    decal(BD, [s * 5.7, CY + 8.0, GZ1 + 0.03], [0, 0, 1], 2.8, 7.6, "banner", {
      k: 1.05,
    });
    decal(
      BDec,
      [s * 5.7, CY + 12.4, GZ1],
      [0, 0, 1],
      0.9,
      1.9,
      "castleWin",
      GLOW
    );
    decal(
      BDec,
      [s < 0 ? xa : xb, CY + 7, (GZ0 + GZ1) / 2],
      [s, 0, 0],
      0.9,
      1.8,
      "slit"
    );
    brazier(B, W, fires, s * 5.8, CY, GZ1 + 3.2, 1.2);
  }
  cast(-2.8, CY + 6.5, GZ0, 2.8, CY + 15, GZ1, 3, true);
  for (let a = -2.8; a < 2.6; a += 0.9) {
    deco(a + 0.1, CY + 13.0, GZ1, a + 0.4, CY + 14, GZ1 + 0.4);
  }
  deco(-2.8, CY + 14, GZ1, 2.8, CY + 15, GZ1 + 0.4);
  // the pointed arch: spandrels in the top corners of the opening, front and back
  const archSpandrels = (zf, nz, hw, ys, yt) => {
    for (const s of [-1, 1]) {
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      const pts = [];
      for (let i = 0; i <= 7; i += 1) {
        const t = i / 7,
          k = (Math.PI / 2) * 0.86;
        pts.push([
          s * (hw - (hw * (1 - Math.cos(t * k))) / (1 - Math.cos(k))),
          ys + ((yt - ys) * Math.sin(t * k)) / Math.sin(k),
          zf + nz * 0.01,
        ]);
      }
      const corner = [s * hw, yt, zf + nz * 0.01];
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
  };
  archSpandrels(GZ1, 1, 2.8, CY + 3.9, CY + 6.5);
  archSpandrels(ZS - T, -1, 2.8, CY + 3.9, CY + 6.5);
  BD.patch(
    [-2.8, CY + 3.4, ZS + 2.4],
    [2.8, CY + 3.4, ZS + 2.4],
    [2.8, CY + 6.5, ZS + 2.4],
    [-2.8, CY + 6.5, ZS + 2.4],
    { tile: "portcullis", nu: 2, nv: 1, uRep: 2.8, vRep: 1 }
  );
  for (const s of [-1, 1]) {
    fires.push({
      p: [s * 2.62, CY + 2.9, ZS - 0.9],
      w: 0.35,
      h: 0.5,
      dir: [1, 0, 0],
    });
    B.box(
      s * 2.8 - 0.2 * (s > 0 ? 1 : 0),
      CY + 2.5,
      ZS - 1.05,
      s * 2.8 + 0.2 * (s < 0 ? 1 : 0),
      CY + 2.75,
      ZS - 0.75,
      { tile: "iron" }
    );
    W.lights.push({
      p: [s * 2.0, CY + 3.1, ZS - 0.9],
      col: new THREE.Color("#ff9a48"),
      k: 1.3,
      r: 6.5,
    });
  }
  decal(BD, [0, CY + 9.8, ZS - T - 0.03], [0, 0, -1], 2.6, 4.6, "banner", {
    k: 1.05,
  });
  // --- the west gate: two towers out over the gorge's edge, the arch between them, the bridge coming straight in ---
  const WX0 = -X - 4.6,
    WX1 = -X + 0.2;
  for (const [za, zb] of [
    [wg0 - 2.6, wg0],
    [wg1, wg1 + 2.6],
  ]) {
    cast(WX0, CY - 6, za, WX1, CY + 13, zb);
    deco(WX0 - 0.4, CY + 12, za - 0.4, WX1, CY + 13, zb + 0.4);
    for (let a = za - 0.3; a < zb; a += 1.5) {
      cast(WX0 - 0.4, CY + 13, a, WX0 + 0.3, CY + 14.3, a + 0.8, 2, false, {
        cast: false,
      });
    }
    for (let a = za + 0.4; a < zb - 0.3; a += 0.9) {
      deco(WX0 - 0.4, CY + 11, a, WX0, CY + 12, a + 0.3);
    }
    decal(
      BD,
      [WX0 - 0.03, CY + 6.6, (za + zb) / 2],
      [-1, 0, 0],
      2.0,
      6.2,
      "banner",
      { k: 1.05 }
    );
    decal(
      BDec,
      [WX0, CY + 10.4, (za + zb) / 2],
      [-1, 0, 0],
      0.8,
      1.7,
      "castleWin",
      GLOW
    );
  }
  cast(WX0, CY + 5.5, wg0, WX1, CY + 13, wg1, 3, true);
  for (let a = wg0; a < wg1 - 0.5; a += 1.5) {
    cast(WX0 - 0.4, CY + 13, a + 0.2, WX0 + 0.3, CY + 14.3, a + 1.0, 2, false, {
      cast: false,
    });
  }
  deco(WX0 - 0.4, CY + 12, wg0, WX0, CY + 13, wg1);
  for (const [xf, nx] of [
    [WX0, -1],
    [-X + T, 1],
  ]) {
    for (const s of [-1, 1]) {
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      const pts = [];
      for (let i = 0; i <= 7; i += 1) {
        const tt = i / 7,
          k = (Math.PI / 2) * 0.86;
        pts.push([
          xf + nx * 0.01,
          CY + 3.4 + (2.1 * Math.sin(tt * k)) / Math.sin(k),
          WG + s * (2.6 - (2.6 * (1 - Math.cos(tt * k))) / (1 - Math.cos(k))),
        ]);
      }
      const corner = [xf + nx * 0.01, CY + 5.5, WG + s * 2.6];
      for (let i = 0; i < 7; i += 1) {
        B.tri(
          corner,
          pts[i],
          pts[i + 1],
          [corner[2] / 3, corner[1] / 3],
          [pts[i][2] / 3, pts[i][1] / 3],
          [pts[i + 1][2] / 3, pts[i + 1][1] / 3],
          "castle",
          { want: [nx, 0, 0] }
        );
      }
    }
  }
  BD.patch(
    [-X - 1.6, CY + 3.0, wg0],
    [-X - 1.6, CY + 3.0, wg1],
    [-X - 1.6, CY + 5.5, wg1],
    [-X - 1.6, CY + 5.5, wg0],
    { tile: "portcullis", nu: 2, nv: 1, uRep: 2.6, vRep: 1 }
  );
  for (const s of [-1, 1]) {
    fires.push({
      p: [-X + 1.5, CY + 2.9, WG + s * 2.42],
      w: 0.35,
      h: 0.5,
      dir: [0, 0, 1],
    });
    W.lights.push({
      p: [-X + 1.5, CY + 3.1, WG + s * 1.8],
      col: new THREE.Color("#ff9a48"),
      k: 1.2,
      r: 6,
    });
  }

  // --- the grand stairs: two flights and a landing inside each side wall, with a parapet on the open side ---
  for (const s of [-1, 1]) {
    const xw = s * (X - T),
      xo = s * (X - T - 3.0),
      xa = Math.min(xw, xo),
      xb = Math.max(xw, xo),
      xp0 = s < 0 ? xb : xa - 0.45,
      xp1 = xp0 + 0.45;
    const n = 11,
      rise = 10 / 22,
      run = 0.56;
    let z = ZS - T - 4.0,
      y = CY;
    const step = (z0, z1, y1) => {
      B.box(xa, CY - 0.5, z0, xb, y1, z1, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 2,
        skip: ["bottom"],
      });
      W.box(xa, CY - 0.5, z0, xb, y1, z1);
      W.box(xp0, y1, z0, xp1, y1 + 0.95, z1, { cast: false });
    };
    // the open side: one masonry wall from the courtyard up to a coping that follows the flight (or lies level on a landing)
    const pxo = s < 0 ? xp1 : xp0,
      pxi = s < 0 ? xp0 : xp1,
      side = (za, ya, zb, yb, level = false) => {
        // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
        const top = (zz) =>
            level
              ? ya + 0.95
              : ya + ((yb - ya) * (za - zz)) / (za - zb) + rise * 0.5 + 0.95,
          lo = (zz) => top(zz) - 1.4;
        const wa = {
          tile: "castle",
          uv: "world",
          uDir: [0, 0, -1],
          vDir: [0, 1, 0],
          scale: 2,
          nu: 3,
          nv: 4,
        };
        B.patch(
          [pxo, CY - 0.5, za],
          [pxo, CY - 0.5, zb],
          [pxo, top(zb), zb],
          [pxo, top(za), za],
          { ...wa, want: [-s, 0, 0] }
        );
        B.patch(
          [pxi, lo(zb), zb],
          [pxi, lo(za), za],
          [pxi, top(za), za],
          [pxi, top(zb), zb],
          { ...wa, nv: 1, want: [s, 0, 0] }
        );
        const c0 = Math.min(pxo, pxi) - 0.06,
          c1 = Math.max(pxo, pxi) + 0.06;
        B.patch(
          [c0, top(za) + 0.12, za],
          [c1, top(za) + 0.12, za],
          [c1, top(zb) + 0.12, zb],
          [c0, top(zb) + 0.12, zb],
          {
            tile: "castleTop",
            nu: 2,
            nv: 1,
            uRep: 0.3,
            vRep: Math.abs(za - zb) / 2,
            want: [0, 1, 0],
          }
        );
        for (const [zz, nz] of [
          [za, 1],
          [zb, -1],
        ]) {
          B.patch(
            [c0, top(zz), zz],
            [c1, top(zz), zz],
            [c1, top(zz) + 0.12, zz],
            [c0, top(zz) + 0.12, zz],
            {
              tile: "stone",
              nu: 1,
              nv: 1,
              uRep: 0.3,
              vRep: 0.1,
              want: [0, 0, nz],
            }
          );
        }
        for (const [xx, nx] of [
          [c0, -1],
          [c1, 1],
        ]) {
          B.patch(
            [xx, top(za), za],
            [xx, top(zb), zb],
            [xx, top(zb) + 0.12, zb],
            [xx, top(za) + 0.12, za],
            {
              tile: "stone",
              nu: 2,
              nv: 1,
              uRep: Math.abs(za - zb) / 2,
              vRep: 0.1,
              want: [nx, 0, 0],
            }
          );
        }
        for (const [zz, nz] of [
          [za, 1],
          [zb, -1],
        ]) {
          B.patch(
            [pxo, CY - 0.5, zz],
            [pxi, CY - 0.5, zz],
            [pxi, top(zz), zz],
            [pxo, top(zz), zz],
            {
              tile: "castle",
              nu: 1,
              nv: 3,
              uRep: 0.25,
              vRep: (top(zz) - CY) / 2,
              want: [0, 0, nz],
            }
          );
        }
      };
    for (let flight = 0; flight < 2; flight += 1) {
      const z0 = z,
        y0 = y;
      for (let i = 0; i < n; i += 1) {
        y += rise;
        step(z - run, z, y);
        z -= run;
      }
      side(z0, y0, z, y);
      if (flight === 0) {
        step(z - 3.0, z, y);
        side(z, y, z - 3.0, y, true);
        decal(
          BDec,
          [xw, y + 2.4, z - 1.5],
          [-s, 0, 0],
          0.9,
          1.9,
          "castleWin",
          GLOW
        );
        brazier(B, W, fires, xw - s * 0.6, y, z - 1.5, 0.7);
        z -= 3.0;
      }
    }
    // the head of the stair: a landing level with the wall-walk (open to it on the wall side), walled at its end
    step(z - 2.0, z, y);
    side(z, y, z - 2.0, y, true);
    B.box(xa, y, z - 2.45, xb, y + 0.95, z - 2.0, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 2,
    });
    W.box(xa, y, z - 2.45, xb, y + 0.95, z - 2.0);
    B.box(xa - 0.06, y + 0.95, z - 2.51, xb + 0.06, y + 1.07, z - 1.94, {
      tile: "stone",
      scale: 2,
    });
    W.box(xp0, y, z - 2.0, xp1, y + 0.95, z, { cast: false });
    // a blind arch under the first flight
    decal(
      BDec,
      [s < 0 ? xb : xa, CY + 1.45, ZS - T - 8.5],
      [-s, 0, 0],
      1.6,
      2.5,
      "gate"
    );
  }
  // --- the bell tower, its belfry open on four sides (the bell itself is a moving mesh: main.js) ---
  const bx0 = 14,
    bx1 = 19.6,
    bz0 = -99,
    bz1 = -93.4,
    bcx = (bx0 + bx1) / 2,
    bcz = (bz0 + bz1) / 2;
  cast(bx0, CY - 0.5, bz0, bx1, CY + 17, bz1);
  deco(bx0 - 0.25, CY + 8, bz0 - 0.25, bx1 + 0.25, CY + 8.4, bz1 + 0.25);
  deco(bx0 - 0.3, CY + 16.6, bz0 - 0.3, bx1 + 0.3, CY + 17.2, bz1 + 0.3);
  for (const [px, pz] of [
    [bx0, bz0],
    [bx1 - 0.9, bz0],
    [bx0, bz1 - 0.9],
    [bx1 - 0.9, bz1 - 0.9],
  ]) {
    cast(px, CY + 17, pz, px + 0.9, CY + 22.6, pz + 0.9, 2);
  }
  cast(
    bx0 - 0.3,
    CY + 22.6,
    bz0 - 0.3,
    bx1 + 0.3,
    CY + 23.4,
    bz1 + 0.3,
    2,
    true
  );
  B.prism(bcx, bcz, CY + 23.4, CY + 30.5, 4.2, 0.0, 4, {
    tile: "roofTeal",
    a0: Math.PI / 4,
    uRep: 4,
    vRep: 4,
  });
  B.prism(bcx, bcz, CY + 30.2, CY + 32.4, 0.12, 0.02, 4, { tile: "iron" });
  B.box(bx0 + 0.2, CY + 21.9, bcz - 0.12, bx1 - 0.2, CY + 22.2, bcz + 0.12, {
    tile: "wood",
  });
  decal(BDec, [bcx, CY + 1.25, bz1], [0, 0, 1], 1.2, 2.5, "door");
  for (const y of [CY + 5, CY + 11.5]) {
    decal(BDec, [bcx, y, bz1], [0, 0, 1], 0.9, 1.9, "castleWin", GLOW);
  }
  // --- the courtyard: a well, braziers, a cart, hay, a weapon rack, a training dummy, statues ---
  const wx = -9,
    wz = -75;
  B.prism(wx, wz, CY - 0.3, CY + 0.8, 1.0, 1.0, 8, {
    tile: "stone",
    top: false,
  });
  for (let k = 0; k < 8; k += 1) {
    const a = (k / 8) * Math.PI * 2,
      b = ((k + 1) / 8) * Math.PI * 2,
      O = (t, rr) => [wx + Math.cos(t) * rr, CY + 0.8, wz + Math.sin(t) * rr];
    B.patch(O(a, 1.0), O(b, 1.0), O(b, 0.72), O(a, 0.72), {
      tile: "stone",
      nu: 1,
      nv: 1,
      uRep: 1,
      vRep: 0.2,
      want: [0, 1, 0],
    });
    const I0 = O(a, 0.72),
      I1 = O(b, 0.72);
    B.patch(add(I0, [0, -1.0, 0]), add(I1, [0, -1.0, 0]), I1, I0, {
      tile: "stone",
      nu: 1,
      nv: 1,
      uRep: 0.6,
      vRep: 0.5,
      want: [-Math.cos((a + b) / 2), 0, -Math.sin((a + b) / 2)],
    });
  }
  B.prism(wx, wz, CY - 0.25, CY - 0.2, 0.72, 0.72, 8, {
    tile: "water",
    hint: { k: 0.5 },
  });
  for (const s of [-1, 1]) {
    B.box(
      wx + s * 0.9 - 0.08,
      CY + 0.8,
      wz - 0.08,
      wx + s * 0.9 + 0.08,
      CY + 2.6,
      wz + 0.08,
      { tile: "wood" }
    );
    W.cyl(wx + s * 0.9, wz, 0.1, CY + 0.8, CY + 2.6);
  }
  B.box(wx - 1.05, CY + 2.5, wz - 0.07, wx + 1.05, CY + 2.66, wz + 0.07, {
    tile: "wood",
  });
  B.prism(wx + 0.3, wz, CY + 1.9, CY + 2.3, 0.18, 0.2, 6, { tile: "barrel" });
  W.cyl(wx, wz, 1.0, CY - 0.3, CY + 0.8, { ri: 0.72, innerTop: CY - 0.2 });
  for (const s of [-1, 1]) {
    brazier(B, W, fires, s * 9.5, CY, -79, 1.0);
  }
  cart(B, W, 9.5, -73, CY);
  for (const [x, z, h] of [
    [14.6, -74.2, 0.8],
    [14.6, -75.4, 0.8],
    [14.6, -74.8, 1.6],
    [16.2, -74.6, 0.8],
  ]) {
    B.box(x - 0.6, CY + h - 0.8, z - 0.45, x + 0.6, CY + h, z + 0.45, {
      tile: "hay",
      skip: ["bottom"],
    });
    W.box(x - 0.6, CY + h - 0.8, z - 0.45, x + 0.6, CY + h, z + 0.45);
  }
  // a weapon rack and a straw training dummy
  {
    const x = 6.5,
      z = -78.5;
    B.box(x - 1.2, CY, z - 0.1, x - 1.05, CY + 1.6, z + 0.1, { tile: "wood" });
    B.box(x + 1.05, CY, z - 0.1, x + 1.2, CY + 1.6, z + 0.1, { tile: "wood" });
    B.box(x - 1.2, CY + 1.4, z - 0.08, x + 1.2, CY + 1.55, z + 0.08, {
      tile: "wood",
    });
    for (let i = 0; i < 5; i += 1) {
      const sx = x - 0.85 + i * 0.42;
      rbox(B, [sx, CY + 1.25, z + 0.12], [0.03, 1.2, 0.03], [0.12, 0, 0], {
        tile: "wood",
      });
      B.prism(sx, z + 0.26, CY + 2.35, CY + 2.6, 0.06, 0.0, 4, {
        tile: "iron",
      });
    }
    W.box(x - 1.2, CY, z - 0.3, x + 1.2, CY + 1.6, z + 0.3);
  }
  {
    const x = 3.5,
      z = -76;
    B.prism(x, z, CY, CY + 1.9, 0.07, 0.07, 5, { tile: "wood" });
    B.prism(x, z, CY + 0.8, CY + 1.6, 0.3, 0.26, 6, { tile: "sack" });
    B.prism(x, z, CY + 1.6, CY + 1.95, 0.16, 0.14, 6, { tile: "sack" });
    rbox(B, [x, CY + 1.45, z], [0.7, 0.05, 0.05], [0, 0, 0], { tile: "wood" });
    W.cyl(x, z, 0.32, CY, CY + 1.9);
  }
  // stone knights either side of the keep door
  for (const s of [-1, 1]) {
    statue(B, W, s * 4.9, CY, -82.4);
  }
  // the bell's place
  return {
    wallTop: top,
    wellTop: [wx, CY + 0.8, wz],
    bell: new THREE.Vector3(bcx, CY + 21.9, bcz),
  };
}
// a cart with two spoked wheels
function wheel(B, c, r, axis = "x") {
  const n0 = B.count;
  B.prism(0, 0, -0.07, 0.07, r, r, 10, { tile: "wood", uRep: 2, vRep: 0.2 });
  for (let v = n0; v < B.count; v += 1) {
    const k = v * 3,
      x = B.p[k],
      y = B.p[k + 1],
      z = B.p[k + 2];
    const nx = B.n[k],
      ny = B.n[k + 1],
      nz = B.n[k + 2];
    if (axis === "x") {
      B.p[k] = c[0] + y;
      B.p[k + 1] = c[1] + z;
      B.p[k + 2] = c[2] + x;
      B.n[k] = ny;
      B.n[k + 1] = nz;
      B.n[k + 2] = nx;
    } else {
      B.p[k] = c[0] + x;
      B.p[k + 1] = c[1] + z;
      B.p[k + 2] = c[2] + y;
      B.n[k] = nx;
      B.n[k + 1] = nz;
      B.n[k + 2] = ny;
    }
  }
}
function cart(B, W, x, z, y = 0) {
  const g = y || W.H(x, z);
  B.box(x - 0.8, g + 0.55, z - 1.3, x + 0.8, g + 0.65, z + 1.3, {
    tile: "planks",
  });
  for (const s of [-1, 1]) {
    B.box(
      x + s * 0.8 - 0.05,
      g + 0.65,
      z - 1.3,
      x + s * 0.8 + 0.05,
      g + 1.05,
      z + 1.3,
      { tile: "wood" }
    );
  }
  B.box(x - 0.8, g + 0.65, z - 1.35, x + 0.8, g + 1.05, z - 1.25, {
    tile: "wood",
  });
  for (const s of [-1, 1]) {
    wheel(B, [x + s * 0.92, g + 0.5, z + 0.2], 0.5, "x");
  }
  rbox(B, [x, g + 0.45, z + 2.0], [0.05, 0.05, 0.8], [0.25, 0, 0], {
    tile: "wood",
  });
  for (const [hx, hz] of [
    [x - 0.4, z - 0.4],
    [x + 0.3, z + 0.5],
  ]) {
    B.box(hx - 0.35, g + 0.65, hz - 0.3, hx + 0.35, g + 1.15, hz + 0.3, {
      tile: "hay",
    });
  }
  W.box(x - 0.95, g, z - 1.35, x + 0.95, g + 1.1, z + 1.35);
}
// a stone knight on a plinth, hands on a sword point-down
function statue(B, W, x, y, z) {
  B.box(x - 0.75, y, z - 0.75, x + 0.75, y + 1.1, z + 0.75, {
    tile: "stone",
    skip: ["bottom"],
  });
  B.box(x - 0.85, y + 1.1, z - 0.85, x + 0.85, y + 1.25, z + 0.85, {
    tile: "stone",
  });
  const b = y + 1.25;
  B.prism(x, z, b, b + 1.5, 0.55, 0.42, 6, { tile: "stone", top: false });
  B.prism(x, z, b + 1.5, b + 2.3, 0.42, 0.5, 6, { tile: "stone" });
  B.prism(x, z, b + 2.3, b + 2.75, 0.2, 0.22, 6, { tile: "stone" });
  B.prism(x, z, b + 2.75, b + 3.0, 0.22, 0.08, 6, { tile: "stone" });
  for (const s of [-1, 1]) {
    B.prism(x + s * 0.55, z, b + 2.05, b + 2.35, 0.2, 0.24, 5, {
      tile: "stone",
    });
  }
  B.box(x - 0.05, b + 0.1, z + 0.5, x + 0.05, b + 1.6, z + 0.56, {
    tile: "stone",
  });
  B.box(x - 0.3, b + 1.55, z + 0.48, x + 0.3, b + 1.65, z + 0.58, {
    tile: "stone",
  });
  B.box(x - 0.12, b + 1.6, z + 0.4, x + 0.12, b + 1.85, z + 0.6, {
    tile: "stone",
  });
  W.box(x - 0.85, y, z - 0.85, x + 0.85, b + 3.0, z + 0.85);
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
  ceil: CY + 9,
  KT: CY + 24,
  door: 2.4,
  doorH: CY + 6,
};
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function keepHall(B, BD, BDec, W, fires) {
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
      // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
      const pts = [];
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
      decal(BDec, [s * x1, CY + 13, z], [s, 0, 0], 1.3, 2.8, "castleWin", GLOW);
    }
  }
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
    B.prism(cx, cz, cy, cy + 0.15, 1.7, 1.7, 8, { tile: "iron", bottom: true });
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
  W.box(-7.4, CY, -99.5, -7.0, CY + 0.5, -88);
  W.rooms.push(R);
  return R;
}

// ---------- the great bridge over the gorge ----------
// A viaduct of dark stone 21 m long and 15 m above the gorge floor: three tall arches on two battered piers, a
// flagged deck between parapets, braziers on the piers, a gate arch at the bluff end with banners.
export const BRIDGE = {
  x0: -52.5,
  x1: -28.6,
  z: -96,
  hw: 2.4,
  piers: [-44, -37],
  top: CY,
};
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function bridge(B, BD, BDec, W, fires) {
  const { x0, x1, z, hw, piers } = BRIDGE,
    zA = z - hw,
    zB = z + hw,
    deck = CY,
    under = deck - 1.3;
  const cast = (a0, y0, b0, a1, y1, b1, sc = 3, solid = true) => {
    B.box(a0, y0, b0, a1, y1, b1, {
      tiles: { side: "castle", top: "castleTop" },
      scale: sc,
      skip: ["bottom"],
    });
    if (solid) {
      W.box(a0, y0, b0, a1, y1, b1);
    }
  };
  cast(x0, under, zA, x1, deck, zB);
  B.box(x0, under - 0.01, zA, x1, under, zB, {
    tile: "castle",
    skip: ["top", "n", "s", "e", "w"],
  });
  for (const [za, zb] of [
    [zA, zA + 0.45],
    [zB - 0.45, zB],
  ]) {
    cast(x0, deck, za, x1, deck + 0.95, zb, 2);
    B.box(x0, deck + 0.95, za - 0.08, x1, deck + 1.1, zb + 0.08, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 2,
    });
  }
  B.box(x0, under - 0.35, zA - 0.25, x1, under, zB + 0.25, {
    tiles: { side: "castle", top: "castle" },
    scale: 2,
  });
  // the piers: battered, with cutwater points up and down the gorge, standing on the floor
  const floor = -1;
  for (const px of piers) {
    cast(px - 1.1, floor, zA, px + 1.1, under, zB);
    cast(px - 1.6, floor, zA - 0.4, px + 1.6, 4.5, zB + 0.4);
    for (const s of [-1, 1]) {
      B.prism(px, z + s * (hw + 0.4), floor, 4.5, 1.6, 1.25, 4, {
        tile: "castle",
        a0: 0,
        scale: 3,
      });
    }
    deco2(
      B,
      px - 1.25,
      under - 0.9,
      zA - 0.12,
      px + 1.25,
      under - 0.45,
      zB + 0.12
    );
  }
  // the arches between the abutments and the piers, with the spandrels filled in on both faces
  const faces = [
    x0 + 3.0,
    ...piers.flatMap((p) => [p - 1.1, p + 1.1]),
    x1 - 2.0,
  ];
  for (let k = 0; k < faces.length; k += 2) {
    const a = faces[k],
      b = faces[k + 1],
      r = (b - a) / 2,
      c = (a + b) / 2,
      ys = under - 1.0 - r;
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    const pts = [];
    for (let i = 0; i <= 10; i += 1) {
      const th = (Math.PI * i) / 10;
      pts.push([c - r * Math.cos(th), ys + r * Math.sin(th)]);
    }
    for (const [zf, nz] of [
      [zA, -1],
      [zB, 1],
    ]) {
      for (let i = 0; i < 10; i += 1) {
        const corner = i < 5 ? [a, under] : [b, under];
        const A = [corner[0], corner[1], zf],
          P0 = [pts[i][0], pts[i][1], zf],
          P1 = [pts[i + 1][0], pts[i + 1][1], zf];
        B.tri(
          A,
          P0,
          P1,
          [A[0] / 3, A[1] / 3],
          [P0[0] / 3, P0[1] / 3],
          [P1[0] / 3, P1[1] / 3],
          "castle",
          { want: [0, 0, nz] }
        );
      }
      B.tri(
        [a, under, zf],
        [pts[5][0], pts[5][1], zf],
        [b, under, zf],
        [a / 3, under / 3],
        [pts[5][0] / 3, pts[5][1] / 3],
        [b / 3, under / 3],
        "castle",
        { want: [0, 0, nz] }
      );
      // the voussoirs: a ring of lighter stone round the arch
      for (let i = 0; i < 10; i += 1) {
        const q0 = pts[i],
          q1 = pts[i + 1],
          o0 = [c + (q0[0] - c) * 1.12, ys + (q0[1] - ys) * 1.12],
          o1 = [c + (q1[0] - c) * 1.12, ys + (q1[1] - ys) * 1.12];
        BDec.patch(
          [q0[0], q0[1], zf],
          [q1[0], q1[1], zf],
          [o1[0], o1[1], zf],
          [o0[0], o0[1], zf],
          {
            tile: "stone",
            nu: 1,
            nv: 1,
            uRep: 0.5,
            vRep: 0.15,
            want: [0, 0, nz],
          }
        );
      }
    }
    for (let i = 0; i < 10; i += 1) {
      const q0 = pts[i],
        q1 = pts[i + 1],
        mid = [(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2];
      B.patch(
        [q0[0], q0[1], zA],
        [q1[0], q1[1], zA],
        [q1[0], q1[1], zB],
        [q0[0], q0[1], zB],
        {
          tile: "castle",
          nu: 1,
          nv: 2,
          uRep: 0.4,
          vRep: 1.6,
          want: norm([c - mid[0], ys - mid[1], 0]),
        }
      );
    }
  }
  // the abutments at each end, solid up to the deck
  cast(x0, floor, zA, x0 + 3.0, under, zB);
  cast(x1 - 2.0, floor, zA, x1, under, zB);
  // braziers over the piers, and at both ends
  for (const px of [...piers, x0 + 1.4, x1 - 1.0]) {
    for (const s of [-1, 1]) {
      brazier(B, W, fires, px, deck + 1.1, z + s * (hw - 0.22), 0.75);
    }
  }
  // the gate arch at the bluff end
  for (const s of [-1, 1]) {
    cast(
      x0 - 1.4,
      deck - 0.5,
      z + s * (hw + 0.05) - (s > 0 ? 0 : 1.3),
      x0,
      deck + 6.4,
      z + s * (hw + 0.05) + (s > 0 ? 1.3 : 0)
    );
  }
  cast(x0 - 1.4, deck + 5.0, zA - 1.3, x0, deck + 6.4, zB + 1.3, 3);
  for (let a = zA - 1.3; a < zB + 1.2; a += 1.4) {
    cast(x0 - 1.4, deck + 6.4, a, x0, deck + 7.4, a + 0.8, 2, false);
  }
  for (const nx of [1, -1]) {
    decal(
      BD,
      [nx > 0 ? x0 + 0.03 : x0 - 1.43, deck + 5.7, z],
      [nx, 0, 0],
      2.4,
      1.2,
      "banner",
      { k: 1.05 }
    );
  }
  for (const s of [-1, 1]) {
    decal(
      BD,
      [x0 + 0.03, deck + 2.6, z + s * (hw + 0.7)],
      [1, 0, 0],
      1.0,
      3.2,
      "banner",
      { k: 1.05 }
    );
  }
  // the far end lands on the castle terrace, past the corner tower
  return { mid: [(x0 + x1) / 2, deck, z] };
}
function deco2(B, x0, y0, z0, x1, y1, z1) {
  B.box(x0, y0, z0, x1, y1, z1, {
    tiles: { side: "castle", top: "castleTop", bottom: "castle" },
    scale: 2,
  });
}

// glowing mushrooms: a cluster of white stems under bright caps (cyan, magenta or gold)
function mushrooms(B, W, x, z, n = 5, col = "ember", r = Math.random) {
  for (let i = 0; i < n; i += 1) {
    const mx = x + (r() - 0.5) * 1.6,
      mz = z + (r() - 0.5) * 1.6,
      g = W.H(mx, mz) - 0.05,
      s = 0.5 + r() * 0.9;
    B.prism(mx, mz, g, g + 0.35 * s, 0.05 * s, 0.04 * s, 5, {
      tile: "sail",
      top: false,
      hint: { k: 1.2 },
    });
    B.prism(mx, mz, g + 0.32 * s, g + 0.5 * s, 0.22 * s, 0.02, 6, {
      tile: col,
      bottom: true,
      hint: { mode: 2, k: col === "ember" ? 1.0 : 1.5 },
    });
  }
}
// a rack of nets drying by the water
function netRack(B, BD, W, x, z, yaw = 0) {
  const g = W.H(x, z),
    ca = Math.cos(yaw),
    sa = Math.sin(yaw),
    P = (u, y) => [x + ca * u, g + y, z + sa * u];
  for (const u of [-1.4, 1.4]) {
    const [px, , pz] = P(u, 0);
    B.prism(px, pz, g - 0.3, g + 2.0, 0.07, 0.06, 5, { tile: "wood" });
    W.cyl(px, pz, 0.1, g - 0.3, g + 2.0);
  }
  const a = P(-1.5, 1.95),
    b = P(1.5, 1.95);
  B.box(
    Math.min(a[0], b[0]) - 0.04,
    g + 1.9,
    Math.min(a[2], b[2]) - 0.04,
    Math.max(a[0], b[0]) + 0.04,
    g + 2.07,
    Math.max(a[2], b[2]) + 0.04,
    { tile: "wood" }
  );
  BD.patch(P(-1.35, 0.3), P(1.35, 0.3), P(1.35, 1.9), P(-1.35, 1.9), {
    tile: "net",
    nu: 2,
    nv: 1,
    uRep: 1.4,
    vRep: 0.8,
  });
}

// ---------- houses you can go into ----------
// Thick walls (timber framing outside; panelling and warm plaster inside), a real doorway with jambs, a floor,
// a beamed ceiling and the roof. Each wall and the roof is its own fade group, so the camera can see in when
// they're in the way. The room is registered with its lights and windows for the bake and the camera.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function enterable(B, W, o) {
  const {
    x0,
    z0,
    x1,
    z1,
    wallH = 3.0,
    rise = 1.7,
    open = {},
    hi,
    chimney: ch,
  } = o;
  const T = 0.2,
    base = 1.0,
    y0 = base + 0.32,
    y1 = y0 + wallH,
    ids = {
      s: hi * 5 + 1,
      n: hi * 5 + 2,
      e: hi * 5 + 3,
      w: hi * 5 + 4,
      roof: hi * 5 + 5,
    };
  B.fadeId = 0;
  B.box(x0 - 0.12, base - 1.6, z0 - 0.12, x1 + 0.12, y0, z1 + 0.12, {
    tiles: { top: "planks", side: "stone" },
    skip: ["bottom"],
  });
  W.box(x0 - 0.12, base - 1.6, z0 - 0.12, x1 + 0.12, y0, z1 + 0.12, {
    house: hi,
  });
  const rows = [0.8, 1.25, wallH - 2.05],
    doorH = rows[0] + rows[1];
  const faces = {
    s: { o: [x0, y0, z1], u: [1, 0, 0], L: x1 - x0, out: [0, 0, 1] },
    n: { o: [x1, y0, z0], u: [-1, 0, 0], L: x1 - x0, out: [0, 0, -1] },
    e: { o: [x1, y0, z1], u: [0, 0, -1], L: z1 - z0, out: [1, 0, 0] },
    w: { o: [x0, y0, z0], u: [0, 0, 1], L: z1 - z0, out: [-1, 0, 0] },
  };
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const windows = [],
    doors = [];
  // a wall slab between two distances along the face (for the colliders)
  const slab = (f, a0, a1, ya, yb) => {
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    // biome-ignore lint/suspicious/noImplicitAnyLet: pre-existing game code; clean up incrementally
    let bx;
    if (f === "s") {
      bx = [x0 + a0, z1 - T, x0 + a1, z1];
    }
    if (f === "n") {
      bx = [x1 - a1, z0, x1 - a0, z0 + T];
    }
    if (f === "e") {
      bx = [x1 - T, z1 - a1, x1, z1 - a0];
    }
    if (f === "w") {
      bx = [x0, z0 + a0, x0 + T, z0 + a1];
    }
    W.box(bx[0], ya, bx[1], bx[2], yb, bx[3], { house: hi });
  };
  for (const [f, F] of Object.entries(faces)) {
    B.fadeId = ids[f];
    const cols = Math.max(1, Math.round(F.L / 1.25)),
      cw = F.L / cols;
    const ops = (open[f] || []).map((q) => ({
      ...q,
      col: Math.min(cols - 1, Math.floor(q.at * cols)),
    }));
    const inn = mul(F.out, -1),
      oIn = add(add(F.o, mul(F.u, T)), mul(inn, T));
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    let door = null;
    for (let ci = 0; ci < cols; ci += 1) {
      const op = ops.find((q) => q.col === ci);
      for (const side of ["out", "in"]) {
        const O = side === "out" ? F.o : oIn,
          want = side === "out" ? F.out : inn;
        let s0 = ci * cw,
          s1 = (ci + 1) * cw;
        if (side === "in") {
          s0 = Math.max(0, s0 - T);
          s1 = Math.min(F.L - 2 * T, s1 - T);
          if (s1 <= s0) {
            continue;
          }
        }
        let y = y0;
        for (let ri = 0; ri < rows.length; ri += 1) {
          const h = rows[ri];
          if (op?.k === "door" && ri < 2) {
            y += h;
            continue;
          }
          let tile =
              // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
              side === "out" ? "plaster" : ri === 0 ? "wainscot" : "plasterIn",
            uv = "world",
            hint: { mode?: number; k?: number } | undefined;
          if (op?.k === "window" && ri === 1) {
            tile = side === "out" ? "window" : "windowIn";
            uv = "cell";
            if (side === "out") {
              hint = GLOW;
            }
          }
          const A = add(O, mul(F.u, s0)),
            Bq = add(O, mul(F.u, s1));
          A[1] = y;
          Bq[1] = y;
          const pa =
            tile === "wainscot"
              ? { uv: "param", uRep: (s1 - s0) / 1.0, vRep: 1, nv: 1 }
              : {
                  uv,
                  uDir: F.u,
                  vDir: [0, 1, 0],
                  scale: 2,
                  nv: uv === "cell" ? 1 : Math.ceil(h / 1.3),
                };
          B.patch(A, Bq, add(Bq, [0, h, 0]), add(A, [0, h, 0]), {
            tile,
            nu: 1,
            want,
            hint,
            ...pa,
          });
          y += h;
        }
      }
      if (op?.k === "window") {
        const c = add(oIn, mul(F.u, (ci + 0.5) * cw - T));
        c[1] = y0 + rows[0] + rows[1] / 2;
        windows.push({ p: c, n: inn });
      }
      if (op?.k === "door") {
        const s0 = ci * cw,
          s1 = (ci + 1) * cw,
          P0 = add(F.o, mul(F.u, s0)),
          P1 = add(F.o, mul(F.u, s1));
        const I0 = add(P0, mul(inn, T)),
          I1 = add(P1, mul(inn, T)),
          up = (q, h) => [q[0], q[1] + h, q[2]];
        B.patch(P0, I0, up(I0, doorH), up(P0, doorH), {
          tile: "wood",
          want: F.u,
          nu: 1,
          nv: 2,
          uRep: 0.2,
          vRep: 1,
        });
        B.patch(P1, I1, up(I1, doorH), up(P1, doorH), {
          tile: "wood",
          want: mul(F.u, -1),
          nu: 1,
          nv: 2,
          uRep: 0.2,
          vRep: 1,
        });
        B.patch(up(P0, doorH), up(P1, doorH), up(I1, doorH), up(I0, doorH), {
          tile: "wood",
          want: [0, -1, 0],
          nu: 1,
          nv: 1,
          uRep: 0.6,
          vRep: 0.1,
        });
        // a round arch: the top corners of the opening filled in, both faces, and a timber soffit under it
        const ys = y0 + 1.5,
          yt = y0 + doorH,
          wd = len(sub(P1, P0)),
          uu = norm(sub(P1, P0));
        const arc = (Pa, th) => {
          const q = add(Pa, mul(uu, wd / 2 - (wd / 2) * Math.cos(th)));
          q[1] = ys + (yt - ys) * Math.sin(th);
          return q;
        };
        for (const [Pa, nrm, tl] of [
          [P0, F.out, "plaster"],
          [I0, inn, "plasterIn"],
        ]) {
          const Pb = add(Pa, mul(uu, wd)),
            TL = up(Pa, doorH),
            TR = up(Pb, doorH),
            uvq = (q) => [dot(q, uu) / 2, q[1] / 2];
          for (let i = 0; i < 8; i += 1) {
            const a0 = (i / 8) * Math.PI,
              a1 = ((i + 1) / 8) * Math.PI,
              corner = i < 4 ? TL : TR,
              qa = arc(Pa, a0),
              qb = arc(Pa, a1);
            B.tri(corner, qa, qb, uvq(corner), uvq(qa), uvq(qb), tl, {
              want: nrm,
            });
          }
        }
        for (let i = 0; i < 8; i += 1) {
          const a0 = (i / 8) * Math.PI,
            a1 = ((i + 1) / 8) * Math.PI,
            qa = arc(P0, a0),
            qb = arc(P0, a1),
            ia = arc(I0, a0),
            ib = arc(I0, a1);
          const mid = lerp3(qa, qb, 0.5),
            cen = add(lerp3(P0, P1, 0.5), [0, ys - P0[1], 0]);
          B.patch(qa, qb, ib, ia, {
            tile: "wood",
            nu: 1,
            nv: 1,
            uRep: 0.3,
            vRep: 0.1,
            want: norm(sub(cen, mid)),
          });
        }
        door = [s0, s1];
        doors.push({
          center: lerp3(lerp3(P0, P1, 0.5), lerp3(I0, I1, 0.5), 0.5),
          w: cw,
          h: doorH,
          u: F.u,
          out: F.out,
          y0,
          fade: ids[f],
        });
        // a stone step outside
        const st = add(lerp3(P0, P1, 0.5), mul(F.out, 0.43)),
          a = [
            Math.abs(F.u[0]) * 0.8 + Math.abs(F.out[0]) * 0.31,
            0,
            Math.abs(F.u[2]) * 0.8 + Math.abs(F.out[2]) * 0.31,
          ];
        B.fadeId = 0;
        B.box(
          st[0] - a[0],
          base - 0.6,
          st[2] - a[2],
          st[0] + a[0],
          y0,
          st[2] + a[2],
          { tile: "stone", skip: ["bottom"] }
        ); // flush with the floor: no lip at the threshold
        W.box(
          st[0] - a[0],
          base - 0.6,
          st[2] - a[2],
          st[0] + a[0],
          y0,
          st[2] + a[2]
        );
        B.fadeId = ids[f];
      }
    }
    if (door) {
      slab(f, 0, door[0], base, y1);
      slab(f, door[1], F.L, base, y1);
      slab(f, door[0], door[1], y0 + doorH, y1);
    } else {
      slab(f, 0, F.L, base, y1);
    }
  }
  // corner posts and the jetty beam on the outside (they fade with the walls they belong to)
  B.fadeId = ids.s;
  timbers(B, x0, z1 - 0.01, x1, z1, y0, y1);
  // ceiling with beams, the roof, a chimney
  B.fadeId = ids.roof;
  B.patch(
    [x0 + T, y1, z1 - T],
    [x1 - T, y1, z1 - T],
    [x1 - T, y1, z0 + T],
    [x0 + T, y1, z0 + T],
    {
      tile: "planks",
      uv: "world",
      uDir: [1, 0, 0],
      vDir: [0, 0, -1],
      scale: 2,
      want: [0, -1, 0],
      hint: { k: 0.85 },
    }
  );
  const nb = Math.max(2, Math.round((x1 - x0) / 2.2));
  for (let i = 1; i < nb; i += 1) {
    const x = x0 + ((x1 - x0) * i) / nb;
    B.box(x - 0.09, y1 - 0.2, z0 + T, x + 0.09, y1, z1 - T, {
      tile: "wood",
      skip: ["top"],
    });
  }
  W.box(x0, y1, z0, x1, y1 + 0.3, z1, { house: hi });
  gable(B, W, x0, z0, x1, z1, y1, rise, "x", 0.45, "plaster", o.roof ?? "roof");
  if (ch) {
    chimney(B, W, ch, y1, rise);
  }
  B.fadeId = 0;
  const room = {
    hi,
    name: o.name,
    x0: x0 + T,
    z0: z0 + T,
    x1: x1 - T,
    z1: z1 - T,
    y0,
    y1,
    yaw: o.yaw ?? 0.45,
    ids,
    windows,
    doors,
    lights: [],
    amb: new THREE.Color(o.amb ?? "#4a4250"),
    outer: { x0, z0, x1, z1, top: y1 + rise },
    w: 0,
  };
  W.rooms.push(room);
  return room;
}
const light = (room, p, col, k, r) =>
  room.lights.push({ p, col: new THREE.Color(col), k, r });
// the bakery: brick oven, counter, shelves of bread, a table with stools, flour sacks, lanterns
function furnishBakery(B, BDec, W, R, fires, props) {
  // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
  const y0 = R.y0,
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    y1 = R.y1;
  // the oven against the back wall: base, dome, flue, a glowing mouth
  B.box(1.3, y0, -23.8, 3.7, y0 + 0.9, -22.0, {
    tile: "brick",
    skip: ["bottom", "n"],
  });
  B.prism(2.5, -22.9, y0 + 0.9, y0 + 2.0, 1.15, 0.38, 8, {
    tile: "brick",
    uRep: 3,
    vRep: 1,
    a0: Math.PI / 8,
  });
  B.box(2.25, y0 + 1.95, -23.15, 2.75, y1, -22.65, {
    tile: "brick",
    skip: ["bottom", "top"],
  });
  BDec.patch(
    [2.0, y0 + 0.15, -21.98],
    [3.0, y0 + 0.15, -21.98],
    [3.0, y0 + 0.75, -21.98],
    [2.0, y0 + 0.75, -21.98],
    {
      tile: "iron",
      nu: 1,
      nv: 1,
      uRep: 1,
      vRep: 1,
      want: [0, 0, 1],
      hint: { mode: 2, k: 0.25 },
    }
  );
  fires.push({ p: [2.5, y0 + 0.18, -22.02], w: 0.9, h: 0.55, dir: [0, 0, 1] });
  W.box(1.3, y0, -23.8, 3.7, y0 + 2.0, -22.0, { house: R.hi });
  light(R, [2.5, y0 + 0.55, -21.4], "#ff8a3a", 1.6, 4.2);
  // a counter down the west wall with loaves on it
  B.box(-2.8, y0, -23.0, -1.95, y0 + 0.98, -18.6, {
    tiles: { top: "planks", side: "wood" },
    skip: ["bottom"],
  });
  W.box(-2.8, y0, -23.0, -1.95, y0 + 0.98, -18.6, { house: R.hi });
  for (let i = 0; i < 6; i += 1) {
    B.box(
      -2.6,
      y0 + 0.98,
      -22.6 + i * 0.68,
      -2.2,
      y0 + 1.12,
      -22.2 + i * 0.68,
      { tile: "dirt", uv: "cell", cell: 5, hint: { k: 1.4 }, skip: ["bottom"] }
    );
  }
  // shelves of bread on the east wall
  for (const y of [y0 + 0.75, y0 + 1.35, y0 + 1.95]) {
    B.box(4.3, y - 0.05, -23.2, 4.8, y, -19.5, { tile: "wood", skip: [] });
    for (let i = 0; i < 5; i += 1) {
      B.box(4.4, y, -23.0 + i * 0.7, 4.75, y + 0.15, -22.6 + i * 0.7, {
        tile: "dirt",
        uv: "cell",
        cell: 5,
        hint: { k: 1.4 },
        skip: ["bottom"],
      });
    }
  }
  for (const z of [-23.2, -19.55]) {
    B.box(4.3, y0, z, 4.8, y0 + 2.0, z + 0.05, {
      tile: "wood",
      skip: ["bottom"],
    });
  }
  W.box(4.3, y0, -23.2, 4.8, y0 + 2.0, -19.5, { house: R.hi });
  // a table in the middle, stools and cups (the stools and cups are loose)
  B.box(0.2, y0 + 0.78, -20.6, 2.2, y0 + 0.86, -19.2, {
    tiles: { top: "planks", side: "wood" },
  });
  for (const [x, z] of [
    [0.3, -20.5],
    [2.1, -20.5],
    [0.3, -19.3],
    [2.1, -19.3],
  ]) {
    B.box(x - 0.05, y0, z - 0.05, x + 0.05, y0 + 0.78, z + 0.05, {
      tile: "wood",
      skip: ["bottom", "top"],
    });
  }
  W.box(0.2, y0, -20.6, 2.2, y0 + 0.86, -19.2, { house: R.hi });
  for (const [x, z] of [
    [-0.35, -19.9],
    [2.75, -19.9],
    [1.2, -21.15],
  ]) {
    props.push({ kind: "stool", x, y: y0, z });
  }
  for (const [x, z] of [
    [0.7, -19.9],
    [1.3, -19.6],
    [1.8, -20.2],
  ]) {
    props.push({ kind: "cup", x, y: y0 + 0.86, z });
  }
  // flour sacks in the corner, a barrel by the door
  for (const [x, y, z] of [
    [-1.45, 0, -23.35],
    [-0.75, 0, -23.35],
    [-1.1, 0.42, -23.3],
    [-1.5, 0, -22.65],
  ]) {
    props.push({ kind: "sack", x, y: y0 + y, z });
  }
  props.push({ kind: "barrel", x: 3.9, y: y0, z: -18.1 });
  props.push({ kind: "pot", x: -2.35, y: y0, z: -17.9 });
  // a mat inside the door and two lanterns hanging from the beams
  BDec.patch(
    [0.7, y0 + 0.012, -17.45],
    [2.6, y0 + 0.012, -17.45],
    [2.6, y0 + 0.012, -18.9],
    [0.7, y0 + 0.012, -18.9],
    { tile: "rug", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [0, 1, 0] }
  );
  for (const [x, z] of [
    [-0.2, -20.6],
    [3.0, -20.6],
  ]) {
    B.box(x - 0.015, y1 - 0.75, z - 0.015, x + 0.015, y1 - 0.2, z + 0.015, {
      tile: "iron",
    });
    B.prism(x, z, y1 - 1.1, y1 - 0.8, 0.14, 0.17, 4, {
      tile: "lamp",
      a0: Math.PI / 4,
      uRep: 4,
      vRep: 1,
      top: false,
      hint: { mode: 2, k: 1.3 },
    });
    B.prism(x, z, y1 - 0.8, y1 - 0.7, 0.2, 0.02, 4, {
      tile: "iron",
      a0: Math.PI / 4,
    });
    light(R, [x, y1 - 0.95, z], "#ffd08a", 1.15, 5.2);
  }
}

// Tam's cottage: a fireplace, a quilted bed, a bookshelf, a table and two chairs, a chest, a rug
function furnishCottage(B, BDec, W, R, fires, props) {
  // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
  const y0 = R.y0,
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    y1 = R.y1,
    wx = R.x0;
  // fireplace on the west wall: hearth, pillars, mantel, chimney breast, a brick back, logs and fire
  B.box(wx, y0, -21.25, wx + 0.95, y0 + 0.1, -18.75, {
    tile: "stone",
    skip: ["bottom"],
  });
  for (const [za, zb] of [
    [-21.0, -20.5],
    [-19.5, -19.0],
  ]) {
    B.box(wx, y0 + 0.1, za, wx + 0.6, y0 + 1.15, zb, {
      tile: "stone",
      skip: ["bottom"],
    });
  }
  B.box(wx, y0 + 1.15, -21.15, wx + 0.75, y0 + 1.3, -18.85, { tile: "wood" });
  B.box(wx, y0 + 1.3, -20.95, wx + 0.5, y1, -19.05, {
    tile: "stone",
    skip: ["bottom", "top"],
  });
  B.patch(
    [wx + 0.02, y0 + 0.1, -20.5],
    [wx + 0.02, y0 + 0.1, -19.5],
    [wx + 0.02, y0 + 1.15, -19.5],
    [wx + 0.02, y0 + 1.15, -20.5],
    {
      tile: "brick",
      nu: 1,
      nv: 1,
      uRep: 0.8,
      vRep: 1,
      want: [1, 0, 0],
      hint: { k: 0.7 },
    }
  );
  B.patch(
    [wx, y0 + 1.15, -20.5],
    [wx + 0.6, y0 + 1.15, -20.5],
    [wx + 0.6, y0 + 1.15, -19.5],
    [wx, y0 + 1.15, -19.5],
    {
      tile: "stone",
      nu: 1,
      nv: 1,
      uRep: 0.5,
      vRep: 0.5,
      want: [0, -1, 0],
      hint: { k: 0.6 },
    }
  );
  for (const [z, a] of [
    [-20.15, 0.3],
    [-19.85, -0.3],
  ]) {
    B.prism(wx + 0.32, z, y0 + 0.1, y0 + 0.22, 0.07, 0.07, 5, {
      tile: "bark",
      a0: a,
    });
  }
  fires.push({
    p: [wx + 0.3, y0 + 0.12, -20.0],
    w: 0.85,
    h: 0.7,
    dir: [1, 0, 0],
  });
  W.box(wx, y0, -21.0, wx + 0.6, y1, -19.0, { house: R.hi });
  light(R, [wx + 0.9, y0 + 0.6, -20.0], "#ff7a2a", 1.9, 5.5);
  // the bed in the north-east corner
  B.box(-9.6, y0, -22.8, -7.2, y0 + 0.4, -20.7, {
    tile: "wood",
    skip: ["bottom"],
  });
  B.box(-9.55, y0 + 0.4, -22.7, -7.25, y0 + 0.58, -20.75, {
    tiles: { top: "quilt", side: "quilt" },
    skip: ["bottom"],
  });
  B.box(-9.35, y0 + 0.58, -22.65, -7.45, y0 + 0.72, -22.15, {
    tile: "sail",
    skip: ["bottom"],
    hint: { k: 1.1 },
  });
  B.box(-9.6, y0, -22.8, -7.2, y0 + 1.05, -22.66, {
    tile: "wood",
    skip: ["bottom"],
  });
  W.box(-9.6, y0, -22.8, -7.2, y0 + 0.58, -20.7, { house: R.hi });
  // chest at the foot of the bed
  B.box(-9.2, y0, -20.55, -7.8, y0 + 0.5, -20.0, {
    tiles: { top: "wood", side: "crate" },
    uv: "cell",
    cell: 9,
    skip: ["bottom"],
  });
  W.box(-9.2, y0, -20.55, -7.8, y0 + 0.5, -20.0, { house: R.hi });
  // a bookshelf on the north wall
  B.box(-12.9, y0, -22.8, -10.9, y0 + 2.0, -22.42, {
    tiles: { s: "books", side: "wood", top: "wood" },
    uv: "cell",
    cell: 9,
    skip: ["bottom"],
  });
  W.box(-12.9, y0, -22.8, -10.9, y0 + 2.0, -22.42, { house: R.hi });
  // a table with a candle, two chairs, cups; a rug underneath
  BDec.patch(
    [-13.0, y0 + 0.012, -18.4],
    [-9.6, y0 + 0.012, -18.4],
    [-9.6, y0 + 0.012, -21.0],
    [-13.0, y0 + 0.012, -21.0],
    { tile: "rug", nu: 1, nv: 1, uRep: 1, vRep: 1, want: [0, 1, 0] }
  );
  B.box(-11.9, y0 + 0.76, -20.3, -10.3, y0 + 0.84, -19.3, {
    tiles: { top: "planks", side: "wood" },
  });
  for (const [x, z] of [
    [-11.8, -20.2],
    [-10.4, -20.2],
    [-11.8, -19.4],
    [-10.4, -19.4],
  ]) {
    B.box(x - 0.05, y0, z - 0.05, x + 0.05, y0 + 0.76, z + 0.05, {
      tile: "wood",
      skip: ["bottom", "top"],
    });
  }
  W.box(-11.9, y0, -20.3, -10.3, y0 + 0.84, -19.3, { house: R.hi });
  B.prism(-11.1, -19.8, y0 + 0.84, y0 + 0.98, 0.035, 0.035, 5, {
    tile: "sail",
    hint: { k: 1.2 },
  });
  B.prism(-11.1, -19.8, y0 + 0.98, y0 + 1.03, 0.012, 0.0, 4, {
    tile: "lamp",
    hint: { mode: 2, k: 1.8 },
  });
  light(R, [-11.1, y0 + 1.15, -19.8], "#ffcc80", 0.9, 3.8);
  props.push(
    { kind: "chair", x: -12.45, y: y0, z: -19.8, rot: Math.PI / 2 },
    { kind: "chair", x: -9.75, y: y0, z: -19.8, rot: -Math.PI / 2 }
  );
  for (const [x, z] of [
    [-11.5, -19.6],
    [-10.7, -20.0],
  ]) {
    props.push({ kind: "cup", x, y: y0 + 0.84, z });
  }
  for (const [x, z] of [
    [-13.9, -21.9],
    [-13.5, -22.35],
  ]) {
    props.push({ kind: "pot", x, y: y0, z });
  }
  props.push({ kind: "crate", x: -7.65, y: y0, z: -18.0, s: 0.6 });
}

// ---------- baking: light per vertex ----------
// Moonlight (with shadows), the night sky, a violet fill from the south, and the warm pools round every
// lantern, brazier and torch (W.lights). Indoors: the room's own fires and candles, a little moonlight
// through the windows.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
export function bake(B, W) {
  const P = B.p,
    N = B.n,
    Hn = B.h,
    out = new Float32Array(P.length);
  // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
  const sky = LIGHT.sky,
    // biome-ignore lint/style/useDestructuring: pre-existing game code; clean up incrementally
    skyK = LIGHT.skyK;
  const cache = new Map();
  for (let v = 0; v < P.length / 3; v += 1) {
    const p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    let n = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]];
    const mode = Hn[v * 2],
      k = Hn[v * 2 + 1];
    if (mode === 2) {
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      out[v * 3] = out[v * 3 + 1] = out[v * 3 + 2] = k;
      continue;
    }
    if (mode === 1) {
      n = norm([n[0] * 0.25, 1, n[2] * 0.25]); // foliage: lit like a soft blob
    }
    const key =
      p.map((q) => Math.round(q * 50)).join(",") +
      "|" +
      n.map((q) => Math.round(q * 20)).join(",") +
      "|" +
      mode;
    let L = cache.get(key);
    if (!L) {
      const ndl = Math.max(0, dot(n, [SUN.x, SUN.y, SUN.z]));
      const lit = ndl > 0 && W.sunlit(add(p, mul(n, 0.06)));
      const sunAmt = ndl * (lit ? 1 : 0) * LIGHT.sunK;
      let amb = skyK * (0.72 + 0.28 * n[1]);
      const fill =
        Math.max(
          0,
          dot(n, [LIGHT.fillDir.x, LIGHT.fillDir.y, LIGHT.fillDir.z])
        ) * LIGHT.fillK;
      const bounce =
        Math.max(0, -n[1]) * LIGHT.bounceK +
        Math.max(0, 1 - Math.abs(n[1])) * LIGHT.bounceK * 0.5;
      // ambient occlusion: walls get darker toward the ground, the ground darker against walls
      let ao = 1;
      if (Math.abs(n[1]) < 0.6) {
        ao *= 0.68 + 0.32 * sm(0, 1.3, p[1] - W.H(p[0], p[2]));
      }
      if (n[1] > 0.6) {
        for (const b of W.boxes) {
          if (b.y1 < p[1] + 0.3 || b.y0 > p[1] + 0.2) {
            continue;
          }
          const dx = Math.max(b.x0 - p[0], 0, p[0] - b.x1),
            dz = Math.max(b.z0 - p[2], 0, p[2] - b.z1);
          if (dx > 1.4 || dz > 1.4) {
            continue;
          }
          const d = Math.hypot(dx, dz);
          if (d < 1.4) {
            ao *= 0.7 + 0.3 * sm(0, 1.4, d);
          }
        }
      }
      if (mode === 1) {
        ao *= 0.8 + 0.25 * clamp((p[1] - W.H(p[0], p[2])) / 4, 0, 1);
      }
      amb *= ao;
      const room = W.rooms.find(
        (r) =>
          p[0] > r.x0 - 0.06 &&
          p[0] < r.x1 + 0.06 &&
          p[2] > r.z0 - 0.06 &&
          p[2] < r.z1 + 0.06 &&
          p[1] > r.y0 - 0.1 &&
          p[1] < r.y1 + 0.06
      );
      if (room) {
        const C = [room.amb.r, room.amb.g, room.amb.b].map(
          // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
          (v) => v * (0.8 + 0.2 * n[1]) * ao
        );
        for (const l of room.lights) {
          const d = sub(l.p, p),
            dist = len(d) || 1e-3,
            att = Math.max(0, 1 - dist / l.r) ** 2,
            // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
            ndl = Math.max(0, dot(n, mul(d, 1 / dist))) * 0.8 + 0.2;
          C[0] += l.col.r * l.k * att * ndl;
          C[1] += l.col.g * l.k * att * ndl;
          C[2] += l.col.b * l.k * att * ndl;
        }
        for (const wd of room.windows) {
          const d = sub(wd.p, p),
            dist = len(d) || 1e-3,
            att = Math.max(0, 1 - dist / 4.0) ** 2,
            face = Math.max(0, dot(n, mul(d, 1 / dist)));
          // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
          const k =
            0.2 *
            att *
            (0.3 + 0.7 * face) *
            (dot(mul(d, -1 / dist), wd.n) > -0.2 ? 1 : 0.3);
          C[0] += 0.55 * k;
          C[1] += 0.62 * k;
          C[2] += 0.95 * k;
        }
        // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
        L = C.map((v, c) => v + LIGHT.sun[["r", "g", "b"][c]] * sunAmt * 0.9);
      } else {
        L = [0, 1, 2].map((c) => {
          const ch = ["r", "g", "b"][c];
          return (
            sky[ch] * amb +
            LIGHT.sun[ch] * sunAmt * (0.75 + 0.25 * ao) +
            LIGHT.fill[ch] * fill +
            LIGHT.bounce[ch] * bounce
          );
        });
        for (const l of W.lights) {
          const dx = l.p[0] - p[0],
            dy = l.p[1] - p[1],
            dz = l.p[2] - p[2];
          if (Math.abs(dx) > l.r || Math.abs(dz) > l.r) {
            continue;
          }
          const dist = Math.hypot(dx, dy, dz) || 1e-3;
          if (dist > l.r) {
            continue;
          }
          const att = (1 - dist / l.r) ** 2,
            f =
              Math.max(0, (n[0] * dx + n[1] * dy + n[2] * dz) / dist) * 0.85 +
              0.15;
          L[0] += l.col.r * l.k * att * f;
          L[1] += l.col.g * l.k * att * f;
          L[2] += l.col.b * l.k * att * f;
        }
      }
      cache.set(key, L);
    }
    out[v * 3] = L[0] * k;
    out[v * 3 + 1] = L[1] * k;
    out[v * 3 + 2] = L[2] * k;
  }
  return out;
}

// ---------- the whole place ----------
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
export function buildLevel(scene) {
  const W = new World();
  const B = new Builder(),
    BD = new Builder(),
    BW = new Builder(),
    BDec = new Builder();
  const r = rng(2024);
  const atlas = makeAtlas();
  PROPS = [];
  CHIMNEYS.length = 0;

  buildTerrain(B, W);

  // --- the village round the square ---
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const fires = [];
  const cottage = enterable(B, W, {
    hi: 0,
    name: "TAM'S COTTAGE",
    roof: "roofRed",
    x0: -15,
    z0: -23,
    x1: -7,
    z1: -17,
    rise: 2.4,
    chimney: [-14.55, -20],
    amb: "#3e3846",
    yaw: 0.5,
    open: {
      s: [
        { at: 0.1, k: "window" },
        { at: 0.45, k: "door" },
        { at: 0.8, k: "window" },
      ],
      e: [{ at: 0.5, k: "window" }],
      n: [{ at: 0.2, k: "window" }],
    },
  });
  // the bakery stands on the south side of the square, facing it (it used to stand where the avenue to the Grand Stair is)
  const bakery = enterable(B, W, {
    hi: 1,
    name: "THE BAKERY",
    roof: "roof",
    x0: -9,
    z0: 7,
    x1: -1,
    z1: 14,
    wallH: 3.4,
    rise: 2.6,
    chimney: [-6.5, 13.1],
    amb: "#463a34",
    yaw: 0.4 + Math.PI,
    open: {
      n: [
        { at: 0.15, k: "window" },
        { at: 0.55, k: "door" },
        { at: 0.85, k: "window" },
      ],
      e: [
        { at: 0.3, k: "window" },
        { at: 0.7, k: "window" },
      ],
    },
  });
  const tavern = house(B, W, {
    roof: "roofPlum",
    x0: -19.5,
    z0: -12,
    x1: -14.5,
    z1: -6,
    ridge: "z",
    rise: 2.9,
    chimney: [-18.7, -9.5],
    open: {
      e: [
        { at: 0.25, k: "window" },
        { at: 0.75, k: "door" },
      ],
      s: [{ at: 0.3, k: "window" }],
      n: [{ at: 0.5, k: "window" }],
    },
  });
  house(B, W, {
    roof: "roofTeal",
    x0: 6.5,
    z0: -24,
    x1: 11.5,
    z1: -18.5,
    wallH: 3.4,
    rise: 3.0,
    chimney: [10.6, -21.2],
    open: {
      s: [
        { at: 0.15, k: "window" },
        { at: 0.55, k: "door" },
        { at: 0.9, k: "window" },
      ],
      w: [{ at: 0.5, k: "window" }],
    },
  });
  house(B, W, {
    roof: "roofRed",
    x0: -19.5,
    z0: 7,
    x1: -14,
    z1: 11.5,
    rise: 2.7,
    chimney: [-15.0, 9.2],
    open: {
      n: [
        { at: 0.3, k: "window" },
        { at: 0.7, k: "door" },
      ],
      e: [{ at: 0.5, k: "window" }],
      s: [{ at: 0.5, k: "window" }],
    },
  });
  house(B, W, {
    roof: "roofPlum",
    x0: 6.5,
    z0: 7,
    x1: 11,
    z1: 11.5,
    ridge: "z",
    rise: 2.7,
    chimney: [10.2, 9.2],
    open: {
      n: [{ at: 0.5, k: "door" }],
      w: [
        { at: 0.3, k: "window" },
        { at: 0.75, k: "window" },
      ],
    },
  });
  // signs hung on brackets beside the doors
  const sign = (x, y, z, name, axis) => {
    const w = 0.75,
      A = axis === "x" ? [x - 0.03, y, z - w / 2] : [x - w / 2, y, z + 0.03];
    const quad = (o) => {
      const Bq = axis === "x" ? add(A, [o, 0, w]) : add(A, [w, 0, o]);
      const A2 = axis === "x" ? add(A, [o, 0, 0]) : add(A, [0, 0, o]);
      BDec.patch(A2, Bq, add(Bq, [0, w, 0]), add(A2, [0, w, 0]), {
        tile: name,
        uv: "cell",
        nu: 1,
        nv: 1,
        want: axis === "x" ? [o > 0 ? 1 : -1, 0, 0] : [0, 0, o > 0 ? 1 : -1],
      });
    };
    quad(0.06);
    quad(-0.0);
  };
  B.box(-4.46, 4.25, 6.28, -4.38, 4.33, 6.95, { tile: "iron" });
  B.box(-4.84, 4.21, 6.32, -4.0, 4.25, 6.36, { tile: "iron" });
  const ty = tavern.y0 + 2.55;
  B.box(-15.3, ty + 0.04, -5.9, -15.22, ty + 0.12, -5.25, { tile: "iron" });
  B.box(-15.68, ty, -5.33, -14.84, ty + 0.04, -5.29, { tile: "iron" });
  const signs = [
    { pivot: [-4.42, 4.21, 6.34], tile: "signBread" },
    { pivot: [-15.26, ty, -5.31], tile: "signTankard" },
  ];

  furnishCottage(B, BDec, W, cottage, fires, PROPS);
  {
    // the bakery's furniture, laid out for its old spot, turned to face the square from its new one
    const t = halfTurn(-2, -5),
      nF = fires.length,
      nP = PROPS.length,
      nL = bakery.lights.length;
    furnishBakery(t.B(B), t.B(BDec), t.W(W), bakery, fires, PROPS);
    for (const f of fires.slice(nF)) {
      f.p = t.P(f.p);
      f.dir = t.V(f.dir);
    }
    for (const q of PROPS.slice(nP)) {
      q.x = t.X(q.x);
      q.z = t.Z(q.z);
      if (q.rot !== null) {
        q.rot += Math.PI;
      }
    }
    for (const l of bakery.lights.slice(nL)) {
      l.p = t.P(l.p);
    }
  }

  // --- the old granary (flat roof, climb the crates) ---
  B.box(6.5, 0.4, -14, 10.5, 4.05, -9.5, {
    tiles: { side: "stone", top: "planks" },
    skip: ["bottom"],
  });
  W.box(6.5, 0.4, -14, 10.5, 4.05, -9.5);
  BDec.patch(
    [6.47, 1.0, -12.4],
    [6.47, 1.0, -11.15],
    [6.47, 3.0, -11.15],
    [6.47, 3.0, -12.4],
    { tile: "doorArch", uv: "cell", nu: 1, nv: 1, want: [-1, 0, 0] }
  );
  crate(B, W, 8.0, 1.0, -8.85, 1, { mass: 140 });
  crate(B, W, 8.0, 2.0, -8.85, 1, { mass: 140 });
  crate(B, W, 8.0, 1.0, -7.8, 1, { mass: 140 });
  crate(B, W, 9.6, 1.0, -8.9, 0.8);
  barrel(B, W, 5.7, 1.0, -9.0);
  barrel(B, W, 5.75, 1.0, -10.0);
  crate(B, W, 9.0, 4.05, -13.2, 0.8);

  // --- the fountain in the square ---
  const fx = 0,
    fz = -4;
  B.prism(fx, fz, 0.6, 1.55, 2.4, 2.4, 8, {
    tile: "stone",
    top: false,
    a0: Math.PI / 8,
  });
  B.prism(fx, fz, 1.55, 1.62, 2.5, 2.5, 8, {
    tile: "stone",
    top: false,
    a0: Math.PI / 8,
  });
  for (let k = 0; k < 8; k += 1) {
    const a = Math.PI / 8 + (k / 8) * Math.PI * 2,
      b = Math.PI / 8 + ((k + 1) / 8) * Math.PI * 2;
    const O = (t, rr) => [fx + Math.cos(t) * rr, 1.62, fz + Math.sin(t) * rr];
    B.patch(O(a, 2.5), O(b, 2.5), O(b, 2.05), O(a, 2.05), {
      tile: "stone",
      nu: 1,
      nv: 1,
      uRep: 1,
      vRep: 0.25,
      want: [0, 1, 0],
    });
    const I0 = [fx + Math.cos(a) * 2.05, 1.62, fz + Math.sin(a) * 2.05],
      I1 = [fx + Math.cos(b) * 2.05, 1.62, fz + Math.sin(b) * 2.05];
    B.patch(add(I0, [0, -0.6, 0]), add(I1, [0, -0.6, 0]), I1, I0, {
      tile: "stone",
      nu: 1,
      nv: 1,
      uRep: 0.8,
      vRep: 0.3,
      want: [-Math.cos((a + b) / 2), 0, -Math.sin((a + b) / 2)],
    });
  }
  B.prism(fx, fz, 0.9, 1.18, 2.05, 2.05, 8, {
    tile: "stone",
    a0: Math.PI / 8,
    hint: { k: 0.8 },
  }); // the basin floor, well clear of the cobbles under it
  B.prism(fx, fz, 1.0, 2.35, 0.36, 0.3, 8, { tile: "stone", top: false });
  B.prism(fx, fz, 2.25, 2.55, 0.45, 0.95, 8, {
    tile: "stone",
    a0: Math.PI / 8,
  });
  B.prism(fx, fz, 2.55, 2.95, 0.16, 0.05, 6, { tile: "stone" });
  BW.prism(fx, fz, 1.36, 1.36, 2.05, 2.05, 8, {
    tile: "water",
    a0: Math.PI / 8,
    uRep: 2,
  });
  BW.prism(fx, fz, 2.5, 2.5, 0.88, 0.88, 8, {
    tile: "water",
    a0: Math.PI / 8,
    uRep: 1,
  });
  W.cyl(fx, fz, 2.5, 0.5, 1.62, { ri: 2.05, innerTop: 1.18 });
  W.cyl(fx, fz, 0.42, 0.5, 2.25);
  W.cyl(fx, fz, 0.95, 2.25, 2.55);
  W.casters.push({
    x0: fx - 0.7,
    y0: 2.25,
    z0: fz - 0.7,
    x1: fx + 0.7,
    y1: 2.55,
    z1: fz + 0.7,
  });

  // --- the market stall ---
  const sx = -7,
    sz = -6.2;
  B.box(sx - 1.6, 1.0, sz - 0.4, sx + 1.6, 2.0, sz + 0.4, {
    tiles: { side: "planks", top: "wood" },
  });
  W.box(sx - 1.6, 1.0, sz - 0.4, sx + 1.6, 2.0, sz + 0.4);
  for (const [px, pz] of [
    [sx - 1.75, sz - 1.4],
    [sx + 1.75, sz - 1.4],
    [sx - 1.75, sz + 0.55],
    [sx + 1.75, sz + 0.55],
  ]) {
    B.prism(px, pz, 1.0, 3.25, 0.08, 0.08, 4, {
      tile: "wood",
      a0: Math.PI / 4,
    });
    W.cyl(px, pz, 0.12, 1.0, 3.3);
  }
  BD.patch(
    [sx - 2.0, 2.75, sz + 1.0],
    [sx + 2.0, 2.75, sz + 1.0],
    [sx + 2.0, 3.4, sz - 1.6],
    [sx - 2.0, 3.4, sz - 1.6],
    { tile: "awning", nu: 3, nv: 1, uRep: 2, vRep: 1, hint: { k: 1.05 } }
  );
  W.box(sx - 2.0, 2.7, sz - 1.6, sx + 2.0, 3.4, sz + 1.0, { solid: false });
  for (let i = 0; i < 5; i += 1) {
    PROPS.push({ kind: "loaf", x: sx - 1.12 + i * 0.55, y: 2.0, z: sz + 0.02 });
  }
  sign(sx - 0.37, 1.12, sz + 0.4, "signBread", "z");
  crate(B, W, sx + 2.6, 1.0, sz - 0.6, 0.8);
  crate(B, W, sx + 2.6, 1.8, sz - 0.6, 0.6);
  barrel(B, W, sx - 2.6, 1.0, sz - 0.9);
  // a candle lantern on the stall
  B.prism(sx + 1.2, sz, 2.0, 2.3, 0.1, 0.12, 4, {
    tile: "lamp",
    a0: Math.PI / 4,
    top: false,
    hint: { mode: 2, k: 1.3 },
  });
  W.lights.push({
    p: [sx + 1.2, 2.5, sz + 0.4],
    col: new THREE.Color("#ffb060"),
    k: 1.0,
    r: 5,
  });

  // --- benches and lanterns ---
  for (const [bx, bz] of [
    [3.6, 0.4],
    [-3.6, 0.4],
  ]) {
    B.box(bx - 1.0, 1.42, bz - 0.25, bx + 1.0, 1.52, bz + 0.25, {
      tile: "planks",
    });
    for (const lx of [-0.75, 0.75]) {
      B.box(bx + lx - 0.12, 1.0, bz - 0.22, bx + lx + 0.12, 1.42, bz + 0.22, {
        tile: "stone",
        skip: ["bottom", "top"],
      });
    }
    W.box(bx - 1.0, 1.0, bz - 0.25, bx + 1.0, 1.52, bz + 0.25);
  }
  for (const [x, z] of [
    [-10.5, -15.6],
    [-10.5, 4.5],
    [5.0, 4.5],
    [0.2, 9.8],
    [3.6, 9.8],
    [-21.6, -18.3],
    [-24.6, -19.9],
    [-44, -16.6],
    [-57.6, -30.5],
    [-61.0, -41.0],
  ]) {
    lamp(B, W, x, z);
  }
  lamp(B, W, -2.9, 26.9, 1.15);

  // weed beds in front of the houses
  for (const [x0, x1, z0, z1] of [
    [-14.9, -13.75, -16.85, -16.1],
    [-9.6, -8.4, -16.85, -16.1],
    [-8.6, -7.4, 5.75, 6.5],
    [-2.6, -1.4, 5.75, 6.5],
  ]) {
    B.box(x0, 1.0, z0, x1, 1.35, z1, {
      tiles: { side: "stone", top: "flowers" },
      skip: ["bottom"],
    });
    W.box(x0, 1.0, z0, x1, 1.35, z1);
  }

  // --- the stairs up to the mill terrace ---
  const steps = 9,
    sx0 = 9.6,
    sx1 = 14.0,
    rise = 3.0 / steps,
    run = (sx1 - sx0) / steps;
  for (let i = 0; i < steps; i += 1) {
    const xa = sx0 + i * run,
      xb = xa + run,
      top = 1.0 + (i + 1) * rise;
    B.box(xa, 0.4, -5.7, xb, top, -2.3, {
      tile: "stone",
      skip: ["bottom", "e"],
    });
    W.box(xa, 0.4, -5.7, xb + (i === steps - 1 ? 0.5 : 0), top, -2.3);
    for (const [z0, z1] of [
      [-6.15, -5.7],
      [-2.3, -1.85],
    ]) {
      B.box(xa, 0.4, z0, xb, top + 0.55, z1, {
        tile: "stone",
        skip: ["bottom"],
      });
      W.box(xa, 0.4, z0, xb, top + 0.55, z1);
    }
  }

  // --- the terrace: the old mill with its torn sails, a fence, crates ---
  const mx = 25,
    mz = -13,
    mb = W.H(mx, mz) - 0.3;
  B.prism(mx, mz, mb, mb + 7.2, 2.6, 1.85, 8, {
    tile: (_k) => "stone",
    top: false,
    nv: 4,
    a0: Math.PI / 8,
  });
  {
    const a = Math.PI / 8 + (4 / 8) * Math.PI * 2,
      b = Math.PI / 8 + (3 / 8) * Math.PI * 2;
    const midA = (a + b) / 2,
      out = [Math.cos(midA), 0, Math.sin(midA)],
      side = [-out[2], 0, out[0]];
    const ap = (y) =>
      (2.6 - (0.75 * (y - mb)) / 7.2) * Math.cos(Math.PI / 8) + 0.03;
    const y0 = mb + 0.32,
      y1 = y0 + 2.2;
    const c0 = [mx + out[0] * ap(y0), y0, mz + out[2] * ap(y0)],
      c1 = [mx + out[0] * ap(y1), y1, mz + out[2] * ap(y1)];
    BDec.patch(
      add(c0, mul(side, 0.65)),
      add(c0, mul(side, -0.65)),
      add(c1, mul(side, -0.65)),
      add(c1, mul(side, 0.65)),
      { tile: "doorArch", uv: "cell", nu: 1, nv: 1, want: out }
    );
  }
  B.prism(mx, mz, mb + 7.2, mb + 7.45, 2.15, 2.15, 8, {
    tile: "wood",
    a0: Math.PI / 8,
    top: false,
  });
  B.prism(mx, mz, mb + 7.45, mb + 10.6, 2.3, 0.05, 8, {
    tile: "roofRed",
    a0: Math.PI / 8,
    uRep: 4,
    vRep: 1.5,
  });
  W.cyl(mx, mz, 2.55, mb, mb + 10);
  const hub = new THREE.Vector3(mx, mb + 7.0, mz + 2.35);
  B.box(mx - 0.3, mb + 6.7, mz + 1.6, mx + 0.3, mb + 7.3, mz + 2.3, {
    tile: "wood",
  });
  for (const [x0, z0, x1, z1] of [
    [14.6, -24, 14.75, -15.5],
    [14.6, -1.2, 14.75, 1.5],
  ]) {
    const n = Math.round((z1 - z0) / 1.6);
    for (let i = 0; i <= n; i += 1) {
      const z = z0 + ((z1 - z0) * i) / n,
        g = W.H(14.7, z);
      B.box(14.55, g - 0.2, z - 0.08, 14.8, g + 1.05, z + 0.08, {
        tile: "wood",
        skip: ["bottom"],
      });
    }
    for (const y of [0.45, 0.85]) {
      const g = W.H(14.7, (z0 + z1) / 2);
      B.box(x0, g + y, z0, x1, g + y + 0.1, z1, { tile: "wood" });
    }
    W.box(
      x0 - 0.05,
      W.H(14.7, z0) - 0.5,
      z0,
      x1 + 0.05,
      W.H(14.7, z0) + 1.0,
      z1
    );
  }
  crate(B, W, 21.5, W.H(21.5, -17.5), -17.5);
  crate(B, W, 22.6, W.H(22.6, -17.6), -17.6, 0.9);
  barrel(B, W, 21.6, W.H(21.6, -16.2), -16.2);
  // a bench at the terrace's edge, off the path to the bridge, looking out to the tower
  for (const [bx, bz] of [[26.0, 1.3]]) {
    const g = W.H(bx, bz);
    B.box(bx - 1, g + 0.42, bz - 0.25, bx + 1, g + 0.52, bz + 0.25, {
      tile: "planks",
    });
    for (const lx of [-0.75, 0.75]) {
      B.box(
        bx + lx - 0.1,
        g - 0.1,
        bz - 0.2,
        bx + lx + 0.1,
        g + 0.42,
        bz + 0.2,
        { tile: "wood", skip: ["bottom"] }
      );
    }
    W.box(bx - 1, g, bz - 0.25, bx + 1, g + 0.52, bz + 0.25);
  }

  // --- the jetty out into the mere ---
  const deck = 1.15;
  B.box(0.5, deck - 0.22, 10.2, 3.5, deck, 24.0, {
    tiles: { top: "planks", side: "wood", bottom: "wood" },
  });
  B.box(-3.5, deck - 0.22, 24.0, 7.5, deck, 27.6, {
    tiles: { top: "planks", side: "wood", bottom: "wood" },
  });
  W.box(0.5, deck - 0.22, 10.2, 3.5, deck, 24.0);
  W.box(-3.5, deck - 0.22, 24.0, 7.5, deck, 27.6);
  for (let z = 12; z <= 24; z += 3) {
    for (const x of [0.6, 3.4]) {
      B.prism(x, z, -3.5, deck + 0.25, 0.14, 0.14, 6, { tile: "wood" });
      W.cyl(x, z, 0.16, -3.5, deck + 0.25);
    }
  }
  for (const [x, z] of [
    [-3.4, 24.1],
    [-3.4, 27.5],
    [7.4, 24.1],
    [7.4, 27.5],
    [2, 27.5],
    [-0.8, 27.5],
    [4.8, 27.5],
  ]) {
    B.prism(x, z, -3.5, deck + 0.3, 0.16, 0.16, 6, { tile: "wood" });
    W.cyl(x, z, 0.18, -3.5, deck + 0.3);
  }
  for (const [x, z] of [
    [-2.6, 24.6],
    [6.6, 24.6],
  ]) {
    B.prism(x, z, deck, deck + 0.4, 0.16, 0.13, 6, { tile: "iron" });
    B.prism(x, z, deck + 0.4, deck + 0.48, 0.2, 0.2, 6, { tile: "iron" });
    W.cyl(x, z, 0.2, deck, deck + 0.48);
  }
  crate(B, W, 4.3, deck, 25.0, 0.9);
  crate(B, W, 5.25, deck, 25.05, 0.9);
  crate(B, W, 4.75, deck + 0.9, 25.0, 0.8);
  barrel(B, W, 3.2, deck, 25.0);
  barrel(B, W, 1.2, deck, 22.8);
  {
    const g = W.H(-0.4, 10.6);
    B.prism(-0.4, 10.6, g - 0.3, g + 2.5, 0.08, 0.07, 5, { tile: "wood" });
    W.cyl(-0.4, 10.6, 0.12, g - 0.3, g + 2.5);
    B.box(-0.45, g + 2.3, 10.56, 0.5, g + 2.38, 10.64, { tile: "wood" });
    signs.push({ pivot: [0.1, g + 2.3, 10.6], tile: "signFish" });
  }

  // --- the drowned stones out in the mere, and boulders ---
  const pillars = [
    [-8.5, 17.8, 1.0],
    [-11.7, 20.4, 1.6],
    [-15.2, 22.4, 2.2],
    [-18.8, 23.6, 2.85],
  ];
  for (const [x, z, top] of pillars) {
    const g = W.H(x, z) - 0.3;
    B.prism(x, z, g, top, 1.05, 0.85, 7, {
      tile: "seaRock",
      capTile: "stone",
      uRep: 3,
      vRep: 1,
    });
    W.cyl(x, z, 0.88, g, top);
  }
  for (const [x, z, s, h] of [
    [10.5, 19.5, 1.4, 2.0],
    [-23, 15.5, 1.8, 2.6],
    [24, 16.5, 1.6, 2.2],
    [-27, 9, 1.4, 1.6],
    [30, 12, 2.2, 2.8],
    [-4.5, 15.5, 0.8, 0.9],
    [8.5, 14.2, 0.7, 0.8],
  ]) {
    rock(B, W, x, z, s, h, "seaRock", r);
  }
  for (const [x, z, s, h] of [
    [-29.5, 0.8, 1.6, 2.0],
    [-19, 2.5, 0.9, 0.9],
    [19, -22, 1.2, 1.4],
    [32, -9, 1.3, 1.5],
    [-43, -41, 1.4, 1.8],
    [-36, -50, 1.6, 2.0],
    [-41, -58, 1.3, 1.5],
    [-38, -27, 1.0, 1.2],
    [-44.5, -30, 1.2, 1.4],
  ]) {
    rock(B, W, x, z, s, h, "rock", r);
  }

  // --- the west hill: the graveyard; the keep road with its gibbet; the keep on its crag ---
  const gy = graveyard(B, BD, BDec, W, fires, r);
  gibbet(B, BD, W, -55.5, -27.5);
  const keep = castle(B, BD, BDec, W, fires);
  const hall = keepHall(B, BD, BDec, W, fires);
  const stair = grandStair(B, BD, BDec, W, fires);
  const br = bridge(B, BD, BDec, W, fires);
  // the gorge under the bridge: glowing mushrooms, rocks, dead trees
  for (const [x, z, n, c] of [
    [-40, -30, 6, "ember"],
    [-37, -44, 5, "roofPlum"],
    [-42, -52, 6, "bronze"],
    [-39, -62, 5, "ember"],
    [-44, -36, 4, "roofPlum"],
    [-35.5, -27, 4, "bronze"],
    [-38, -70, 6, "roofPlum"],
    [-34, -33, 3, "ember"],
    [-35, -8.5, 3, "ember"],
    [-38, -1.6, 3, "roofPlum"],
    [-30.8, -13.4, 3, "bronze"],
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  ] as any[]) {
    mushrooms(B, W, x, z, n, c, r);
  }
  // by the water: reeds already; a rack of nets, a hay cart by the granary, a notice board in the square
  netRack(B, BD, W, -16.2, 13.8, 0.15);
  netRack(B, BD, W, 11.8, 13.0, -0.2);
  cart(B, W, 11.8, -7.6);
  for (const [x, z, h] of [
    [12.6, -12.6, 0.8],
    [12.6, -13.8, 0.8],
    [12.6, -13.2, 1.6],
  ]) {
    const g = W.H(x, z);
    B.box(x - 0.45, g + h - 0.8, z - 0.6, x + 0.45, g + h, z + 0.6, {
      tile: "hay",
      skip: ["bottom"],
    });
    W.box(x - 0.45, g + h - 0.8, z - 0.6, x + 0.45, g + h, z + 0.6);
  }
  {
    const x = -11.7,
      z = -1.5;
    for (const dz of [-0.8, 0.8]) {
      B.box(x - 0.06, 1.0, z + dz - 0.06, x + 0.06, 2.5, z + dz + 0.06, {
        tile: "wood",
      });
    }
    B.box(x - 0.08, 1.4, z - 1.0, x + 0.08, 2.4, z + 1.0, { tile: "planks" });
    noticeRoof(B, x, z);
    W.box(x - 0.1, 1.0, z - 1.0, x + 0.1, 2.5, z + 1.0);
    decal(BDec, [x + 0.08, 2.0, z - 0.45], [1, 0, 0], 0.5, 0.6, "sail");
    decal(BDec, [x + 0.08, 1.95, z + 0.4], [1, 0, 0], 0.5, 0.5, "signSkull");
  }

  // --- trees: dead ones in the village and the graveyard, black firs on the ridges (placements only: trees.js
  //     builds each one on its own, so it can be felled) ---
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const TREES = [];
  const tree = (_B_, _BD_, _W_, x, z, s, _r?) =>
    TREES.push({ variant: "tree", x, z, s });
  const pine = (_BD_, _W_, x, z, s, _r?) =>
    TREES.push({ variant: "pine", x, z, s });
  const deadTree = (_BD_, _W_, x, z, s, _r?) =>
    TREES.push({ variant: "dead", x, z, s });
  for (const [x, z, s] of [
    [-12.8, 3.2, 1.0],
    [-20, -1.5, 1.1],
    [-24.5, 5, 1.0],
    [-21.8, -20.2, 1.0],
    [-22, 8, 0.9],
    [-18.5, -20.5, 0.9],
    [18, -19, 1.0],
    [29.5, -20, 1.1],
    [19.5, -1.0, 0.85],
    [-16.5, -4.5, 0.85],
    [-33.2, -12.6, 1.1],
    [-37.6, -1.9, 1.0],
    [-11.2, 15.2, 1.0],
    [-12.5, 12.4, 0.9],
    [7, 13.4, 0.9],
    [14.5, 12.2, 1.0],
    [21, 10.8, 0.9],
    [-22.5, 12.5, 1.0],
  ]) {
    tree(B, BD, W, x, z, s, r);
  }
  for (const [x, z, s] of [
    [-36, 4, 1.2],
    [36, -20, 1.2],
    [38.5, -16, 1.1],
    [36, 2, 1.0],
    [32, -14, 0.9],
    [35, -40, 1.3],
    [32, -47, 1.2],
    [38, -30, 1.1],
    [36, -55, 1.2],
    [39, -68, 1.3],
    [-66, -52, 1.3],
    [-53, -54, 1.2],
    [-66, -64, 1.1],
    [-53, -70, 1.3],
    [-67, -78, 1.2],
    [-64, -96, 1.3],
    [-54, -100, 1.1],
    [-48, -14, 1.1],
    [-58, -16, 1.2],
    [-66, -24, 1.1],
    [-50, -12, 1.0],
    [-55, -34, 1.1],
    [-66, -40, 1.2],
    [24.5, -31, 1.0],
    [26, -40, 1.1],
    [24, -49, 1.2],
    [-25, -33, 1.1],
    [-26, -43, 1.2],
    [-24.5, -51, 1.0],
    [27, -58, 1.1],
  ]) {
    pine(BD, W, x, z, s, r);
  }
  for (const [x, z, s] of [
    [-33, -34.5, 1.1],
    [-40, -25, 1.0],
    [-41, -48, 1.2],
    [-37.5, -57, 1.1],
    [-43, -66, 1.2],
    [-52.5, -45.5, 0.9],
  ]) {
    deadTree(BD, W, x, z, s, r);
  }
  for (const [x, z, s] of [
    [-10.4, -16.2, 0.8],
    [-11.5, 5.2, 1.0],
    [-13.4, -8.2, 1.0],
    [16, -9, 1.0],
    [23, -5, 1.1],
    [-22, -4.5, 1.0],
    [33, -16.5, 1.0],
    [15.5, 3.5, 0.9],
    [-30, -3.5, 0.9],
  ]) {
    bush(BD, W, x, z, s, r);
  }
  for (let x = -24; x < 26; x += 2.6) {
    if ((x > -0.5 && x < 4.5) || (x > -10.5 && x < -0.5)) {
      continue;
    }
    const z = 12.2 + r() * 2.2;
    if (W.H(x, z) > 0.4 || W.H(x, z) < -0.9) {
      continue;
    }
    reeds(BD, W, x + (r() - 0.5), z, 0.8 + r() * 0.5, r);
  }

  // --- the Stargazer's tower on the mill terrace (tower.js): its own builders, baked outside / inside apart ---
  const TB = new Builder(),
    TI = new Builder();
  const tower = wizardTower({
    B: TB,
    BI: TI,
    BD,
    BDec,
    W,
    fires,
    rbox,
    decal,
    lamp,
    GLOW,
  });

  // --- the mere ---
  // one sheet out to the horizon: 4 m cells round the valley, each further one a little bigger (so the texture
  // never jumps from fine to smeared at a seam); the bed under it is the valley's ground, then far.js's
  const graded = (lo, hi, a, b) => {
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    const out = [];
    for (let v = a; v <= b + 1e-6; v += 4) {
      out.push(v);
    }
    let st = 4,
      v = b;
    while (v < hi) {
      st *= 1.16;
      v = Math.min(hi, v + st);
      out.push(v);
    }
    st = 4;
    v = a;
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    const neg = [];
    while (v > lo) {
      st *= 1.16;
      v = Math.max(lo, v - st);
      neg.push(v);
    }
    return [...neg.reverse(), ...out];
  };
  const wx = graded(-1000, 1000, -120, 120),
    wz = graded(10, 1000, 10, 160).filter((z) => z >= 10);
  for (let j = 0; j < wz.length - 1; j += 1) {
    for (let i = 0; i < wx.length - 1; i += 1) {
      const x0 = wx[i],
        x1 = wx[i + 1],
        z0 = wz[j],
        z1 = wz[j + 1];
      BW.patch(
        [x0, WATER_Y, z1],
        [x1, WATER_Y, z1],
        [x1, WATER_Y, z0],
        [x0, WATER_Y, z0],
        {
          tile: "water",
          nu: 1,
          nv: 1,
          uv: "world",
          uDir: [1, 0, 0],
          vDir: [0, 0, -1],
          scale: 4,
          want: [0, 1, 0],
        }
      );
    }
  }

  // --- bake and make meshes ---
  const levelMat = mat({ map: atlas, tiled: true, mode: "prelit", fade: true });
  const dsMat = mat({
    map: atlas,
    tiled: true,
    mode: "prelit",
    side: THREE.DoubleSide,
    fade: true,
  });
  const decalMat = mat({
    map: atlas,
    tiled: true,
    mode: "prelit",
    decal: true,
    fade: true,
  });
  const waterMat = mat({
    map: atlas,
    tiled: true,
    mode: "prelit",
    blend: "half",
    scroll: [0.035, 0.02],
    wave: 0.06,
    side: THREE.DoubleSide,
  });
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  const meshes: any = {};
  for (const [name, b, m] of [
    ["level", B, levelMat],
    ["foliage", BD, dsMat],
    ["decals", BDec, decalMat],
    ["water", BW, waterMat],
  ]) {
    const colors =
      name === "water" ? new Float32Array(b.p.length).fill(0.95) : bake(b, W);
    const mesh = new THREE.Mesh(b.geometry({ colors }), m);
    mesh.matrixAutoUpdate = false;
    if (name === "water") {
      mesh.renderOrder = 2;
    }
    scene.add(mesh);
    meshes[name] = mesh;
  }
  // the tower: outside lit like the valley (no room), inside lit only by its own candles, cauldron and crystal
  {
    const outW = Object.create(W, { rooms: { value: [] } }),
      big = {
        ...tower.room,
        x0: -1e9,
        x1: 1e9,
        z0: -1e9,
        z1: 1e9,
        y0: -1e9,
        y1: 1e9,
      },
      inW = Object.create(W, { rooms: { value: [big] } });
    for (const [b, ww] of [
      [TB, outW],
      [TI, inW],
    ]) {
      const mesh = new THREE.Mesh(
        b.geometry({ colors: bake(b, ww) }),
        levelMat
      );
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
    }
  }

  // --- flames in the oven, the fireplace, the braziers and the torches: crossed cards of the fire tile, added on, scrolling up ---
  const fireMat = mat({
    map: atlas,
    tiled: true,
    mode: "unlit",
    blend: "add",
    scroll: [0, -0.8],
    side: THREE.DoubleSide,
    alphaTest: 0.5,
  });
  const fireMeshes = fires.map((f) => {
    const FB = new Builder();
    FB.cards(0, 0, 0, f.w, f.h, "fire", {
      n: 2,
      a0: Math.atan2(f.dir[2], f.dir[0]) + Math.PI / 2,
      hint: {},
    });
    const m = new THREE.Mesh(FB.geometry(), fireMat);
    m.position.set(...f.p);
    m.renderOrder = 2;
    scene.add(m);
    return m;
  });

  // --- moving things: the mill's torn sails and the boat (lit by the GTE lights, not baked) ---
  const sails = new THREE.Group();
  sails.position.copy(hub);
  {
    const SB = new Builder();
    SB.box(-0.22, -0.22, -0.15, 0.22, 0.22, 0.3, { tile: "wood" });
    for (let k = 0; k < 4; k += 1) {
      const a = (k * Math.PI) / 2,
        d = [Math.cos(a), Math.sin(a), 0],
        s = [-Math.sin(a), Math.cos(a), 0];
      const P = (along, across) => add(mul(d, along), mul(s, across));
      SB.patch(P(0.3, -0.06), P(5.4, -0.06), P(5.4, 0.06), P(0.3, 0.06), {
        tile: "wood",
        nu: 2,
        nv: 1,
        uRep: 2,
        vRep: 0.1,
        want: [0, 0, 1],
      });
      SB.patch(P(1.0, 0.08), P(5.3, 0.08), P(5.3, 1.05), P(1.0, 1.05), {
        tile: "tatter",
        nu: 2,
        nv: 1,
        uRep: 1,
        vRep: 0.5,
        want: [0, 0, 1],
      });
    }
    const m = new THREE.Mesh(
      SB.geometry(),
      mat({ map: atlas, tiled: true, side: THREE.DoubleSide, amb: 0.45 })
    );
    sails.add(m);
  }
  scene.add(sails);

  // biome-ignore lint/suspicious/noImplicitAnyLet: pre-existing game code; clean up incrementally
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  let boatGeo;
  {
    const BB = new Builder();
    const stations = [
      [-2.5, 0.05, 0.95, 0.75],
      [-1.8, 0.6, 0.85, 0.15],
      [-0.6, 0.9, 0.8, -0.2],
      [0.6, 0.92, 0.8, -0.22],
      [1.8, 0.7, 0.82, 0.05],
      [2.6, 0.08, 1.0, 0.8],
    ];
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    const sec = ([z, w, top, bot]: any) => [
      [-w, top, z],
      [-w * 0.92, (top + bot) / 2 + 0.1, z],
      [0, bot - 0.15, z],
      [w * 0.92, (top + bot) / 2 + 0.1, z],
      [w, top, z],
    ];
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    const S = stations.map(sec as any);
    for (let i = 0; i < S.length - 1; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        const a = S[i][j],
          b = S[i][j + 1],
          c = S[i + 1][j + 1],
          d = S[i + 1][j];
        const out = norm([
          (a[0] + b[0]) / 2 || 0.001,
          j === 1 || j === 2 ? -0.6 : 0.1,
          0,
        ]);
        const v0 = j < 2 ? j / 2 : (4 - j) / 2,
          v1 = j < 2 ? (j + 1) / 2 : (3 - j) / 2;
        BB.tri(
          a,
          b,
          c,
          [i / 2, 1 - v0],
          [i / 2, 1 - v1],
          [(i + 1) / 2, 1 - v1],
          "hull",
          { want: out }
        );
        BB.tri(
          a,
          c,
          d,
          [i / 2, 1 - v0],
          [(i + 1) / 2, 1 - v1],
          [(i + 1) / 2, 1 - v0],
          "hull",
          { want: out }
        );
        BB.tri(a, c, b, [0, 0], [1, 1], [0, 1], "wood", {
          want: mul(out, -1),
          hint: { k: 0.8 },
        });
        BB.tri(a, d, c, [0, 0], [1, 0], [1, 1], "wood", {
          want: mul(out, -1),
          hint: { k: 0.8 },
        });
      }
    }
    BB.box(-0.75, 0.32, -1.6, 0.75, 0.4, 1.7, { tile: "planks" });
    for (const z of [-0.9, 0.9]) {
      BB.box(-0.8, 0.55, z - 0.18, 0.8, 0.62, z + 0.18, { tile: "planks" });
    }
    BB.prism(0, 1.4, 0.4, 2.6, 0.05, 0.04, 5, { tile: "wood" });
    boatGeo = BB.geometry();
  }
  // things to knock about: earthenware pots, a leather ball, a stack of small crates, barrels adrift
  for (const [x, z] of [
    [-13.0, -16.0],
    [5.7, -16.3],
    [-13.9, -11.4],
    [-4.7, -6.8],
    [22.2, -11.2],
    [0.7, 11.6],
    [-14.1, -12.2],
    [-33.6, -6.0],
    [-33.4, -10.9],
    [12, -45],
    [-13, -60],
  ]) {
    PROPS.push({ kind: "pot", x, y: W.H(x, z), z });
  }
  // things to smash: pumpkins by the houses, the stall, the graveyard and the mill; urns on the stair's landings,
  // in the courtyard, the great hall and the crypt; more pots, small crates and barrels
  for (const [x, z, sc] of [
    [-13.2, -15.8, 1],
    [-12.5, -16.3, 0.75],
    [-16.2, -13.4, 1.1],
    [-8.9, -5.3, 0.9],
    [-31.6, -12.9, 1],
    [-36.2, -1.9, 1.2],
    [-33.2, -3.4, 0.8],
    [21.6, -15.0, 1],
    [22.8, -15.9, 0.8],
    [8.8, 12.6, 1],
    [-20.8, 6.0, 0.9],
    [-26.5, -14.2, 1.1],
  ]) {
    PROPS.push({ kind: "pumpkin", x, y: W.H(x, z), z, s: sc });
  }
  for (let i = 0; i < 2; i += 1) {
    const y = FLIGHTS[i].y1,
      za = FLIGHTS[i + 1].z0,
      zb = FLIGHTS[i].z1;
    // biome-ignore lint/suspicious/noShadow: pre-existing game code; clean up incrementally
    for (const sx of [-1, 1]) {
      for (const z of [za + 0.45, zb - 0.45]) {
        PROPS.push({ kind: "urn", x: sx * 3.15, y, z });
      }
    }
  } // in front of the landing piers
  for (const [x, z, y] of [
    [10, -69.8, CY],
    [-10, -69.8, CY],
    [13.2, -69.8, CY],
    [-13.2, -69.8, CY],
    [4.2, -103.0, CY + 0.6],
    [-4.2, -103.0, CY + 0.6],
    [9.4, -88.5, CY],
    [-9.7, -86.4, CY],
    [9.4, -100.5, CY],
    [-9.7, -101.4, CY],
  ]) {
    PROPS.push({ kind: "urn", x, y, z });
  }
  for (const [x, z] of [
    [-34.0, -11.2],
    [-34.0, -4.8],
  ]) {
    PROPS.push({ kind: "urn", x, y: W.H(x, z), z });
  }
  for (const [x, z] of [
    [5.4, -17.6],
    [-5.4, -17.4],
    [5.4, -22.6],
    [-5.4, -22.8],
  ]) {
    PROPS.push({ kind: "pot", x, y: 1.0, z });
  }
  for (const [x, z] of [
    [6.6, 26.6],
    [-2.8, 26.4],
  ]) {
    PROPS.push({ kind: "pot", x, y: deck, z });
  }
  for (const [x, y, z, sc] of [
    [-4.6, 1.0, -7.0, 0.6],
    [-4.15, 1.0, -5.9, 0.5],
    [3.4, deck, 26.4, 0.6],
    [13.8, CY, -73.8, 0.6],
    [-13.8, CY, -73.8, 0.6],
    [-14.4, CY, -74.6, 0.5],
    [9.0, 1.0, -16.6, 0.6],
  ]) {
    crate(B, W, x, y, z, sc);
  }
  for (const [x, y, z] of [
    [10.0, 1.0, -16.9],
    [-15.5, CY, -90.5],
    [17.6, CY, -70.8],
  ]) {
    barrel(B, W, x, y, z);
  }
  PROPS.push({
    kind: "ball",
    x: -2.5,
    y: 1.05,
    z: 2.4,
    r: 0.17,
    tile: "ball2",
    mass: 0.45,
    restitution: 0.6,
  });
  for (const [i, j, k] of [
    [0, 0, 0],
    [1, 0, 0],
    [2, 0, 0],
    [0.5, 1, 0],
    [1.5, 1, 0],
    [1, 2, 0],
    [0.5, 0, 1],
    [1.5, 0, 1],
    [1, 1, 1],
  ]) {
    PROPS.push({
      kind: "crate",
      x: 5.8 + i * 0.62,
      y: 1.0 + j * 0.6,
      z: 1.6 + k * 0.62,
      s: 0.6,
    });
  }
  for (const [x, z] of [
    [8.5, 21],
    [-2.5, 20.5],
    [11, 26],
  ]) {
    PROPS.push({ kind: "barrel", x, y: -0.5, z });
  }
  for (const [x, z, s] of [
    [-16.5, -84.5, 0.9],
    [-15.6, -84.6, 0.8],
    [-16.1, -84.5 + 0.0, 0.7],
    [18.6, -84.4, 1.0],
    [17.7, -84.6, 0.8],
  ]) {
    crate(B, W, x, CY + (s === 0.7 ? 0.9 : 0), z, s);
  }
  for (const [x, z] of [
    [-14.6, -84.6],
    [-13.8, -83.6],
    [16.6, -84.6],
  ]) {
    barrel(B, W, x, CY, z);
  }

  // --- sky dome: follows the camera, no fog, drawn first ---
  const skyTex = makeSky(SUN),
    dawnSky = makeSky(DAWN_SUN, true);
  const sky = new THREE.Mesh(
    skyDome(),
    mat({
      map: skyTex,
      mode: "unlit",
      fog: false,
      side: THREE.DoubleSide,
      depthWrite: false,
      alphaTest: -1,
    })
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  // --- where things go: the fifteen soul shards ---
  const gemSpots = [
    [0, 3.3, fz],
    [8.5, 4.9, -12],
    [4.75, deck + 1.7 + 0.85, 25.0],
    [-5.6, 1.35, 25.0],
    [-18.8, 2.85 + 0.85, 23.6],
    [28.8, null, -12.5],
    [stair.landing2[0], stair.landing2[1] + 0.85, stair.landing2[2]],
    [gy.crypt[0] + 0.4, null, gy.crypt[2]],
    [tower.bridge.x, tower.bridge.y + 0.85, tower.bridge.z],
    [-61.6, null, -33],
    [br.mid[0], CY + 0.85, br.mid[2]],
    [-40.5, null, -31.5],
    [keep.wellTop[0], CY + 3.1, keep.wellTop[2]],
    [0, keep.wallTop + 0.85, -67.5],
    [22.5, keep.wallTop + 0.85, -106.5],
  ].map(
    ([x, y, z]) => new THREE.Vector3(x, y ?? W.ground(x, z, 99).y + 0.85, z)
  );

  // named places, for the cards that slide in as you arrive
  const regions = [
    { name: "HOLLOWMERE", x0: -13, x1: 11, z0: -16, z1: 7 },
    { name: "THE OLD GRAVEYARD", x0: -39.5, x1: -30, z0: -14.5, z1: -0.5 },
    {
      name: "THE GORGE BRIDGE",
      x0: -52,
      x1: -29,
      z0: -98.5,
      z1: -93.5,
      y0: CY - 1,
    },
    { name: "THE GRAND STAIR", x0: -8, x1: 8, z0: -54, z1: -25.5 },
    { name: "THE BLUFF ROAD", x0: -66, x1: -46, z0: -94, z1: -17 },
    { name: "THE BLACK GORGE", x0: -47, x1: -32, z0: -118, z1: -22 },
    { name: "BLACKSPIRE KEEP", x0: -21, x1: 21, z0: -105, z1: -69 },
    { name: "THE BLACK MERE", x0: -40, x1: 40, z0: 12.5, z1: 40 },
  ];
  const gwg = W.H(-29.0, -10.6);
  return {
    world: W,
    atlas,
    meshes,
    sails,
    sky,
    dawnSky,
    gemSpots,
    props: PROPS,
    trees: TREES,
    tower,
    signs,
    bridge: null,
    boatGeo,
    hall,
    bell: keep.bell,
    rooms: W.rooms,
    fireMat,
    fireMeshes,
    regions,
    chimneys: CHIMNEYS.slice(),
    boat: {
      pos: [-5.6, 0.1, 25.8],
      moor: [
        [[-3.4, 1.4, 27.5], [0.6, 0.7, 2.2], 2.4],
        [[-3.4, 1.4, 24.1], [0.6, 0.7, -2.1], 2.4],
      ],
    },
    spawn: new THREE.Vector3(1.9, 1.0, 8.0),
    spawnYaw: Math.PI,
    keepTop: new THREE.Vector3(0, HALL.KT + 22, -95),
    beamAt: new THREE.Vector3(0, HALL.KT + 23.5, -95),
    npcSpots: {
      baker: { pos: new THREE.Vector3(sx, 1.0, sz - 1.0), yaw: 0 },
      fisher: { pos: new THREE.Vector3(7.28, deck, 26.4), yaw: Math.PI / 2 },
      digger: {
        pos: new THREE.Vector3(-29.0, gwg, -10.6),
        yaw: Math.PI / 2 + 0.4,
      },
      warden: { pos: new THREE.Vector3(3.0, CY, STAIR_TOP - 1.8), yaw: -0.15 },
      ghost: { pos: new THREE.Vector3(0, CY + 0.6, -101.9), yaw: 0 },
    },
  };
}

function skyDome() {
  const _B = new Builder(),
    segs = 16,
    rings = [SKY_EL0, -8, 0, 8, 20, 36, 56, 76, 90],
    R = 300;
  const P = (az, el) => {
    const e = (el * Math.PI) / 180;
    return [
      Math.cos(az) * Math.cos(e) * R,
      Math.sin(e) * R,
      Math.sin(az) * Math.cos(e) * R,
    ];
  };
  const V = (el) => (el - SKY_EL0) / (SKY_EL1 - SKY_EL0);
  // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
  const p = [],
    uv = [];
  for (let j = 0; j < rings.length - 1; j += 1) {
    for (let i = 0; i < segs; i += 1) {
      const a0 = (i / segs) * Math.PI * 2,
        a1 = ((i + 1) / segs) * Math.PI * 2,
        e0 = rings[j],
        e1 = rings[j + 1];
      const q = [
        [a0, e0],
        [a1, e0],
        [a1, e1],
        [a0, e1],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        p.push(...P(q[k][0], q[k][1]));
        uv.push(q[k][0] / (Math.PI * 2), V(q[k][1]));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(new Array(p.length).fill(0), 3)
  );
  return g;
}
