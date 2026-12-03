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
// The ground is a ring mesh round the valley's own height field (World in level.js: x -72..112, z -120..64): the
// first ring tucks just under the valley's edge, then it blends out into the far landscape over 70 m.
import * as THREE from "three";
import { mat, rng } from "../engine/ps1.ts";
import { Builder, bake, rbox, bedK } from "./level.ts";
import { LIGHT, SUN } from "./lights.ts";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const CX = 20,
  CZ = -28,
  HALF = 92;
// signed distance outside the valley's square of ground
const outside = (x, z) => {
  const qx = Math.abs(x - CX) - HALF,
    qz = Math.abs(z - CZ) - HALF;
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0)
  );
};

// value noise
const vh = (i, j) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43_758.5453;
  return s - Math.floor(s);
};
function vnoise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j,
    su = u * u * (3 - 2 * u),
    sv = v * v * (3 - 2 * v);
  const a = vh(i, j),
    b = vh(i + 1, j),
    c = vh(i, j + 1),
    d = vh(i + 1, j + 1);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
const fbm = (x, z, o = 4) => {
  let s = 0,
    a = 0.5,
    f = 1,
    t = 0;
  for (let i = 0; i < o; i += 1) {
    s += a * vnoise(x * f + i * 17.3, z * f - i * 9.1);
    t += a;
    a *= 0.5;
    f *= 2.07;
  }
  return s / t;
};
const ridge = (x, z, o = 4) => {
  let s = 0,
    a = 0.5,
    f = 1,
    t = 0;
  for (let i = 0; i < o; i += 1) {
    s += a * (1 - Math.abs(2 * vnoise(x * f - i * 5.7, z * f + i * 13.1) - 1));
    t += a;
    a *= 0.5;
    f *= 2.13;
  }
  return s / t;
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
const farShore = (x) =>
  232 +
  46 * Math.sin(x * 0.0105 + 0.8) +
  20 * Math.sin(x * 0.033 + 2.1) -
  72 * Math.exp(-(((x - 218) / 42) ** 2));
function lakeK(x, z) {
  const ns = 11 + 5 * Math.sin(x * 0.02 + 1),
    fs = farShore(x);
  const ends = 1 - sm(440, 580, Math.abs(x - 20) + 40 * Math.sin(z * 0.013));
  return sm(ns, ns + 16, z) * (1 - sm(fs - 28, fs, z)) * ends;
}
const forest = (x, z) =>
  fbm(x / 95 + 5, z / 95 - 8, 3) +
  0.12 * sm(-125, -150, z) * (1 - sm(-280, -300, z)); // thicker in the valley behind the keep
const farmland = (x, z) => x > 128 && x < 430 && z > -215 && z < -2;
// the gorge's valley, running on north from the valley's edge to the tarn under the falls
function gorge(z) {
  const t = clamp((-120 - z) / 182, 0, 1);
  return {
    x: mix(-39.5, TARN.x, sm(0, 1, t)) + 10 * Math.sin(t * Math.PI * 2),
    y: 1.2 + 3 * t,
    hw: 7 + 12 * t,
  };
}

// the far landscape itself
function landH(x, z) {
  const d = Math.max(0, outside(x, z)),
    rr = Math.hypot(x - CX, z - CZ) || 1,
    ux = (x - CX) / rr,
    uz = (z - CZ) / rr;
  const n1 = fbm(x / 170, z / 170),
    n2 = fbm(x / 55 + 31, z / 55 - 17, 3);
  let h = 5 + 14 * n1 + 5 * n2;
  h += 20 * sm(-70, -120, x) * (1 - sm(0, 30, z) * 0.6); // the west moor stands high, level with the cliffs
  h += 9 * sm(100, 140, x) * (1 - sm(-10, 20, z)); // the east plateau rolls on
  h += 16 * sm(240, 310, z); // the far shore rises into hills
  // the falls' massif: a high shoulder of rock the falls pour off, only round them (the rest of the north is peaks)
  const fk = Math.exp(
    -(((x - FALLS.x) / 75) ** 2) - ((z - FALLS.z + 40) / 70) ** 2 * 0.5
  );
  h +=
    (62 + 95 * ridge(x / 70 + 2, z / 70 - 1) ** 1.6) *
    sm(FALLS.z + 8, FALLS.z - 22, z) *
    fk;
  // the great range, ridged peaks: close behind the scarp in the north, further off round the rest
  const wN = sm(0.2, 0.8, -uz),
    wW = sm(0.2, 0.8, -ux),
    wE = sm(0.2, 0.8, ux);
  const start = 420 - 220 * wN - 160 * wW * (1 - wN) - 20 * wE;
  h +=
    sm(start - 40, start + 170, d) *
    (35 + 180 * ridge(x / 210 + 3, z / 210 - 5) ** 2.2);
  // the gorge's valley and the tarn
  const g = gorge(z),
    gk =
      (1 - sm(g.hw, g.hw + 24, Math.abs(x - g.x))) *
      sm(-118, -126, z) *
      (1 - sm(-298, -310, z));
  h = mix(h, g.y + 2 * vnoise(x / 9, z / 9), gk);
  h = mix(
    h,
    0.4,
    1 - sm(TARN.r * 0.55, TARN.r * 1.35, Math.hypot(x - TARN.x, z - TARN.z))
  );
  // the lake, and the islands in it
  h = mix(h, -4.5, lakeK(x, z));
  for (const I of ISLES) {
    const k = Math.max(0, 1 - Math.hypot(x - I.x, z - I.z) ** 2 / (I.r * I.r));
    if (k > 0) {
      h = Math.max(h, (I.h + 5.5) * k ** 0.7 * (0.85 + 0.3 * n2) - 5.5);
    }
  }
  return h;
}
// the ground anywhere outside: the valley's own edge, blending out into the far landscape
function farH(W, x, z) {
  const d = outside(x, z);
  if (d < 0) {
    return W.H(x, z) - 0.6;
  }
  const edge = W.H(clamp(x, -72, 112), clamp(z, -120, 64));
  return mix(edge, landH(x, z), sm(0, 70, d));
}

// ---------- building pieces ----------
// a pitched roof over x0..x1, z0..z1 from height y, the ridge rh above it, running along x (or along z)
function gable(B, x0, z0, x1, z1, y, rh, tile, alongX, endTile = "plaster") {
  const o = 0.35;
  if (alongX) {
    const zm = (z0 + z1) / 2,
      R0 = [x0 - o, y + rh, zm],
      R1 = [x1 + o, y + rh, zm];
    B.patch([x0 - o, y - 0.25, z1 + o], [x1 + o, y - 0.25, z1 + o], R1, R0, {
      tile,
      nu: 1,
      nv: 1,
      uRep: (x1 - x0) / 2,
      vRep: 1.5,
      want: [0, 1, 1],
    });
    B.patch([x1 + o, y - 0.25, z0 - o], [x0 - o, y - 0.25, z0 - o], R0, R1, {
      tile,
      nu: 1,
      nv: 1,
      uRep: (x1 - x0) / 2,
      vRep: 1.5,
      want: [0, 1, -1],
    });
    B.tri(
      [x0, y, z0],
      [x0, y, z1],
      [x0, y + rh, zm],
      [0, 0],
      [2, 0],
      [1, 1],
      endTile,
      { want: [-1, 0, 0] }
    );
    B.tri(
      [x1, y, z1],
      [x1, y, z0],
      [x1, y + rh, zm],
      [0, 0],
      [2, 0],
      [1, 1],
      endTile,
      { want: [1, 0, 0] }
    );
  } else {
    const xm = (x0 + x1) / 2,
      R0 = [xm, y + rh, z0 - o],
      R1 = [xm, y + rh, z1 + o];
    B.patch([x1 + o, y - 0.25, z1 + o], [x1 + o, y - 0.25, z0 - o], R0, R1, {
      tile,
      nu: 1,
      nv: 1,
      uRep: (z1 - z0) / 2,
      vRep: 1.5,
      want: [1, 1, 0],
    });
    B.patch([x0 - o, y - 0.25, z0 - o], [x0 - o, y - 0.25, z1 + o], R1, R0, {
      tile,
      nu: 1,
      nv: 1,
      uRep: (z1 - z0) / 2,
      vRep: 1.5,
      want: [-1, 1, 0],
    });
    B.tri(
      [x0, y, z1],
      [x1, y, z1],
      [xm, y + rh, z1],
      [0, 0],
      [2, 0],
      [1, 1],
      endTile,
      { want: [0, 0, 1] }
    );
    B.tri(
      [x1, y, z0],
      [x0, y, z0],
      [xm, y + rh, z0],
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
function windowOn(B, x, y, z, out, w = 0.9, h = 1.2) {
  const s = [out[2], 0, -out[0]],
    o = [x + out[0] * 0.04, y, z + out[2] * 0.04];
  const A = [o[0] - (s[0] * w) / 2, y - h / 2, o[2] - (s[2] * w) / 2],
    Bq = [o[0] + (s[0] * w) / 2, y - h / 2, o[2] + (s[2] * w) / 2];
  B.patch(A, Bq, [Bq[0], y + h / 2, Bq[2]], [A[0], y + h / 2, A[2]], {
    tile: "window",
    nu: 1,
    nv: 1,
    uRep: 1,
    vRep: 1,
    want: out,
    hint: GLOW,
  });
}
// a little house: walls, a pitched roof, lit windows on the side that faces the valley
function house(B, x, z, w, d, hgt, g, roof, r, face = [0, 0, -1]) {
  const x0 = x - w / 2,
    x1 = x + w / 2,
    z0 = z - d / 2,
    z1 = z + d / 2,
    y0 = g - 2.5,
    y1 = g + hgt;
  B.box(x0, y0, z0, x1, y1, z1, {
    tiles: { side: r() < 0.3 ? "stone" : "plaster", top: roof },
    scale: 3,
    skip: ["bottom", "top"],
  });
  gable(B, x0, z0, x1, z1, y1, hgt * 0.55, roof, w > d);
  const n = Math.max(1, Math.round((Math.abs(face[0]) ? d : w) / 3));
  for (let i = 0; i < n; i += 1) {
    if (r() < 0.3) {
      continue;
    }
    const t = (i + 0.5) / n - 0.5,
      fx = face[0] ? x + (face[0] * w) / 2 : x + t * w * 0.8,
      fz = face[2] ? z + (face[2] * d) / 2 : z + t * d * 0.8;
    windowOn(B, fx, g + hgt * 0.55, fz, face);
  }
}
// a round tower with a conical roof (or none)
function tower(B, x, z, y0, y1, rad, n, tile, roof, roofH) {
  B.prism(x, z, y0, y1, rad, rad * 0.94, n, { tile, scale: 3, top: !roof });
  if (roof) {
    B.prism(x, z, y1, y1 + roofH, rad * 1.25, 0, n, {
      tile: roof,
      uRep: n / 2,
      vRep: 2,
    });
  }
}
// a rock spire: a jittered stack of rings, flat on top
function spire(B, x, z, y0, y1, r0, r1, r, tile = "rock") {
  const n = 9,
    rings = 6,
    pts: number[][][] = [];
  for (let j = 0; j <= rings; j += 1) {
    const t = j / rings,
      rad = mix(r0, r1, t ** 0.7),
      y = mix(y0, y1, t);
    pts.push(
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + j * 0.3,
          k = j === rings ? 1 : 0.8 + r() * 0.4;
        const jitter = j > 0 && j < rings ? (r() - 0.5) * 4 : 0;
        return [
          x + Math.cos(a) * rad * k,
          y + jitter,
          z + Math.sin(a) * rad * k,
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
      B.patch(a, b, c, d, {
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
    B.tri(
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
function halo(group, p, col, size, k = 0.5) {
  const m = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 0),
    mat({
      color: col,
      mode: "unlit",
      blend: "add",
      intensity: k,
      fog: false,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  m.position.set(...p);
  m.scale.setScalar(size);
  m.renderOrder = 3;
  group.add(m);
  return m;
}

// one point of a ground ring: out along bearing i until the valley's edge is d metres away; its height and normal
function ringPoint(d, i, NA, H) {
  const a = (i / NA) * Math.PI * 2,
    ux = Math.cos(a),
    uz = Math.sin(a);
  let lo = 0,
    hi = 2500;
  for (let k = 0; k < 40; k += 1) {
    const m = (lo + hi) / 2;
    if (outside(CX + ux * m, CZ + uz * m) < d) {
      lo = m;
    } else {
      hi = m;
    }
  }
  const x = CX + ux * lo,
    z = CZ + uz * lo,
    e = Math.max(3, d * 0.04);
  const n = [
      -(H(x + e, z) - H(x - e, z)) / (2 * e),
      1,
      -(H(x, z + e) - H(x, z - e)) / (2 * e),
    ],
    l = Math.hypot(...n);
  return { p: [x, H(x, z), z], n: n.map((v) => v / l), d };
}

// which tile (and brightness) a quad of the far ground gets, by height, slope, fields, woods
function groundTile(hm, ny, cx, cz, rv) {
  if (hm < -2.5) {
    return { tile: "seaRock", k2: bedK(hm) };
  }
  if (hm < -1) {
    return { tile: "sand", k2: 0.75 };
  }
  if (hm < 1.4) {
    return { tile: "sand", k2: 1 };
  }
  return { tile: landTile(hm, ny, cx, cz, rv), k2: 1 };
}

function landTile(hm, ny, cx, cz, rv) {
  if (ny < 0.6) {
    return hm > 120 ? "snow" : "rock";
  }
  if (hm > 132) {
    return "snow";
  }
  if (hm > 98) {
    return rv < 0.5 ? "rock" : "rockGrass";
  }
  if (farmland(cx, cz) && ny > 0.9) {
    return "fields";
  }
  if (forest(cx, cz) > 0.53) {
    return "canopy";
  }
  if (rv < 0.12) {
    return "flowers";
  }
  return rv < 0.65 ? "grassDark" : "grass";
}

// the texture scale grows with distance: the valley's own 2 m scale at its edge, easing out
function groundScale(d) {
  if (d < 20) {
    return 2;
  }
  if (d < 60) {
    return 3;
  }
  if (d < 150) {
    return 6;
  }
  return d < 350 ? 12 : 24;
}

// two triangles of the ring between bearings i and i+1
function groundQuad(B, r, a, b, c, d) {
  const cx = (a.p[0] + b.p[0] + c.p[0] + d.p[0]) / 4,
    cz = (a.p[2] + b.p[2] + c.p[2] + d.p[2]) / 4;
  const hm = (a.p[1] + b.p[1] + c.p[1] + d.p[1]) / 4,
    ny = (a.n[1] + b.n[1] + c.n[1] + d.n[1]) / 4,
    rv = r();
  const { tile, k2 } = groundTile(hm, ny, cx, cz, rv);
  const sc = groundScale(a.d);
  const uvf = (p) => [p[0] / sc, -p[2] / sc];
  B.tri(a.p, b.p, c.p, uvf(a.p), uvf(b.p), uvf(c.p), tile, {
    want: [0, 1, 0],
    ns: [a.n, b.n, c.n],
    hint: { k: k2 },
  });
  B.tri(a.p, c.p, d.p, uvf(a.p), uvf(c.p), uvf(d.p), tile, {
    want: [0, 1, 0],
    ns: [a.n, c.n, d.n],
    hint: { k: k2 },
  });
}

// four rows of windows, two on each face of Duskmourne's keep
function keepWindows(B, x, y, z) {
  for (let k = 0; k < 4; k += 1) {
    for (const [fx, fz, out] of [
      [x, z - 9, [0, 0, -1]],
      [x, z + 9, [0, 0, 1]],
      [x - 9, z, [-1, 0, 0]],
      [x + 9, z, [1, 0, 0]],
    ] as [number, number, number[]][]) {
      for (const o of [-4, 4]) {
        windowOn(
          B,
          fx + (out[2] ? o : 0),
          y + 12 + k * 8,
          fz + (out[0] ? o : 0),
          out,
          1.4,
          2.6
        );
      }
    }
  }
}

export function buildFar(scene, level) {
  const { world: W, atlas } = level,
    r = rng(808);
  const B = new Builder(),
    BD = new Builder(),
    BW = new Builder(),
    BF = new Builder(); // ground and buildings; cut-out cards; water; fires
  const group = new THREE.Group();
  scene.add(group);
  const lights: {
    p: number[];
    col: THREE.Color;
    k: number;
    r: number;
  }[] = []; // warm pools baked into the far ground (town, farms, beacons)
  const H = (x, z) => farH(W, x, z);

  const ground = () => {
    // --- the ground: rings round the valley ---
    const RINGS = [
        -4, 3, 10, 18, 28, 40, 54, 70, 88, 108, 130, 155, 182, 212, 246, 285,
        330, 385, 450, 530, 630, 760, 920,
      ],
      NA = 256;
    const ring = RINGS.map((d) =>
      Array.from({ length: NA }, (_, i) => ringPoint(d, i, NA, H))
    );
    for (let k = 0; k < RINGS.length - 1; k += 1) {
      for (let i = 0; i < NA; i += 1) {
        groundQuad(
          B,
          r,
          ring[k][i],
          ring[k][(i + 1) % NA],
          ring[k + 1][(i + 1) % NA],
          ring[k + 1][i]
        );
      }
    }
  };
  ground();
  const woods = () => {
    // --- the woods: low-poly firs, thick behind the keep and across the hills ---
    for (let gx = -760; gx < 820; gx += 10) {
      for (let gz = -760; gz < 760; gz += 10) {
        const x = gx + (r() - 0.5) * 8,
          z = gz + (r() - 0.5) * 8,
          d = outside(x, z);
        if (
          d < 4 ||
          d > 360 ||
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
        const s = 0.8 + r() * 0.6,
          ht = (9 + r() * 5) * s;
        B.prism(x, z, y - 1.5, y + ht, 2.6 * s, 0, 5, {
          tile: "canopy",
          a0: r() * 6,
          top: false,
          uRep: 2,
          vRep: 2,
          hint: { k: 0.92 + r() * 0.16 },
        });
      }
    }
  };
  woods();
  const farWater = () => {
    // --- the far water: the lake runs on beyond the valley's own water ---
    // (the lake's water is one sheet out to the horizon: level.js; only the tarn's is here)
    BW.patch(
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
    const sw = rbox(B, swC, [1.7, 21, 0.45], swRot, { tile: "iron" });
    rbox(B, sw(0, 22.1, 0), [9, 1.1, 1.3], swRot, { tile: "bronze" });
    rbox(B, sw(0, 27.6, 0), [0.9, 4.4, 0.9], swRot, { tile: "wood" });
    rbox(B, sw(0, 33.6, 0), [1.7, 1.6, 1.7], swRot, { tile: "bronze" });
    const runes = new Builder();
    for (let i = 0; i < 7; i += 1) {
      for (const sd of [-1, 1]) {
        rbox(
          runes,
          sw(i % 2 ? 0.3 : -0.3, -10 + i * 4.4, sd * 0.48),
          [0.35 + (i % 3) * 0.12, 0.8, 0.05],
          swRot,
          { tile: "snow" }
        );
      }
    }
    for (let i = 0; i < 5; i += 1) {
      const a = r() * 6.28,
        rd = 8 + r() * 12;
      spire(
        B,
        -78 + Math.cos(a) * rd,
        150 + Math.sin(a) * rd,
        -5,
        2 + r() * 6,
        3 + r() * 2,
        1 + r(),
        r,
        "seaRock"
      );
    }
    return { sw, runes };
  };
  const { sw, runes } = swordIsle();
  const chapelIsle = () => {
    // --- Chapel Isle: a ruined chapel, its roof long gone; a broken causeway running off toward the far shore ---
    {
      const g = H(104, 122) - 0.3,
        x0 = 97,
        x1 = 111,
        z0 = 118.5,
        z1 = 125.5,
        t = 0.8,
        tl = { tile: "castle", scale: 3 };
      B.box(x0, g - 2, z0, x1, g + 0.4, z1, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 3,
        skip: ["bottom"],
      });
      for (let i = 0; i < 4; i += 1) {
        const xa = x0 + i * 3.5,
          xb = xa + 3.5,
          hN = [7, 5.5, 7, 3][i],
          hS = [7, 7, 2.5, 6][i];
        B.box(xa, g, z0, xb - (i < 3 ? 1.2 : 0), g + hN, z0 + t, tl);
        B.box(xa, g, z1 - t, xb - (i % 2 ? 1.2 : 0), g + hS, z1, tl);
      }
      B.box(x0, g, z0, x0 + t, g + 8, z1, tl);
      B.tri(
        [x0, g + 8, z1],
        [x0, g + 8, z0],
        [x0, g + 12, (z0 + z1) / 2],
        [0, 0],
        [3, 0],
        [1.5, 1.5],
        "castle",
        { want: [-1, 0, 0] }
      ); // the west gable
      B.tri(
        [x0 + t, g + 8, z0],
        [x0 + t, g + 8, z1],
        [x0 + t, g + 12, (z0 + z1) / 2],
        [0, 0],
        [3, 0],
        [1.5, 1.5],
        "castle",
        { want: [1, 0, 0] }
      );
      B.box(x0 - 0.2, g + 12, 121.4, x0 + 1.0, g + 14, 122.6, {
        tile: "castle",
      }); // the bell-cote
      B.box(x1 - t, g, z0, x1, g + 4, z0 + 3, tl); // what's left of the east end
      for (const [x, z, s] of [
        [100, 128.5, 1.5],
        [110, 116, 1.3],
        [94, 120, 1.1],
      ]) {
        BD.cards(x, H(x, z) - 0.2, z, 4.2 * s, 5.4 * s, "deadTree", {
          n: 2,
          a0: r() * Math.PI,
        });
      }
      lights.push({
        p: [104, g + 2, 122],
        col: new THREE.Color("#6ae8d0"),
        k: 1.6,
        r: 12,
      });
      level.farWisps = [[104, g + 2.5, 122]];
      // the causeway: piers striding off across the water, some spans fallen
      for (let i = 0; i < 7; i += 1) {
        const z = 134 + i * 16,
          x = 112 + i * 2.2;
        B.box(x - 1.6, -5, z - 1.6, x + 1.6, 8.5 - (i === 4 ? 4 : 0), z + 1.6, {
          tiles: { side: "castle", top: "castleTop" },
          scale: 3,
        });
        if (i < 6 && i !== 2 && i !== 4) {
          B.box(x - 1.4, 8.5, z + 1.6, x + 3.6, 10.2, z + 14.4, {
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
      const fs = farShore(x);
      for (let row = 0; row < 4; row += 1) {
        if (r() < 0.25) {
          continue;
        }
        const hx = x + (r() - 0.5) * 3,
          hz = fs + 6 + row * 10 + (r() - 0.5) * 3,
          g = H(hx, hz);
        if (g < 1) {
          continue;
        }
        house(
          B,
          hx,
          hz,
          5 + r() * 2.5,
          4.5 + r() * 2,
          3.8 + r() * 2.2,
          g,
          pick(r, ["roofRed", "roof", "roofTeal", "roofPlum", "roofRed"]),
          r
        );
        if (r() < 0.6) {
          lights.push({
            p: [hx, g + 2, hz - 4],
            col: new THREE.Color("#ffb060"),
            k: 1.0,
            r: 9,
          });
        }
      }
    }
    {
      const cx = -150,
        cz = farShore(-150) + 46,
        g = H(cx, cz);
      B.box(cx - 3, g - 3, cz - 3, cx + 3, g + 19, cz + 3, {
        tiles: { side: "stone", top: "roof" },
        scale: 3,
      });
      B.prism(cx, cz, g + 19, g + 31, 4.4, 0, 4, {
        tile: "roofTeal",
        a0: Math.PI / 4,
        uRep: 2,
        vRep: 3,
      });
      windowOn(B, cx, g + 14, cz - 3, [0, 0, -1], 1.2, 2.4);
      B.box(cx - 3.5, g - 3, cz + 3, cx + 3.5, g + 8, cz + 16, {
        tiles: { side: "stone", top: "roof" },
        scale: 3,
        skip: ["top"],
      });
      gable(
        B,
        cx - 3.5,
        cz + 3,
        cx + 3.5,
        cz + 16,
        g + 8,
        4.5,
        "roof",
        false,
        "stone"
      );
      lights.push({
        p: [cx, g + 4, cz - 6],
        col: new THREE.Color("#ffb060"),
        k: 1.2,
        r: 14,
      });
      // the quay
      const qz = farShore(-150) - 3;
      B.box(-200, -3, qz, -105, 1.6, qz + 5, {
        tiles: { side: "castle", top: "castleTop" },
        scale: 3,
      });
      for (let x = -192; x < -105; x += 21) {
        B.box(x - 0.3, 1.6, qz + 0.6, x + 0.3, 5, qz + 1.2, { tile: "iron" });
        B.box(x - 0.6, 5, qz + 0.3, x + 0.6, 6.2, qz + 1.5, {
          tile: "lamp",
          hint: { mode: 2, k: 1.3 },
        });
        lights.push({
          p: [x, 4, qz + 1],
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
      const lh = { x: BEARER.x, z: BEARER.z, g: H(BEARER.x, BEARER.z) - 0.5 };
      const fl = Math.hypot(CX - lh.x, CZ - lh.z),
        f = [(CX - lh.x) / fl, (CZ - lh.z) / fl],
        sd = [f[1], -f[0]];
      const at = (a, s, y) => [
        lh.x + f[0] * a + sd[0] * s,
        y,
        lh.z + f[1] * a + sd[1] * s,
      ];
      const lerp3 = (a, b, t) => [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ];
      const { g } = lh;
      B.prism(lh.x, lh.z, g - 3, g + 3, 7.2, 6.0, 9, {
        tile: "seaRock",
        uRep: 4,
        vRep: 1,
      }); // the crag it stands on
      B.prism(lh.x, lh.z, g + 3, g + 4.6, 5.6, 5.3, 8, {
        tile: "castleTop",
        uRep: 4,
        vRep: 0.4,
      }); // its plinth
      B.prism(lh.x, lh.z, g + 4.6, g + 12, 5.2, 4.1, 10, {
        tile: "castle",
        top: false,
        uRep: 5,
        vRep: 2,
      }); // the robe, flaring at the foot
      B.prism(lh.x, lh.z, g + 12, g + 21, 4.1, 3.1, 10, {
        tile: "castle",
        top: false,
        uRep: 5,
        vRep: 2,
      });
      B.prism(lh.x, lh.z, g + 21, g + 22.4, 3.1, 1.9, 10, {
        tile: "castle",
        uRep: 4,
        vRep: 0.5,
      }); // the shoulders
      const hc = at(0.45, 0, 0),
        hp = at(0.8, 0, 0);
      B.prism(hc[0], hc[2], g + 21.8, g + 25.4, 2.05, 1.65, 8, {
        tile: "castle",
        top: false,
        uRep: 2,
        vRep: 1,
      }); // the hood
      B.prism(hp[0], hp[2], g + 25.4, g + 27.8, 1.65, 0.12, 8, {
        tile: "castle",
        uRep: 2,
        vRep: 1,
      }); // its peak, leaning forward
      {
        const c = at(0.45 + 1.9, 0, g + 23.5),
          w = 0.95,
          P = (s, y) => [c[0] + sd[0] * s, c[1] + y, c[2] + sd[1] * s];
        B.patch(P(-w, -1.1), P(w, -1.1), P(w * 0.8, 1.2), P(-w * 0.8, 1.2), {
          tile: "iron",
          nu: 1,
          nv: 1,
          uRep: 0.5,
          vRep: 0.5,
          want: [f[0], 0, f[1]],
          hint: { k: 0.3 },
        });
      }
      // the raised arm (a long block from the shoulder to the fist), its sleeve falling back from it
      const sh = at(0, 2.6, g + 21.0),
        hand = at(0.3, 4.4, g + 29.4),
        d = [hand[0] - sh[0], hand[1] - sh[1], hand[2] - sh[2]];
      const L = Math.hypot(...d),
        rot = [
          0,
          Math.atan2(-d[2], d[0]),
          -Math.atan2(Math.hypot(d[0], d[2]), d[1]),
        ];
      rbox(B, lerp3(sh, hand, 0.5), [0.62, L / 2, 0.62], rot, {
        tile: "castle",
      });
      rbox(B, lerp3(sh, hand, 0.24), [1.05, L * 0.24, 1.05], rot, {
        tile: "castle",
      });
      // the other arm across its breast
      rbox(
        B,
        at(3.4, -0.3, g + 17.2),
        [1.9, 0.6, 0.6],
        [0, Math.atan2(-sd[1], sd[0]), 0.25],
        { tile: "castle" }
      );
      // the fist and the iron fire basket in it, burning
      B.prism(hand[0], hand[2], hand[1] - 0.5, hand[1] + 0.3, 0.55, 0.7, 6, {
        tile: "castle",
      });
      B.prism(hand[0], hand[2], hand[1] + 0.3, hand[1] + 1.9, 0.9, 2.0, 8, {
        tile: "iron",
        top: false,
        uRep: 3,
        vRep: 1,
      });
      B.prism(hand[0], hand[2], hand[1] + 1.2, hand[1] + 1.3, 1.6, 1.6, 8, {
        tile: "iron",
        top: true,
        uRep: 3,
        vRep: 0.1,
      }); // the coals' grate
      BF.cards(hand[0], hand[1] + 1.25, hand[2], 3.8, 5.2, "fire", {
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
        B,
        lh.x - 14,
        lh.z + 8,
        6,
        5,
        3.6,
        H(lh.x - 14, lh.z + 8),
        "roofRed",
        r,
        [0, 0, -1]
      );
    }
    return { lantern };
  };
  const { lantern } = lanternBearer();
  const farms = () => {
    // --- farm country east: farmsteads with lit windows; windmills (their sails turn) ---
    for (const [x, z] of FARMS) {
      const g = H(x, z);
      house(
        B,
        x,
        z,
        7,
        5.5,
        4.2,
        g,
        pick(r, ["roofRed", "roof", "roofPlum"]),
        r,
        [-1, 0, 0]
      );
      const bx = x + 2,
        bz = z + 9,
        bg = H(bx, bz);
      B.box(bx - 5, bg - 2.5, bz - 3, bx + 5, bg + 4.5, bz + 3, {
        tiles: { side: "planks", top: "roof" },
        scale: 3,
        skip: ["top"],
      });
      gable(
        B,
        bx - 5,
        bz - 3,
        bx + 5,
        bz + 3,
        bg + 4.5,
        3.4,
        "hay",
        true,
        "planks"
      );
      lights.push({
        p: [x - 4.5, g + 2, z],
        col: new THREE.Color("#ffb060"),
        k: 1.1,
        r: 10,
      });
    }
    const mills = MILLS.map(([x, z]) => {
      const g = H(x, z) - 0.5;
      B.prism(x, z, g - 2, g + 13, 3.2, 2.3, 8, {
        tile: "plaster",
        top: false,
        uRep: 4,
        vRep: 3,
      });
      B.prism(x, z, g + 13, g + 17, 2.9, 0, 8, {
        tile: "roof",
        uRep: 4,
        vRep: 2,
      });
      windowOn(B, x - 2.75, g + 8, z, [-1, 0, 0], 0.8, 1.1);
      return [x - 3.1, g + 13.5, z];
    });
    return { mills };
  };
  const { mills } = farms();
  const moor = () => {
    // --- the west moor: a ruined watchtower with a beacon fire; a ring of standing stones ---
    const wt = { g: H(WATCH.x, WATCH.z) - 0.5 };
    B.prism(WATCH.x, WATCH.z, wt.g - 3, wt.g + 18, 5.6, 5.0, 10, {
      tile: "castle",
      scale: 3,
      top: false,
    });
    B.prism(WATCH.x, WATCH.z, wt.g + 17.5, wt.g + 18.2, 5.0, 5.0, 10, {
      tile: "castleTop",
    });
    for (let i = 0; i < 10; i += 1) {
      if (i === 3 || i === 4) {
        continue; // a fallen stretch of the parapet
      }
      const a = ((i + 0.5) / 10) * Math.PI * 2,
        px = WATCH.x + Math.cos(a) * 4.6,
        pz = WATCH.z + Math.sin(a) * 4.6;
      B.box(
        px - 0.8,
        wt.g + 18,
        pz - 0.8,
        px + 0.8,
        wt.g + 19.4 + (i % 3) * 0.9,
        pz + 0.8,
        { tiles: { side: "castle", top: "castleTop" }, scale: 3 }
      );
    }
    for (let i = 0; i < 6; i += 1) {
      const a = 0.4 + r() * 1.4,
        rd = 7 + r() * 5;
      spire(
        B,
        WATCH.x + Math.cos(a) * rd,
        WATCH.z + Math.sin(a) * rd,
        wt.g - 1,
        wt.g + 0.8 + r() * 1.4,
        1.2 + r(),
        0.6,
        r,
        "castle"
      );
    }
    BF.cards(WATCH.x, wt.g + 18.2, WATCH.z, 4.2, 5.2, "fire", {
      n: 3,
      hint: {},
    });
    lights.push({
      p: [WATCH.x, wt.g + 21, WATCH.z],
      col: new THREE.Color("#ff8a3a"),
      k: 1.8,
      r: 22,
    });
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2 + 0.2,
        x = STONES.x + Math.cos(a) * 11,
        z = STONES.z + Math.sin(a) * 11,
        g = H(x, z);
      rbox(
        B,
        [x, g + 1.6, z],
        [0.8, 2.9 + (i % 3) * 0.5, 0.5],
        [0.06 * (i % 2 ? 1 : -1), -a, 0.05],
        { tile: "stone" }
      );
    }
    rbox(
      B,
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
    return { wt };
  };
  const { wt } = moor();
  const duskBase = () => {
    // --- Duskmourne: a castle on a rock spire to the north-east, a violet beacon burning on its tallest tower ---
    const dk = { g: H(DUSK.x, DUSK.z) - 4 };
    spire(B, DUSK.x, DUSK.z, dk.g, DUSK.top, 44, 30, r);
    const { x, z } = DUSK,
      y = DUSK.top;
    B.prism(x, z, y - 1, y + 14, 25, 25, 10, {
      tile: "castle",
      scale: 4,
      uRep: 20,
      vRep: 4,
    });
    for (let i = 0; i < 20; i += 1) {
      const a = ((i + 0.5) / 20) * Math.PI * 2;
      B.box(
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
      const a = (i / 5) * Math.PI * 2 + 0.3,
        tx = x + Math.cos(a) * 24,
        tz = z + Math.sin(a) * 24;
      tower(
        B,
        tx,
        tz,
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
          B,
          tx + Math.cos(a) * 5.05,
          y + 30 * k,
          tz + Math.sin(a) * 5.05,
          [Math.cos(a), 0, Math.sin(a)],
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
    B.box(x - 9, y - 1, z - 9, x + 9, y + 44, z + 9, {
      tiles: { side: "castle", top: "castleTop" },
      scale: 4,
    });
    keepWindows(B, x, y, z);
    for (const [cx2, cz2] of [
      [-8, -8],
      [8, -8],
      [-8, 8],
      [8, 8],
    ]) {
      tower(
        B,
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
    tower(B, x, z, y + 44, y + 66, 4.2, 8, "castle", null, 0); // the beacon tower: open on top, the violet fire in it
    for (let i = 0; i < 8; i += 1) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      B.box(
        x + Math.cos(a) * 4 - 0.7,
        y + 66,
        z + Math.sin(a) * 4 - 0.7,
        x + Math.cos(a) * 4 + 0.7,
        y + 68.5,
        z + Math.sin(a) * 4 + 0.7,
        { tiles: { side: "castle", top: "castleTop" }, scale: 3 }
      );
    }
    windowOn(B, x, y + 58, z + 4.3, [0, 0, 1], 1.4, 3);
    windowOn(B, x - 4.3, y + 58, z, [-1, 0, 0], 1.4, 3);
    windowOn(B, x, y + 58, z - 4.3, [0, 0, -1], 1.4, 3);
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
        R0 = 26,
        wob = (k) => 2 * Math.sin(k * 3.1);
      const p = (a, y) => [
        FALLS.x + Math.cos(a) * (R0 + wob(a + y)),
        y,
        FALLS.z + 25 - Math.sin(a) * (R0 + wob(a - y)),
      ];
      for (let j = 0; j < 4; j += 1) {
        const y0 = -2 + j * 28,
          y1 = y0 + 28;
        B.patch(p(a1, y0), p(a0, y0), p(a0, y1), p(a1, y1), {
          tile: j === 3 ? "rockGrass" : "rock",
          nu: 1,
          nv: 1,
          uRep: 3,
          vRep: j === 3 ? 1 : 3,
          want: [-Math.cos((a0 + a1) / 2), 0.1, Math.sin((a0 + a1) / 2)],
        });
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
    const FB = new Builder(),
      SB = new Builder(),
      fz = FALLS.z + 0.6;
    FB.patch(
      [FALLS.x - 5, FALLS.foot, fz],
      [FALLS.x + 5, FALLS.foot, fz],
      [FALLS.x + 3.6, FALLS.top, fz - 1.5],
      [FALLS.x - 3.6, FALLS.top, fz - 1.5],
      { tile: "snow", nu: 1, nv: 8, uRep: 3, vRep: 10, want: [0, 0, 1] }
    );
    SB.patch(
      [FALLS.x - 10, FALLS.foot, fz + 1],
      [FALLS.x + 10, FALLS.foot, fz + 1],
      [FALLS.x + 5, FALLS.top - 6, fz - 0.5],
      [FALLS.x - 5, FALLS.top - 6, fz - 0.5],
      { tile: "water", nu: 1, nv: 6, uRep: 2, vRep: 9, want: [0, 0, 1] }
    );
    for (const [b, m] of [
      [FB, fallsMat],
      [SB, sprayMat],
    ]) {
      const mesh = new THREE.Mesh(b.geometry(), m);
      mesh.renderOrder = 2;
      group.add(mesh);
    }
    const mists: { m: THREE.Mesh; ph: number }[] = [];
    for (let i = 0; i < 5; i += 1) {
      const MB = new Builder();
      MB.cards(0, 0, 0, 10, 8, "smoke", { n: 2, hint: {} });
      const m = new THREE.Mesh(
        MB.geometry(),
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
      m.position.set(
        FALLS.x + (i - 2) * 3,
        FALLS.foot - 1,
        fz + 3 + (i % 2) * 3
      );
      m.renderOrder = 3;
      group.add(m);
      mists.push({ m, ph: i * 1.3 });
    }
    return { mists };
  };
  const { mists } = falls();
  const bakeMeshes = () => {
    // --- bake and make meshes ---
    const stub = {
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
    for (const [b, m] of [
      [B, farMat],
      [BD, cardMat],
    ]) {
      const mesh = new THREE.Mesh(
        b.geometry({ colors: bake(b, stub, LIGHT, SUN) }),
        m
      );
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    const water = new THREE.Mesh(
      BW.geometry({ colors: new Float32Array(BW.positions.length).fill(0.95) }),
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
    if (BF.positions.length) {
      const f = new THREE.Mesh(BF.geometry(), level.fireMat);
      f.renderOrder = 3;
      group.add(f);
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
        m: halo(group, [WATCH.x, wt.g + 21, WATCH.z], "#ff9a40", 5, 0.35),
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
      { m: halo(group, sw(0, -2, 0.5), "#6af4ff", 7, 0.16), base: 7, sp: 0.8 },
    ];
    // windmill sails
    const sailGeo = (() => {
      const SB2 = new Builder();
      for (let k = 0; k < 4; k += 1) {
        const a = (k * Math.PI) / 2,
          ca = Math.cos(a),
          sa = Math.sin(a),
          P = (u, v) => [0, ca * u - sa * v, sa * u + ca * v];
        SB2.patch(P(0.6, -0.25), P(9.5, -0.25), P(9.5, 0.25), P(0.6, 0.25), {
          tile: "wood",
          nu: 1,
          nv: 1,
          uRep: 3,
          vRep: 1,
          want: [-1, 0, 0],
        });
        SB2.patch(P(2, 0.25), P(9.2, 0.25), P(9.2, 2.6), P(2, 2.6), {
          tile: "sail",
          nu: 1,
          nv: 1,
          uRep: 1,
          vRep: 1,
          want: [-1, 0, 0],
        });
      }
      return SB2.geometry({
        colors: new Float32Array(SB2.positions.length).fill(0.8),
      });
    })();
    const sailMat = mat({
      map: atlas,
      tiled: true,
      mode: "prelit",
      side: THREE.DoubleSide,
    });
    const sails = mills.map((p, i) => {
      const m = new THREE.Mesh(sailGeo, sailMat);
      m.position.set(...p);
      m.rotation.x = i;
      group.add(m);
      return m;
    });
    // two ships with lanterns: one crossing the lake, one riding at anchor off the town
    const shipGeo = (() => {
      const S = new Builder();
      S.prism(0, 0, -1.2, 1.4, 2.2, 2.8, 8, {
        tile: "hull",
        top: true,
        capTile: "planks",
        uRep: 4,
        vRep: 1,
      });
      const g = S.geometry();
      g.scale(3.2, 1, 1);
      const S2 = new Builder();
      S2.box(-0.25, 1.4, -0.25, 0.25, 15, 0.25, { tile: "wood" });
      S2.patch([0, 4, -3.6], [0, 4, 3.6], [0, 13.5, 3.0], [0, 13.5, -3.0], {
        tile: "sail",
        nu: 1,
        nv: 1,
        uRep: 1,
        vRep: 1,
      });
      S2.box(-8.2, 1.4, -0.9, -5.5, 3.6, 0.9, {
        tiles: { side: "planks", top: "wood" },
      }); // the stern castle, a lantern on its rail
      S2.box(-9.0, 2.6, -0.3, -8.4, 3.4, 0.3, {
        tile: "lamp",
        hint: { mode: 2, k: 1.4 },
      });
      S2.patch([0, 14.5, 0], [-3.5, 14.2, 0], [-3.5, 13.8, 0], [0, 13.6, 0], {
        tile: "banner",
        nu: 1,
        nv: 1,
        uRep: 1,
        vRep: 1,
      });
      return [g, S2.geometry()];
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
    ].map((s) => {
      const g = new THREE.Group();
      for (const geo of shipGeo) {
        g.add(new THREE.Mesh(geo, shipMat));
      }
      g.scale.setScalar(1.2);
      halo(g, [-8.7, 3, 0], "#ffb060", 1.1, 0.6);
      group.add(g);
      return { ...s, g };
    });
    return { beacons, sails, ships };
  };
  const { beacons, sails, ships } = movers();
  return {
    group,
    H,
    update(dt, t) {
      for (const b of beacons) {
        b.m.scale.setScalar(
          b.base *
            (0.9 + 0.12 * Math.sin(t * b.sp) + 0.05 * Math.sin(t * b.sp * 3.7))
        );
      }
      for (const s of sails) {
        s.rotation.x -= dt * 0.6;
      }
      for (const m of mists) {
        const k = (t * 0.35 + m.ph) % 1;
        m.m.scale.setScalar(0.7 + k * 0.8);
        m.m.position.y = FALLS.foot - 1 + k * 5;
        m.m.material.uniforms.uColor.value.setScalar(
          0.5 * Math.sin(k * Math.PI)
        );
      }
      for (const s of ships) {
        if (s.v) {
          s.x += s.v * dt;
          if (s.x > 330) {
            s.x = -330;
          }
          s.z = 172 + 10 * Math.sin(s.x * 0.012);
          s.yaw = -Math.atan2(10 * 0.012 * Math.cos(s.x * 0.012), 1);
        }
        s.g.position.set(s.x, 0.3 + Math.sin(t * 0.8 + s.x) * 0.25, s.z);
        s.g.rotation.set(
          Math.sin(t * 0.7 + s.x) * 0.04,
          s.yaw,
          Math.sin(t * 0.9) * 0.05
        );
      }
    },
  };
}
const pick = (r, a) => a[Math.trunc(r() * a.length)];
