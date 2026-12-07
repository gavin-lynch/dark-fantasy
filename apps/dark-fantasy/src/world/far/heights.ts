// The shape of the far lands: value noise, ridges and fbm, the valley's square kept clear, the lake
// and its far shore, the gorge, forest and farmland masks, and the height field that blends the
// valley's own ground out into them over 70 m.
import { clamp, smoothstep } from "@df/core/math/scalar.ts";
import type { World } from "@df/sim/world.ts";
import { FALLS, ISLES, TARN } from "../../content/far-places.ts";

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const VALLEY_X = 20,
  VALLEY_Z = -28,
  HALF = 92;
// signed distance outside the valley's square of ground
export const outside = (x: number, z: number) => {
  const qx = Math.abs(x - VALLEY_X) - HALF,
    qz = Math.abs(z - VALLEY_Z) - HALF;
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0)
  );
};

// value noise
const hash2 = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43_758.5453;
  return s - Math.floor(s);
};
function vnoise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j,
    su = u * u * (3 - 2 * u),
    sv = v * v * (3 - 2 * v);
  const a = hash2(i, j),
    b = hash2(i + 1, j),
    c = hash2(i, j + 1),
    d = hash2(i + 1, j + 1);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
const fbm = (x: number, z: number, octaves = 4) => {
  let sum = 0,
    amp = 0.5,
    freq = 1,
    total = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * vnoise(x * freq + i * 17.3, z * freq - i * 9.1);
    total += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / total;
};
const ridge = (x: number, z: number, octaves = 4) => {
  let sum = 0,
    amp = 0.5,
    freq = 1,
    total = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum +=
      amp *
      (1 - Math.abs(2 * vnoise(x * freq - i * 5.7, z * freq + i * 13.1) - 1));
    total += amp;
    amp *= 0.5;
    freq *= 2.13;
  }
  return sum / total;
};

// the far shore of the lake, wandering, with the Lantern Bearer's headland pushing out
export const farShore = (x: number) =>
  232 +
  46 * Math.sin(x * 0.0105 + 0.8) +
  20 * Math.sin(x * 0.033 + 2.1) -
  72 * Math.exp(-(((x - 218) / 42) ** 2));
export function lakeK(x: number, z: number) {
  const nearZ = 11 + 5 * Math.sin(x * 0.02 + 1),
    farZ = farShore(x);
  const ends =
    1 - smoothstep(440, 580, Math.abs(x - 20) + 40 * Math.sin(z * 0.013));
  return (
    smoothstep(nearZ, nearZ + 16, z) *
    (1 - smoothstep(farZ - 28, farZ, z)) *
    ends
  );
}
export const forest = (x: number, z: number) =>
  fbm(x / 95 + 5, z / 95 - 8, 3) +
  0.12 * smoothstep(-125, -150, z) * (1 - smoothstep(-280, -300, z)); // thicker in the valley behind the keep
export const farmland = (x: number, z: number) =>
  x > 128 && x < 430 && z > -215 && z < -2;
// the gorge's valley, running on north from the valley's edge to the tarn under the falls
function gorge(z: number) {
  const t = clamp((-120 - z) / 182, 0, 1);
  return {
    x: mix(-39.5, TARN.x, smoothstep(0, 1, t)) + 10 * Math.sin(t * Math.PI * 2),
    y: 1.2 + 3 * t,
    hw: 7 + 12 * t,
  };
}

// the far landscape itself
function landH(x: number, z: number) {
  const dist = Math.max(0, outside(x, z)),
    radius = Math.hypot(x - VALLEY_X, z - VALLEY_Z) || 1,
    dirX = (x - VALLEY_X) / radius,
    dirZ = (z - VALLEY_Z) / radius;
  const broadNoise = fbm(x / 170, z / 170),
    fineNoise = fbm(x / 55 + 31, z / 55 - 17, 3);
  let height = 5 + 14 * broadNoise + 5 * fineNoise;
  height += 20 * smoothstep(-70, -120, x) * (1 - smoothstep(0, 30, z) * 0.6); // the west moor stands high, level with the cliffs
  height += 9 * smoothstep(100, 140, x) * (1 - smoothstep(-10, 20, z)); // the east plateau rolls on
  height += 16 * smoothstep(240, 310, z); // the far shore rises into hills
  // the falls' massif: a high shoulder of rock the falls pour off, only round them (the rest of the north is peaks)
  const massifK = Math.exp(
    -(((x - FALLS.x) / 75) ** 2) - ((z - FALLS.z + 40) / 70) ** 2 * 0.5
  );
  height +=
    (62 + 95 * ridge(x / 70 + 2, z / 70 - 1) ** 1.6) *
    smoothstep(FALLS.z + 8, FALLS.z - 22, z) *
    massifK;
  // the great range, ridged peaks: close behind the scarp in the north, further off round the rest
  const northK = smoothstep(0.2, 0.8, -dirZ),
    westK = smoothstep(0.2, 0.8, -dirX),
    eastK = smoothstep(0.2, 0.8, dirX);
  const start = 420 - 220 * northK - 160 * westK * (1 - northK) - 20 * eastK;
  height +=
    smoothstep(start - 40, start + 170, dist) *
    (35 + 180 * ridge(x / 210 + 3, z / 210 - 5) ** 2.2);
  // the gorge's valley and the tarn
  const gorgeHere = gorge(z),
    gorgeK =
      (1 -
        smoothstep(
          gorgeHere.hw,
          gorgeHere.hw + 24,
          Math.abs(x - gorgeHere.x)
        )) *
      smoothstep(-118, -126, z) *
      (1 - smoothstep(-298, -310, z));
  height = mix(height, gorgeHere.y + 2 * vnoise(x / 9, z / 9), gorgeK);
  height = mix(
    height,
    0.4,
    1 -
      smoothstep(
        TARN.r * 0.55,
        TARN.r * 1.35,
        Math.hypot(x - TARN.x, z - TARN.z)
      )
  );
  // the lake, and the islands in it
  height = mix(height, -4.5, lakeK(x, z));
  for (const isle of ISLES) {
    const k = Math.max(
      0,
      1 - Math.hypot(x - isle.x, z - isle.z) ** 2 / (isle.r * isle.r)
    );
    if (k > 0) {
      height = Math.max(
        height,
        (isle.h + 5.5) * k ** 0.7 * (0.85 + 0.3 * fineNoise) - 5.5
      );
    }
  }
  return height;
}
// the ground anywhere outside: the valley's own edge, blending out into the far landscape
export function farH(world: Pick<World, "H">, x: number, z: number) {
  const dist = outside(x, z);
  if (dist < 0) {
    return world.H(x, z) - 0.6;
  }
  const edge = world.H(clamp(x, -72, 112), clamp(z, -120, 64));
  return mix(edge, landH(x, z), smoothstep(0, 70, dist));
}
