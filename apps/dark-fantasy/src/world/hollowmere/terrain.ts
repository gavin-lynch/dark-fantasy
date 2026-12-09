// The land: Hollowmere sits on the north shore of a black mere. Behind it the hill rises to Blackspire
// Keep, 12 m up: the Grand Stair climbs straight up its face from behind the bakery to the keep's south
// gate, three wide flights between stone balustrades, with brazier pillars on the landings, and green
// shoulders of hill rolling up either side of it. West of the keep a gorge splits the hills; the keep
// road climbs gently from the village past the graveyard and up the bluff beyond the gorge, then crosses
// the great bridge straight into the keep's west gate. This module shapes that valley into the height
// field (W.heights, which world.ts's queries read) and lays down its ground tiles.
import type { Rng } from "@df/core/math/random.ts";
import { rng } from "@df/core/math/random.ts";
import { KEEP_Y } from "../../content/heights.ts";
import { cross, norm, sub } from "@df/core/math/vec3.ts";
import { clamp, smoothstep } from "@df/core/math/scalar.ts";
import type { Builder } from "@df/render/mesh/builder.ts";
import type { World } from "@df/sim/world.ts";

type PathPoint = readonly [x: number, z: number];
type RoadPoint = readonly [x: number, z: number, y: number | null];
type SegmentVisitor = (dist: number, i: number, t: number) => void;

// [x, z, height]; null = the ground's own height there
const ROAD: RoadPoint[] = [
  [-12.5, -14.6, 1.0],
  [-19.5, -14.8, null],
  [-26, -17, null],
  [-34, -18.5, null],
  [-44, -19.5, null],
  [-54, -22, null],
  [-60, -30, null],
  [-62, -45, null],
  [-61, -62, null],
  [-58.5, -84, KEEP_Y],
  [-56, -93.5, KEEP_Y],
  [-53.2, -96, KEEP_Y],
];
// the Grand Stair: three flights of twelve steps and two landings, 8 m wide, centred on the keep's gate
export const STAIR = {
  hw: 4.0,
  z0: -27,
  steps: 12,
  run: 0.55,
  rise: (KEEP_Y - 1) / 36,
  land: 3.2,
};
export const FLIGHTS = (() => {
  const flights: { z0: number; z1: number; y0: number; y1: number }[] = [];
  let z = STAIR.z0,
    y = 1.0;
  for (let i = 0; i < 3; i += 1) {
    const z1 = z - STAIR.steps * STAIR.run,
      y1 = y + STAIR.steps * STAIR.rise;
    flights.push({ z0: z, z1, y0: y, y1 });
    z = z1 - (i < 2 ? STAIR.land : 0);
    y = y1;
  }
  return flights;
})();
export const STAIR_TOP = FLIGHTS[2].z1;
export type Flight = (typeof FLIGHTS)[number];
// a flight's ramp height at z: y0 at its foot (z0), y1 at its head (z1)
export function slopeAt(flight: Flight, z: number) {
  return (
    flight.y0 +
    ((flight.y1 - flight.y0) * (flight.z0 - z)) / (flight.z0 - flight.z1)
  );
}
// a flight's steps from the foot up: each tread's z span (za behind, zb at its nosing) and its top
export function treads(flight: Flight) {
  const { steps: count, run, rise } = STAIR;
  return Array.from({ length: count }, (_, k) => ({
    za: flight.z0 - (k + 1) * run,
    zb: flight.z0 - k * run,
    top: flight.y0 + (k + 1) * rise,
  }));
}
// the stair's line: a ramp under each flight, level on the landings
function stairY(z: number) {
  if (z >= FLIGHTS[0].z0) {
    return 1.0;
  }
  for (let i = 0; i < 3; i += 1) {
    const flight = FLIGHTS[i];
    if (z >= flight.z1) {
      return slopeAt(flight, z);
    }
    if (i < 2 && z >= FLIGHTS[i + 1].z0) {
      return flight.y1;
    }
  }
  return KEEP_Y;
}
const HILL_W = 24;
// the hill's face: the stair cut down the middle, rolling green shoulders either side, flat on top
function hillH(x: number, z: number) {
  if (z > -24) {
    return null;
  }
  if (z < STAIR_TOP - 0.6) {
    return KEEP_Y;
  }
  const base = stairY(Math.min(z, -24.5)),
    absX = Math.abs(x);
  if (absX < STAIR.hw + 1.0) {
    return base - (z < -27.3 ? 0.6 : 0.3); // well under the steps, so the two never touch
  }
  const climb = clamp((-24 - z) / (-24 - STAIR_TOP), 0, 1);
  return (
    base +
    2.4 *
      Math.sin(Math.PI * climb) *
      (0.75 + 0.25 * Math.sin(x * 0.33 + z * 0.21)) *
      smoothstep(STAIR.hw + 1.0, STAIR.hw + 7.5, absX)
  );
}
const inStair = (x: number, z: number) =>
  Math.abs(x) < STAIR.hw + 2.5 && z < -24.3 && z > STAIR_TOP - 1;
// the paved avenue from the square up to the stair foot, and the forecourt there: the ground itself, flat and flagged
// (raised paving laid over the jittered ground flickered against it once the vertices snap)
const paved = (x: number, z: number) =>
  Math.abs(x) < 6.01 && z > -26.01 && z < -15.99;
// paths (mud), as polylines in x, z: just the look of the ground
const PATHS: PathPoint[][] = [
  ROAD.map(([x, z]): PathPoint => [x, z]),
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
function segDist(
  x: number,
  z: number,
  polyline: readonly (PathPoint | RoadPoint)[],
  onSegment: SegmentVisitor
) {
  for (let i = 0; i < polyline.length - 1; i += 1) {
    const [ax, az] = polyline[i],
      [bx, bz] = polyline[i + 1],
      vx = bx - ax,
      vz = bz - az;
    const t = clamp(
      ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz),
      0,
      1
    );
    onSegment(Math.hypot(x - ax - vx * t, z - az - vz * t), i, t);
  }
}
function pathDist(x: number, z: number) {
  let best = 99;
  const nearer = (dist: number) => {
    best = Math.min(best, dist);
  };
  for (const polyline of PATHS) {
    segDist(x, z, polyline, nearer);
  }
  return best;
}
export const inPlaza = (x: number, z: number) =>
  x > -12.5 &&
  x < 10.5 &&
  z > -15.5 &&
  z < 6.5 &&
  !(x < -10.5 && z > 4.5) &&
  !(x > 8.5 && z > 4.5);
export const inCourt = (x: number, z: number) =>
  x > -21.5 && x < 21.5 && z > -105.5 && z < -68.5;
export const onTerrace = (x: number, z: number) =>
  x > -29 && x < 29 && z > -66.5 && z < STAIR_TOP - 0.2;
const inGraves = (x: number, z: number) =>
  x > -39.5 && x < -30 && z > -14.5 && z < -0.5;
const GORGE = (x: number) =>
  smoothstep(-48, -45, x) * (1 - smoothstep(-34, -31, x));

// the shape of the valley before the road is cut into it
function natural(x: number, z: number) {
  let height = 1.0;
  height -= 3.6 * smoothstep(11, 26, z) + 1.6 * smoothstep(26, 42, z); // the shore, then the bed of the mere
  const coast = 1 - smoothstep(10, 24, z);
  const raise = (target: number, mask: number) => {
    if (mask > 0) {
      height += Math.max(0, target - height) * mask;
    }
  }; // lift toward a height, by a mask
  raise(4.1, smoothstep(-15, -29, x) * (1 - smoothstep(4, 14, z))); // the graveyard hill
  raise(
    4.0,
    smoothstep(11.6, 13.6, x) *
      (1 - smoothstep(2, 11, z)) *
      (1 - smoothstep(-30, -38, z))
  ); // the mill terrace (and its ramp down to the shore)
  raise(7.5, smoothstep(-23, -33, z) * smoothstep(31, 35, x)); // wooded ridge east of the crag
  // the hill under the keep: the switchback benches across its face, falling away at the sides; flat on top
  const hillHeight = hillH(x, z);
  if (hillHeight !== null) {
    raise(hillHeight, 1 - smoothstep(HILL_W, HILL_W + 8, Math.abs(x)));
  }
  raise(
    4.1 + (KEEP_Y - 4.1) * smoothstep(-20, -72, z),
    smoothstep(-44, -50, x)
  ); // the bluff west of the gorge, climbing gently north
  raise(22, smoothstep(-64, -70, x) * coast); // cliffs at the west end
  raise(15, smoothstep(40, 46, x) * (1 - smoothstep(4, 16, z)) * coast); // cliffs east
  const gorgeMask = smoothstep(-18, -26, z) * GORGE(x); // the gorge, opening into the valley by the graveyard
  raise(
    KEEP_Y,
    (1 - smoothstep(29, 34, Math.abs(x))) *
      smoothstep(STAIR_TOP + 0.3, STAIR_TOP - 1.2, z)
  ); // the hilltop, out to the gorge's edge
  if (gorgeMask > 0) {
    height += (0.8 + 0.6 * Math.sin(z * 0.4) - height) * gorgeMask;
  }
  if (z > -6.01 && z < -1.99 && x < 13.99 && x > 7) {
    height = Math.min(height, 1.0); // the stair cut
  }
  if (inPlaza(x, z)) {
    height = 1.0;
  }
  if (inCourt(x, z) || onTerrace(x, z)) {
    height = KEEP_Y;
  }
  return height;
}
const ROADY = ROAD.map(([x, z, y]) => y ?? natural(x, z));
// the road's own height where it runs (it cuts into slopes and runs on banks), and how much it holds the ground
function roadAt(x: number, z: number) {
  let best = 99,
    y = 0,
    b2 = 99,
    y2 = 0;
  segDist(x, z, ROAD, (dist, i, t) => {
    if (dist < best) {
      best = dist;
      y = ROADY[i] + (ROADY[i + 1] - ROADY[i]) * t;
    }
  });
  void b2;
  void y2;
  return { y, w: 1 - smoothstep(2.2, 4.6, best) };
}
function baseH(x: number, z: number) {
  let height = natural(x, z);
  const road = roadAt(x, z);
  if (road.w > 0 && !inPlaza(x, z)) {
    height += (road.y - height) * road.w;
  }
  return height;
}

// the lake bed's light falls off with depth, the same in the valley and beyond it, so there's no seam under the water
export const bedK = (h: number) =>
  Math.max(0.62, Math.min(1, 1 - (-h - 2.5) * 0.14));
export function buildTerrain(builder: Builder, world: World) {
  const { n: gridSize, cell } = world;
  terrainHeights(world);
  const nAt = (i: number, j: number) =>
    norm([
      -(world.hAt(i + 1, j) - world.hAt(i - 1, j)) / (2 * cell),
      1,
      -(world.hAt(i, j + 1) - world.hAt(i, j - 1)) / (2 * cell),
    ]);
  const tileRand = rng(9);
  for (let j = 0; j < gridSize; j += 1) {
    for (let i = 0; i < gridSize; i += 1) {
      terrainCell(builder, world, nAt, tileRand, i, j);
    }
  }
}
// the height at every grid point: paved and built-up ground is flat, the rest a little rough
function terrainHeights(world: World) {
  const { n: gridSize, cell } = world,
    rand = rng(5);
  for (let j = 0; j <= gridSize; j += 1) {
    for (let i = 0; i <= gridSize; i += 1) {
      const x = world.originX + i * cell,
        z = world.originZ + j * cell;
      let height = paved(x, z) ? 1.0 : baseH(x, z);
      if (Math.abs(x) < 10.01 && z > -102.01 && z < -85.99) {
        height = KEEP_Y - 0.5; // under the great hall's floor: well below it, so the two never touch
      }
      if (!flatGround(x, z)) {
        height += (rand() - 0.5) * 0.22 * (height > 0.5 ? 1 : 0.5);
      }
      world.heights[j * (gridSize + 1) + i] = height;
    }
  }
}
function flatGround(x: number, z: number) {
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
function terrainTile(
  centerX: number,
  centerZ: number,
  steep: boolean,
  high: number,
  mean: number,
  toPath: number,
  roll: number
) {
  if (inCourt(centerX, centerZ)) {
    return "cobble";
  }
  if (
    paved(centerX, centerZ) ||
    (Math.abs(centerX) < STAIR.hw && centerZ > -28.01 && centerZ < -15)
  ) {
    return "cobble"; // the square's setts run on up the avenue to the first step
  }
  if (inStair(centerX, centerZ) && Math.abs(centerX) < STAIR.hw + 0.6) {
    return "castleTop";
  }
  if (steep) {
    return high > 3 && mean > high - 1.4 ? "rockGrass" : "rock";
  }
  if (mean < 0.75 || centerZ > 11.5) {
    return shoreTile(mean);
  }
  if (inPlaza(centerX, centerZ)) {
    return "cobble";
  }
  if (onTerrace(centerX, centerZ)) {
    return "castleTop";
  }
  if (toPath < 1.8) {
    return mean > 9 ? "dirt" : "mud";
  }
  return meadowTile(centerX, centerZ, mean, roll);
}
function shoreTile(mean: number) {
  if (mean < -2.5) {
    return "seaRock";
  }
  if (mean < 0.3) {
    return "mud";
  }
  return "sand";
}
function meadowTile(
  centerX: number,
  centerZ: number,
  mean: number,
  roll: number
) {
  if (inGraves(centerX, centerZ)) {
    return roll < 0.2 ? "flowers" : "grassDark";
  }
  if (GORGE(centerX) > 0.5 && centerZ < -20) {
    if (roll < 0.25) {
      return "rock";
    }
    return roll < 0.4 ? "flowers" : "grassDark";
  }
  if (centerZ < -24.5 || mean > 6) {
    return roll < 0.08 ? "flowers" : "grassDark";
  }
  if (roll < 0.08) {
    return "flowers";
  }
  return roll < 0.3 ? "grassDark" : "grass";
}
function terrainCell(
  builder: Builder,
  world: World,
  nAt: (i: number, j: number) => number[],
  tileRand: Rng,
  i: number,
  j: number
) {
  const { cell } = world;
  const x0 = world.originX + i * cell,
    z0 = world.originZ + j * cell,
    x1 = x0 + cell,
    z1 = z0 + cell,
    centerX = x0 + 1,
    centerZ = z0 + 1;
  const h00 = world.hAt(i, j),
    h10 = world.hAt(i + 1, j),
    h01 = world.hAt(i, j + 1),
    h11 = world.hAt(i + 1, j + 1);
  const high = Math.max(h00, h10, h01, h11),
    low = Math.min(h00, h10, h01, h11),
    mean = (h00 + h10 + h01 + h11) / 4;
  const steep = high - low > 1.5;
  const toPath = pathDist(centerX, centerZ),
    roll = tileRand();
  const tile: string = terrainTile(
    centerX,
    centerZ,
    steep,
    high,
    mean,
    toPath,
    roll
  );
  const a = [x0, h01, z1],
    b = [x1, h11, z1],
    c = [x1, h10, z0],
    d = [x0, h00, z0];
  const na = nAt(i, j + 1),
    nb = nAt(i + 1, j + 1),
    nc = nAt(i + 1, j),
    nd = nAt(i, j);
  // uvs: from above on flat cells; on steep ones from the side, so rock isn't stretched down the cliff
  const faceNormal = norm(cross(sub(b, a), sub(d, a)));
  let uvf: (p: number[]) => number[];
  if (!steep) {
    uvf = (p) => [p[0] / 2, -p[2] / 2];
  } else if (Math.abs(faceNormal[0]) > Math.abs(faceNormal[2])) {
    uvf = (p) => [(p[2] / 2) * Math.sign(faceNormal[0]), p[1] / 2];
  } else {
    uvf = (p) => [(-p[0] / 2) * Math.sign(faceNormal[2]), p[1] / 2];
  }
  const hint = tile === "seaRock" ? { k: bedK(mean) } : undefined; // the bed darkens with depth (as far.ts's does)
  builder.tri(a, b, c, uvf(a), uvf(b), uvf(c), tile, {
    want: [0, 1, 0],
    ns: [na, nb, nc],
    hint,
  });
  builder.tri(a, c, d, uvf(a), uvf(c), uvf(d), tile, {
    want: [0, 1, 0],
    ns: [na, nc, nd],
    hint,
  });
}
