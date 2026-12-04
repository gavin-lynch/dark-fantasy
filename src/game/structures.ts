// The building vocabulary: walls with their cells (windows, doors, their own tiles), gable roofs,
// whole cottages you can walk into, the furniture props (crates and barrels are physics props), the
// trees, bushes and rocks, wall decals, and the tilted-box builder rbox. Everything the graveyard, the
// keep, the bridge and the houses are assembled from.
import * as THREE from "three";
import { add, cross, len, mul, norm, sub } from "@df/engine/v3.ts";

export interface OpenSlot {
  at: number;
  k: string;
  dark?: boolean;
  up?: boolean;
  col?: number;
}
export type OpenMap = Record<string, OpenSlot[]>;
export type FaceEntry = [number[], number[], number];
export interface PropDef {
  kind: string;
  x: number;
  y: number;
  z: number;
  s?: number;
  r?: number;
  rot?: number | null;
  mass?: number;
  tile?: string;
  restitution?: number;
}
export interface PatchOpts {
  cell?: number;
  scale?: number;
  nu?: number;
  nv?: number;
  want?: number[];
  uDir?: number[];
  vDir?: number[];
  uRep?: number;
  vRep?: number;
  uOff?: number;
  vOff?: number;
  uv?: string;
  tile?: string | ((i: number, j: number) => string | null | undefined);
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
  tile?: string | ((k: number) => string | null | undefined);
  hint?: Hint;
  nv?: number;
  top?: boolean;
  bottom?: boolean;
  capTile?: string;
}
export interface Hint {
  mode?: number;
  k?: number;
}

export const GLOW = { mode: 2, k: 0.95 }; // a lit window: drawn at full brightness
// walls as a grid of 1.25 m cells, so windows and doors are their own tiles (no decals to flicker)
export function walls(B, x0, z0, x1, z1, y0, wallH, open: OpenMap = {}) {
  const faces: Record<string, FaceEntry> = {
    s: [[x0, y0, z1], [1, 0, 0], x1 - x0],
    n: [[x1, y0, z0], [-1, 0, 0], x1 - x0],
    e: [[x1, y0, z1], [0, 0, -1], z1 - z0],
    w: [[x0, y0, z0], [0, 0, 1], z1 - z0],
  };
  const rows = [0.8, 1.25, wallH - 2.05];
  for (const [f, [o, u, L]] of Object.entries(faces)) {
    const cols = Math.max(1, Math.round(L / 1.25)),
      cw = L / cols,
      want = cross(u, [0, 1, 0]);
    const ops = (open[f] || []).map((q) => ({
      ...q,
      col: Math.min(cols - 1, Math.floor(q.at * cols)),
    }));
    for (let ci = 0; ci < cols; ci += 1) {
      wallColumn(B, { o, u, cw, want }, ci, ops, rows, y0);
    }
  }
}
// one column of a wall: its cells from the ground up (a door covers the first two rows)
function wallColumn(B, F, ci, ops, rows, y0) {
  let y = y0;
  for (let ri = 0; ri < rows.length; ri += 1) {
    y += wallCell(
      B,
      F,
      ci,
      ri,
      rows,
      ops.find((q) => q.col === ci),
      y
    );
  }
}
// one wall cell at height y; returns how far up it reaches (0 if a door already covers it)
function wallCell(B, F, ci, ri, rows, op, y) {
  const { o, u, cw, want } = F;
  const h = rows[ri];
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
      return 0;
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
    windowBox(B, A, u, cw, want);
  }
  return hh;
}
// a window box of flowers under it
function windowBox(B, A, u, cw, want) {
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

// a gable roof; ridge along 'x' or 'z'
export function gable(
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
  const G = { P, a0, a1, c0, c1, cm, half, yE, yR, oh, rise, roofTile };
  for (const s of [1, -1]) {
    gableSlope(B, G, s);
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

// one slope of a gable roof: the slates, the boarding under them, the fascia and the barge boards
function gableSlope(B, G, s) {
  const { P, a0, a1, c1, c0, cm, half, yE, yR, oh, rise, roofTile } = G;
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
// a timber-framed house: stone plinth, black oak corner posts and a jetty beam, a steep slate roof, lit windows
export function house(
  B,
  W,
  o: {
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    wallH?: number;
    rise?: number;
    ridge?: string;
    open?: OpenMap;
    base?: number;
    roof?: string;
    chimney?: [number, number];
  }
) {
  const { x0, z0, x1, z1, wallH = 3.0, rise = 2.6, ridge = "x", open = {} } = o;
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
  for (const [f, list] of Object.entries(open) as [string, OpenSlot[]][]) {
    for (const q of list) {
      if (q.k === "door") {
        doorStep(B, W, { x0, z0, x1, z1, base, y0 }, f, q);
      }
    }
  }
  if (o.chimney) {
    chimney(B, W, o.chimney, y1, rise);
  }
  return { base, y0, y1 };
}
// a stone step in front of a door, and a lamp over it
function doorStep(B, W, H, f, q) {
  const { x0, z0, x1, z1, base, y0 } = H;
  const L = f === "s" || f === "n" ? x1 - x0 : z1 - z0,
    cols = Math.max(1, Math.round(L / 1.25)),
    cw = L / cols,
    col = Math.min(cols - 1, Math.floor(q.at * cols));
  const c = (f === "s" || f === "w" ? col + 0.5 : cols - col - 0.5) * cw;
  let bx: number[] | undefined;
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
// a notice board's little roof: a narrow slate gable just wider than the board, boarded underneath, closed at the ends
export function noticeRoof(B, x, z) {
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
export function doorLamp(B, W, p, out) {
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
export function timbers(B, x0, z0, x1, z1, y0, y1) {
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
export const CHIMNEYS: [number, number, number][] = [];
export function chimney(B, W, [cx, cz], y1, rise) {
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
  {
    tile = "stone",
    front = null,
    hint,
    top = true,
  }: {
    tile?: string;
    front?: string | null;
    hint?: Hint;
    top?: boolean;
  } = {}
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
export function halfTurn(cx, cz) {
  const X = (x) => 2 * cx - x,
    Z = (z) => 2 * cz - z,
    P = (p) => [X(p[0]), p[1], Z(p[2])],
    V = (v) => v && [-v[0], v[1], -v[2]];
  const swap = { n: "s", s: "n", e: "w", w: "e" },
    keys = (o) =>
      o &&
      Object.fromEntries(Object.entries(o).map(([k, v]) => [swap[k] ?? k, v]));
  const opts = (o: BoxOpts & PatchOpts = {}) => ({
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
      box: (x0, y0, z0, x1, y1, z1, o = {}) =>
        bx((xx0, yy0, zz0, xx1, yy1, zz1, oo) =>
          B.box(xx0, yy0, zz0, xx1, yy1, zz1, opts(oo || {}))
        )(x0, y0, z0, x1, y1, z1, o),
      prism: (x, z, y0, y1, r0, r1, n, o: PrismOpts = {}) =>
        B.prism(X(x), Z(z), y0, y1, r0, r1, n, {
          ...o,
          a0: (o.a0 ?? 0) + Math.PI,
        }),
      patch: (A, Bq, C, D, o = {}) => B.patch(P(A), P(Bq), P(C), P(D), opts(o)),
    }),
    W: (W) => ({
      box: bx((xx0, yy0, zz0, xx1, yy1, zz1, oo) =>
        W.box(xx0, yy0, zz0, xx1, yy1, zz1, oo)
      ),
    }),
  };
}

// crates, barrels, pots and balls are physics props (physics.js): the level only says where they start
let PROPS: PropDef[] = [];
export const resetProps = () => {
  PROPS = [];
};
export const addProp = (p: PropDef) => {
  PROPS.push(p);
};
export const allProps = () => PROPS;
export function crate(_B, _W, x, y, z, s = 1, o = {}) {
  addProp({ kind: "crate", x, y, z, s, ...o });
}
export function barrel(_B, _W, x, y, z) {
  addProp({ kind: "barrel", x, y, z });
}
// an iron lantern post; its light is baked into the ground round it
export function lamp(B, W, x, z, g = W.H(x, z)) {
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
export function brazier(B, W, fires, x, y, z, s = 1) {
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
export function _tree(B, BD, W, x, z, s = 1, r = Math.random) {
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
export function _deadTree(BD, W, x, z, s = 1, r = Math.random) {
  BD.cards(x, W.H(x, z) - 0.15, z, 4.2 * s, 5.4 * s, "deadTree", {
    n: 2,
    a0: r() * Math.PI,
  });
  W.cyl(x, z, 0.25 * s, W.H(x, z), W.H(x, z) + 3 * s, { cast: false });
}
export function _pine(BD, W, x, z, s = 1, r = Math.random) {
  const g = W.H(x, z) - 0.15;
  BD.cards(x, g, z, 3.0 * s, 5.6 * s, "pine", { n: 3, a0: r() * Math.PI });
  W.cyl(x, z, 0.3 * s, g, g + 4 * s, { cast: false });
  W.sphere(x, g + 2.6 * s, z, 1.2 * s);
}
export function bush(BD, W, x, z, s = 1, r = Math.random) {
  BD.cards(x, W.H(x, z) - 0.05, z, 1.7 * s, 1.5 * s, "bush", {
    n: 2,
    a0: r() * Math.PI,
  });
}
export function reeds(BD, W, x, z, s = 1, r = Math.random) {
  BD.cards(x, W.H(x, z) - 0.1, z, 1.8 * s, 1.5 * s, "reeds", {
    n: 2,
    a0: r() * Math.PI,
  });
}
// a low-poly boulder: a squashed, jittered octagonal lump
export function rock(B, W, x, z, s, h, tile = "seaRock", r = Math.random) {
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
export function decal(Bx, c, out, w, h, tile, hint?) {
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

// a spoked wheel, turning about the x or z axis
export function wheel(B, c, r, axis = "x") {
  const n0 = B.count;
  B.prism(0, 0, -0.07, 0.07, r, r, 10, { tile: "wood", uRep: 2, vRep: 0.2 });
  for (let v = n0; v < B.count; v += 1) {
    const k = v * 3,
      x = B.positions[k],
      y = B.positions[k + 1],
      z = B.positions[k + 2];
    const nx = B.normals[k],
      ny = B.normals[k + 1],
      nz = B.normals[k + 2];
    if (axis === "x") {
      B.positions[k] = c[0] + y;
      B.positions[k + 1] = c[1] + z;
      B.positions[k + 2] = c[2] + x;
      B.normals[k] = ny;
      B.normals[k + 1] = nz;
      B.normals[k + 2] = nx;
    } else {
      B.positions[k] = c[0] + x;
      B.positions[k + 1] = c[1] + z;
      B.positions[k + 2] = c[2] + y;
      B.normals[k] = nx;
      B.normals[k + 1] = nz;
      B.normals[k + 2] = ny;
    }
  }
}

// a cart with two wheels and a pair of shafts
export function cart(B, W, x, z, y = 0) {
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

// a stone knight on a pedestal, sword point resting on the ground
export function statue(B, W, x, y, z) {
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

// stone deco blocks (castle masonry) set into a wall or tower, one per face
export function deco2(B, x0, y0, z0, x1, y1, z1) {
  B.box(x0, y0, z0, x1, y1, z1, {
    tiles: { side: "castle", top: "castleTop", bottom: "castle" },
    scale: 2,
  });
}

// glowing mushrooms: a cluster of white stems under bright caps (cyan, magenta or gold)
// glowing mushrooms: a cluster of white stems under bright caps (cyan, magenta or gold)
export function mushrooms(B, W, x, z, n = 5, col = "ember", r = Math.random) {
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
export function netRack(B, BD, W, x, z, yaw = 0) {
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
