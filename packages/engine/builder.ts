// Geometry builder for PS1-style tiled meshes (extracted so level.ts keeps a single class).
import * as THREE from "three";
import { tileUV } from "./textures.ts";

type Vec3 = number[];
type TileUV = number[];
interface Hint {
  mode?: number;
  k?: number;
}
interface TriOpts {
  want?: Vec3;
  hint?: Hint;
  ns?: Vec3[];
}
interface PatchOpts {
  cell?: number;
  scale?: number;
  nu?: number;
  nv?: number;
  want?: Vec3;
  uDir?: Vec3;
  vDir?: Vec3;
  uRep?: number;
  vRep?: number;
  uOff?: number;
  vOff?: number;
  uv?: string;
  tile?: string | ((i: number, j: number) => string | null | undefined);
  hint?: Hint;
}
interface BoxOpts {
  tile?: string;
  tiles?: Record<string, string>;
  skip?: string[];
  uv?: string;
  scale?: number;
  cell?: number;
  hint?: Hint;
  solid?: boolean;
  cast?: boolean;
  house?: unknown;
}
interface PrismOpts {
  a0?: number;
  scale?: number;
  uRep?: number;
  vRep?: number;
  tile?: string | ((k: number) => string | null | undefined);
  hint?: Hint;
  nv?: number;
  top?: boolean;
  bottom?: boolean;
  capTile?: string;
}
interface CardsOpts {
  n?: number;
  a0?: number;
  hint?: Hint;
}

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

// ---------- geometry builder ----------
const TU: Record<string, TileUV> = {};
const tileOf = (name: string): TileUV => {
  const cached = TU[name];
  if (cached) {
    return cached;
  }
  const uv = tileUV(name);
  TU[name] = uv;
  return uv;
};

export class Builder {
  fades: number[];
  fadeId: number;
  hints: number[];
  /** an idle builder emits no geometry (roadmap 3b): the build passes run
   * for their side effects — collision, rooms, doors, lights, fires, props,
   * anchors — while the static layer comes from the compiled file. Every
   * method writes through vert(), so one guard quiets them all; read-backs
   * (wheel's reorder) see count 0 and no-op naturally. */
  idle: boolean;
  normals: number[];
  positions: number[];
  tiles: number[];
  uv: number[];

  constructor(idle = false) {
    this.positions = [];
    this.normals = [];
    this.uv = [];
    this.tiles = [];
    this.hints = [];
    this.fades = [];
    this.fadeId = 0;
    this.idle = idle;
  }
  get count() {
    return this.positions.length / 3;
  }
  vert(p, n, uv, tile, hint) {
    if (this.idle) {
      return;
    }
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.uv.push(uv[0], uv[1]);
    this.tiles.push(tile[0], tile[1], tile[2], tile[3]);
    this.hints.push(hint.mode ?? 0, hint.k ?? 1);
    this.fades.push(this.fadeId);
  }
  // a triangle facing `want` (swapped if it doesn't), flat normal unless normals are given
  tri(a, b, c, ua, ub, uc, tileName, { want, hint = {}, ns }: TriOpts = {}) {
    let b2 = b,
      c2 = c,
      ub2 = ub,
      uc2 = uc,
      ns2 = ns;
    let n = norm(cross(sub(b2, a), sub(c2, a)));
    if (want && dot(n, want) < 0) {
      b2 = c;
      c2 = b;
      ub2 = uc;
      uc2 = ub;
      if (ns2) {
        ns2 = [ns2[0], ns2[2], ns2[1]];
      }
      n = mul(n, -1);
    }
    const tile = tileOf(tileName);
    this.vert(a, ns2 ? ns2[0] : n, ua, tile, hint);
    this.vert(b2, ns2 ? ns2[1] : n, ub2, tile, hint);
    this.vert(c2, ns2 ? ns2[2] : n, uc2, tile, hint);
  }
  // A quad A B C D (going round), cut into nu x nv cells.
  //  uv: 'param' (s * uRep, t * vRep), 'world' (dot with uDir / vDir over scale), 'cell' (0..1 in every cell)
  patch(A, B, C, D, o: PatchOpts = {}) {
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
    const UV = (q, s, t, cs, ct) => {
      if (o.uv === "world") {
        return [
          dot(q, uDir) / scale + (o.uOff ?? 0),
          dot(q, vDir) / scale + (o.vOff ?? 0),
        ];
      }
      if (o.uv === "cell") {
        return [cs, ct];
      }
      return [s * uRep + (o.uOff ?? 0), t * vRep + (o.vOff ?? 0)];
    };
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
  box(x0, y0, z0, x1, y1, z1, o: BoxOpts = {}) {
    const F = {
      top: [[x0, y1, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0],
      bottom: [[x0, y0, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0],
      s: [[x0, y0, z1], [1, 0, 0], [0, 1, 0], x1 - x0, y1 - y0],
      normals: [[x1, y0, z0], [-1, 0, 0], [0, 1, 0], x1 - x0, y1 - y0],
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
      const A = org as Vec3,
        B = add(org as Vec3, mul(u as Vec3, w as number)),
        C = add(B, mul(v as Vec3, h as number)),
        D = add(org as Vec3, mul(v as Vec3, h as number));
      this.patch(A, B, C, D, {
        tile,
        uv: o.uv ?? "world",
        uDir: u as Vec3,
        vDir: v as Vec3,
        scale: o.scale ?? 2,
        cell: o.cell ?? 1.6,
        hint: o.hint,
        want: cross(u, v),
      });
    }
  }
  // n-sided prism or frustum around a vertical axis
  prism(cx, cz, y0, y1, r0, r1, n, o: PrismOpts = {}) {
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
    { n = 3, a0 = 0, hint = { mode: 1 } }: CardsOpts = {}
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
  geometry({ colors }: { colors?: ArrayLike<number> } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(this.positions, 3)
    );
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("tile", new THREE.Float32BufferAttribute(this.tiles, 4));
    g.setAttribute("fade", new THREE.Float32BufferAttribute(this.fades, 1));
    if (colors) {
      g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    }
    g.computeBoundingSphere();
    return g;
  }
}
