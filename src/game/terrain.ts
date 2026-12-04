// The land: Hollowmere sits on the north shore of a black mere. Behind it the hill rises to Blackspire
// Keep, 12 m up: the Grand Stair climbs straight up its face from behind the bakery to the keep's south
// gate, three wide flights between stone balustrades, with brazier pillars on the landings, and green
// shoulders of hill rolling up either side of it. West of the keep a gorge splits the hills; the keep
// road climbs gently from the village past the graveyard and up the bluff beyond the gorge, then crosses
// the great bridge straight into the keep's west gate. This module shapes that valley into the height
// field (W.heights, which world.ts's queries read) and lays down its ground tiles.
import { rng } from "@df/engine/ps1.ts";
import { clamp, cross, norm, sm, sub } from "@df/engine/v3.ts";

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
export const FLIGHTS = (() => {
  const f: { z0: number; z1: number; y0: number; y1: number }[] = [];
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
export const STAIR_TOP = FLIGHTS[2].z1;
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
      best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t));
    }
  }
  return best;
}
export const inPlaza = (x, z) =>
  x > -12.5 &&
  x < 10.5 &&
  z > -15.5 &&
  z < 6.5 &&
  !(x < -10.5 && z > 4.5) &&
  !(x > 8.5 && z > 4.5);
export const inCourt = (x, z) =>
  x > -21.5 && x < 21.5 && z > -105.5 && z < -68.5;
export const onTerrace = (x, z) =>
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
export function buildTerrain(B, W) {
  const { n: N, cell } = W;
  terrainHeights(W);
  const nAt = (i, j) =>
    norm([
      -(W.hAt(i + 1, j) - W.hAt(i - 1, j)) / (2 * cell),
      1,
      -(W.hAt(i, j + 1) - W.hAt(i, j - 1)) / (2 * cell),
    ]);
  const tr = rng(9);
  for (let j = 0; j < N; j += 1) {
    for (let i = 0; i < N; i += 1) {
      terrainCell(B, W, nAt, tr, i, j);
    }
  }
}
// the height at every grid point: paved and built-up ground is flat, the rest a little rough
function terrainHeights(W) {
  const { n: N, cell } = W,
    r = rng(5);
  for (let j = 0; j <= N; j += 1) {
    for (let i = 0; i <= N; i += 1) {
      const x = W.originX + i * cell,
        z = W.originZ + j * cell;
      let h = paved(x, z) ? 1.0 : baseH(x, z);
      if (Math.abs(x) < 10.01 && z > -102.01 && z < -85.99) {
        h = CY - 0.5; // under the great hall's floor: well below it, so the two never touch
      }
      if (!flatGround(x, z)) {
        h += (r() - 0.5) * 0.22 * (h > 0.5 ? 1 : 0.5);
      }
      W.heights[j * (N + 1) + i] = h;
    }
  }
}
function flatGround(x, z) {
  return (
    paved(x, z) ||
    inPlaza(x, z) ||
    pathDist(x, z) < 2.6 ||
    (z > -6.5 && z < -1.5 && x > 6 && x < 15) ||
    inCourt(x, z) ||
    onTerrace(x, z) ||
    inStair(x, z)
  );
}
// the ground tile for a cell (by where it is, how steep, how high)
function terrainTile(cx, cz, steep, hi, hm, pd, rv) {
  if (inCourt(cx, cz)) {
    return "cobble";
  }
  if (paved(cx, cz) || (Math.abs(cx) < STAIR.hw && cz > -28.01 && cz < -15)) {
    return "cobble"; // the square's setts run on up the avenue to the first step
  }
  if (inStair(cx, cz) && Math.abs(cx) < STAIR.hw + 0.6) {
    return "castleTop";
  }
  if (steep) {
    return hi > 3 && hm > hi - 1.4 ? "rockGrass" : "rock";
  }
  if (hm < 0.75 || cz > 11.5) {
    return shoreTile(hm);
  }
  if (inPlaza(cx, cz)) {
    return "cobble";
  }
  if (onTerrace(cx, cz)) {
    return "castleTop";
  }
  if (pd < 1.8) {
    return hm > 9 ? "dirt" : "mud";
  }
  return meadowTile(cx, cz, hm, rv);
}
function shoreTile(hm) {
  if (hm < -2.5) {
    return "seaRock";
  }
  if (hm < 0.3) {
    return "mud";
  }
  return "sand";
}
function meadowTile(cx, cz, hm, rv) {
  if (inGraves(cx, cz)) {
    return rv < 0.2 ? "flowers" : "grassDark";
  }
  if (GORGE(cx) > 0.5 && cz < -20) {
    if (rv < 0.25) {
      return "rock";
    }
    return rv < 0.4 ? "flowers" : "grassDark";
  }
  if (cz < -24.5 || hm > 6) {
    return rv < 0.08 ? "flowers" : "grassDark";
  }
  if (rv < 0.08) {
    return "flowers";
  }
  return rv < 0.3 ? "grassDark" : "grass";
}
function terrainCell(B, W, nAt, tr, i, j) {
  const { cell } = W;
  const x0 = W.originX + i * cell,
    z0 = W.originZ + j * cell,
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
  const tile: string = terrainTile(cx, cz, steep, hi, hm, pd, rv);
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
  let uvf: (p: number[]) => number[];
  if (!steep) {
    uvf = (p) => [p[0] / 2, -p[2] / 2];
  } else if (Math.abs(fn[0]) > Math.abs(fn[2])) {
    uvf = (p) => [(p[2] / 2) * Math.sign(fn[0]), p[1] / 2];
  } else {
    uvf = (p) => [(-p[0] / 2) * Math.sign(fn[2]), p[1] / 2];
  }
  const hint = tile === "seaRock" ? { k: bedK(hm) } : undefined; // the bed darkens with depth (as far.ts's does)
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
