// Geometry builder for PS1-style tiled meshes (extracted so level.ts keeps a single class).
import * as THREE from "three";
import { tileUV } from "../texture/textures.ts";

type Vec3 = readonly number[];
type Vec2 = readonly number[];
type TileUV = readonly number[];
/** a patch's tile: one name, or one per cell (null or undefined leaves the cell out) */
type CellTile = (i: number, j: number) => string | null | undefined;
/** a prism's tile: one name, or one per side (null or undefined leaves the side out) */
type SideTile = (k: number) => string | null | undefined;
export interface Hint {
  mode?: number;
  k?: number;
}
export interface TriOpts {
  want?: Vec3;
  hint?: Hint;
  ns?: Vec3[];
}
export interface PatchOpts {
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
  tile?: string | CellTile;
  hint?: Hint;
}
export interface BoxOpts {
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
export interface PrismOpts {
  a0?: number;
  scale?: number;
  uRep?: number;
  vRep?: number;
  tile?: string | SideTile;
  hint?: Hint;
  nv?: number;
  top?: boolean;
  bottom?: boolean;
  capTile?: string;
}
export interface CardsOpts {
  n?: number;
  a0?: number;
  hint?: Hint;
}
/** one face of a box: origin corner, u and v directions, width along u, height along v */
type BoxFace = [Vec3, Vec3, Vec3, number, number];

const sub = (a: Vec3, b: Vec3) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: Vec3) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp3 = (a: Vec3, b: Vec3, t: number) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// ---------- geometry builder ----------
const TILE_CACHE: Record<string, TileUV> = {};
const tileOf = (name: string): TileUV => {
  const cached = TILE_CACHE[name];
  if (cached) {
    return cached;
  }
  const uv = tileUV(name);
  TILE_CACHE[name] = uv;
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
  get count(): number {
    return this.positions.length / 3;
  }
  vert(pos: Vec3, normal: Vec3, uv: Vec2, tile: TileUV, hint: Hint): void {
    if (this.idle) {
      return;
    }
    this.positions.push(pos[0], pos[1], pos[2]);
    this.normals.push(normal[0], normal[1], normal[2]);
    this.uv.push(uv[0], uv[1]);
    this.tiles.push(tile[0], tile[1], tile[2], tile[3]);
    this.hints.push(hint.mode ?? 0, hint.k ?? 1);
    this.fades.push(this.fadeId);
  }
  // a triangle facing `want` (swapped if it doesn't), flat normal unless normals are given
  tri(
    a: Vec3,
    b: Vec3,
    c: Vec3,
    uvA: Vec2,
    uvB: Vec2,
    uvC: Vec2,
    tileName: string,
    { want, hint = {}, ns: vertexNormals }: TriOpts = {}
  ): void {
    let b2 = b,
      c2 = c,
      uvB2 = uvB,
      uvC2 = uvC,
      vertexNormals2 = vertexNormals;
    let normal = norm(cross(sub(b2, a), sub(c2, a)));
    if (want && dot(normal, want) < 0) {
      b2 = c;
      c2 = b;
      uvB2 = uvC;
      uvC2 = uvB;
      if (vertexNormals2) {
        vertexNormals2 = [
          vertexNormals2[0],
          vertexNormals2[2],
          vertexNormals2[1],
        ];
      }
      normal = mul(normal, -1);
    }
    const tile = tileOf(tileName);
    this.vert(a, vertexNormals2 ? vertexNormals2[0] : normal, uvA, tile, hint);
    this.vert(
      b2,
      vertexNormals2 ? vertexNormals2[1] : normal,
      uvB2,
      tile,
      hint
    );
    this.vert(
      c2,
      vertexNormals2 ? vertexNormals2[2] : normal,
      uvC2,
      tile,
      hint
    );
  }
  // A quad A B C D (going round), cut into nu x nv cells.
  //  uv: 'param' (s * uRep, t * vRep), 'world' (dot with uDir / vDir over scale), 'cell' (0..1 in every cell)
  patch(A: Vec3, B: Vec3, C: Vec3, D: Vec3, opts: PatchOpts = {}): void {
    const uLen = len(sub(B, A)),
      vLen = len(sub(D, A)),
      cell = opts.cell ?? 1.6,
      scale = opts.scale ?? 2;
    const nu = opts.nu ?? Math.max(1, Math.ceil(uLen / cell - 0.01)),
      nv = opts.nv ?? Math.max(1, Math.ceil(vLen / cell - 0.01));
    const want = opts.want ?? norm(cross(sub(B, A), sub(D, A)));
    const uDir = opts.uDir ?? norm(sub(B, A)),
      vDir = opts.vDir ?? norm(sub(D, A));
    const uRep = opts.uRep ?? uLen / scale,
      vRep = opts.vRep ?? vLen / scale;
    const pointAt = (s: number, t: number) =>
      lerp3(lerp3(A, B, s), lerp3(D, C, s), t);
    const uvAt = (
      point: Vec3,
      s: number,
      t: number,
      cellU: number,
      cellV: number
    ) => {
      if (opts.uv === "world") {
        return [
          dot(point, uDir) / scale + (opts.uOff ?? 0),
          dot(point, vDir) / scale + (opts.vOff ?? 0),
        ];
      }
      if (opts.uv === "cell") {
        return [cellU, cellV];
      }
      return [s * uRep + (opts.uOff ?? 0), t * vRep + (opts.vOff ?? 0)];
    };
    for (let j = 0; j < nv; j += 1) {
      for (let i = 0; i < nu; i += 1) {
        const s0 = i / nu,
          s1 = (i + 1) / nu,
          t0 = j / nv,
          t1 = (j + 1) / nv;
        const name =
          typeof opts.tile === "function" ? opts.tile(i, j) : opts.tile;
        if (!name) {
          continue;
        }
        const p00 = pointAt(s0, t0),
          p10 = pointAt(s1, t0),
          p11 = pointAt(s1, t1),
          p01 = pointAt(s0, t1);
        const u00 = uvAt(p00, s0, t0, 0, 0),
          u10 = uvAt(p10, s1, t0, 1, 0),
          u11 = uvAt(p11, s1, t1, 1, 1),
          u01 = uvAt(p01, s0, t1, 0, 1);
        const hint = opts.hint ?? {};
        this.tri(p00, p10, p11, u00, u10, u11, name, { want, hint });
        this.tri(p00, p11, p01, u00, u11, u01, name, { want, hint });
      }
    }
  }
  // axis-aligned box; o.tile or o.tiles {top, bottom, side, n, s, e, w}; o.skip: faces to leave out
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    opts: BoxOpts = {}
  ): void {
    const faces: Record<string, BoxFace> = {
      top: [[x0, y1, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0],
      bottom: [[x0, y0, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0],
      s: [[x0, y0, z1], [1, 0, 0], [0, 1, 0], x1 - x0, y1 - y0],
      n: [[x1, y0, z0], [-1, 0, 0], [0, 1, 0], x1 - x0, y1 - y0],
      e: [[x1, y0, z1], [0, 0, -1], [0, 1, 0], z1 - z0, y1 - y0],
      w: [[x0, y0, z0], [0, 0, 1], [0, 1, 0], z1 - z0, y1 - y0],
    };
    for (const [face, [org, uDir, vDir, width, height]] of Object.entries(
      faces
    )) {
      if (opts.skip?.includes(face)) {
        continue;
      }
      const tile = opts.tiles
        ? (opts.tiles[face] ??
          (face === "top" || face === "bottom"
            ? opts.tiles.top
            : opts.tiles.side) ??
          opts.tile)
        : opts.tile;
      if (!tile) {
        continue;
      }
      const A = org,
        B = add(org, mul(uDir, width)),
        C = add(B, mul(vDir, height)),
        D = add(org, mul(vDir, height));
      this.patch(A, B, C, D, {
        tile,
        uv: opts.uv ?? "world",
        uDir,
        vDir,
        scale: opts.scale ?? 2,
        cell: opts.cell ?? 1.6,
        hint: opts.hint,
        want: cross(uDir, vDir),
      });
    }
  }
  // n-sided prism or frustum around a vertical axis
  prism(
    centerX: number,
    centerZ: number,
    y0: number,
    y1: number,
    radius0: number,
    radius1: number,
    sides: number,
    opts: PrismOpts = {}
  ): void {
    const startAngle = opts.a0 ?? 0,
      scale = opts.scale ?? 2,
      per = (2 * Math.PI * Math.max(radius0, radius1)) / scale;
    const uRep = opts.uRep ?? Math.max(1, Math.round(per));
    const vRep = opts.vRep ?? (y1 - y0) / scale;
    for (let k = 0; k < sides; k += 1) {
      const angle0 = startAngle + (k / sides) * Math.PI * 2,
        angle1 = startAngle + ((k + 1) / sides) * Math.PI * 2;
      const B0 = [
          centerX + Math.cos(angle0) * radius0,
          y0,
          centerZ + Math.sin(angle0) * radius0,
        ],
        A0 = [
          centerX + Math.cos(angle1) * radius0,
          y0,
          centerZ + Math.sin(angle1) * radius0,
        ];
      const B1 = [
          centerX + Math.cos(angle0) * radius1,
          y1,
          centerZ + Math.sin(angle0) * radius1,
        ],
        A1 = [
          centerX + Math.cos(angle1) * radius1,
          y1,
          centerZ + Math.sin(angle1) * radius1,
        ];
      const mid = (angle0 + angle1) / 2,
        out = [
          Math.cos(mid),
          ((radius0 - radius1) / Math.max(0.01, y1 - y0)) * 0.5,
          Math.sin(mid),
        ];
      const side = typeof opts.tile === "function" ? opts.tile(k) : opts.tile;
      if (!side) {
        continue;
      }
      if (radius1 <= 0.001) {
        this.tri(
          A0,
          B0,
          B1,
          [(1 - (k + 1) / sides) * uRep, 0],
          [(1 - k / sides) * uRep, 0],
          [(1 - (k + 0.5) / sides) * uRep, vRep],
          side,
          { want: out, hint: opts.hint }
        );
        continue;
      }
      this.patch(A0, B0, B1, A1, {
        tile: side,
        nu: 1,
        nv: opts.nv ?? 1,
        uRep: uRep / sides,
        vRep,
        uOff: (1 - (k + 1) / sides) * uRep,
        want: out,
        hint: opts.hint,
      });
    }
    const cap = (y: number, radius: number, facingUp: boolean) => {
      if (radius <= 0.001) {
        return;
      }
      for (let k = 0; k < sides; k += 1) {
        const angle0 = startAngle + (k / sides) * Math.PI * 2,
          angle1 = startAngle + ((k + 1) / sides) * Math.PI * 2;
        const rimPoint = (t: number) => [
            centerX + Math.cos(t) * radius,
            y,
            centerZ + Math.sin(t) * radius,
          ],
          capUV = (point: Vec3) => [point[0] / scale, -point[2] / scale];
        const center = [centerX, y, centerZ],
          rimA = rimPoint(angle0),
          rimB = rimPoint(angle1);
        const capTile = opts.capTile ?? opts.tile;
        // a per-side tile function names no cap tile: the atlas lookup's own failure
        if (typeof capTile !== "string") {
          throw new Error(`no tile ${capTile}`);
        }
        this.tri(
          center,
          rimA,
          rimB,
          capUV(center),
          capUV(rimA),
          capUV(rimB),
          capTile,
          {
            want: [0, facingUp ? 1 : -1, 0],
            hint: opts.hint,
          }
        );
      }
    };
    if (opts.top !== false) {
      cap(y1, radius1, true);
    }
    if (opts.bottom) {
      cap(y0, radius0, false);
    }
  }
  // crossed cut-out cards (trees, bushes): n vertical quads through one axis
  cards(
    centerX: number,
    y0: number,
    centerZ: number,
    width: number,
    height: number,
    tile: string,
    { n = 3, a0: startAngle = 0, hint = { mode: 1 } }: CardsOpts = {}
  ): void {
    for (let k = 0; k < n; k += 1) {
      const angle = startAngle + (k / n) * Math.PI,
        dx = (Math.cos(angle) * width) / 2,
        dz = (Math.sin(angle) * width) / 2;
      const A = [centerX - dx, y0, centerZ - dz],
        B = [centerX + dx, y0, centerZ + dz];
      this.patch(A, B, add(B, [0, height, 0]), add(A, [0, height, 0]), {
        tile,
        nu: 1,
        nv: 1,
        uRep: 1,
        vRep: 1,
        hint,
      });
    }
  }
  geometry({
    colors,
  }: {
    colors?: ArrayLike<number>;
  } = {}): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(this.positions, 3)
    );
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(this.normals, 3)
    );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute(
      "tile",
      new THREE.Float32BufferAttribute(this.tiles, 4)
    );
    geometry.setAttribute(
      "fade",
      new THREE.Float32BufferAttribute(this.fades, 1)
    );
    if (colors) {
      geometry.setAttribute(
        "color",
        new THREE.Float32BufferAttribute(colors, 3)
      );
    }
    geometry.computeBoundingSphere();
    return geometry;
  }
}
