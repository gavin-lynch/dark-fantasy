// The environment as data: one EnvState holds what the light and air are
// doing (the key light, the fill, the sky's ambient, the fog). States blend
// (mixEnv) and key across a clock (sampleEnv): a dusk that turns to dawn, a
// day's sun path, a squall rolling in. A Climate is the title's policy that
// says which state holds now; the renderer reads the result. Colours are in
// the renderer's working space (a three.js Color fits RGB, a Vector3 fits
// Dir). Three.js-free.

export interface RGB {
  r: number;
  g: number;
  b: number;
}
export interface Dir {
  x: number;
  y: number;
  z: number;
}
export interface EnvState {
  /** toward the key light (the sun, or the moon) */
  sunDir: Dir;
  sun: RGB;
  sunK: number;
  fillDir: Dir;
  fill: RGB;
  fillK: number;
  /** the sky's ambient */
  sky: RGB;
  skyK: number;
  fog: RGB;
  fogFar: number;
}
/** the title's weather and hour: which environment holds, given its own clock */
export type Climate<C> = (ctx: C) => EnvState;

const mixRGB = (a: RGB, b: RGB, k: number): RGB => ({
  r: a.r + (b.r - a.r) * k,
  g: a.g + (b.g - a.g) * k,
  b: a.b + (b.b - a.b) * k,
});
const mixNum = (a: number, b: number, k: number) => a + (b - a) * k;
/** a direction between two, renormalized (one shared direction passes through untouched) */
function mixDir(a: Dir, b: Dir, k: number): Dir {
  if (a.x === b.x && a.y === b.y && a.z === b.z) {
    return { x: a.x, y: a.y, z: a.z };
  }
  const x = a.x + (b.x - a.x) * k,
    y = a.y + (b.y - a.y) * k,
    z = a.z + (b.z - a.z) * k,
    inv = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
  return { x: x * inv, y: y * inv, z: z * inv };
}

/** the state k of the way from a to b */
export function mixEnv(a: EnvState, b: EnvState, k: number): EnvState {
  return {
    sunDir: mixDir(a.sunDir, b.sunDir, k),
    sun: mixRGB(a.sun, b.sun, k),
    sunK: mixNum(a.sunK, b.sunK, k),
    fillDir: mixDir(a.fillDir, b.fillDir, k),
    fill: mixRGB(a.fill, b.fill, k),
    fillK: mixNum(a.fillK, b.fillK, k),
    sky: mixRGB(a.sky, b.sky, k),
    skyK: mixNum(a.skyK, b.skyK, k),
    fog: mixRGB(a.fog, b.fog, k),
    fogFar: mixNum(a.fogFar, b.fogFar, k),
  };
}

/** keyed states across a clock ([t, state], t ascending), held past either end */
export function sampleEnv(keys: readonly [number, EnvState][], t: number) {
  if (t <= keys[0][0]) {
    return keys[0][1];
  }
  for (let i = 1; i < keys.length; i += 1) {
    const [t1, b] = keys[i];
    if (t < t1) {
      const [t0, a] = keys[i - 1];
      return mixEnv(a, b, (t - t0) / (t1 - t0));
    }
  }
  return (keys.at(-1) ?? keys[0])[1];
}
