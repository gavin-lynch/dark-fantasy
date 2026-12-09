// The water's swell: two sines in world space, so a plane heaves like a sea
// rather than flapping like a flag. The simulation floats things on it
// (sim's waveY) and the renderer moves the water's vertices by it (psx's
// "wave" chunk, its uWave the amp); the render package's wave test holds the
// shader to these numbers. Three-free.

/** the swell: its height and the two sines' time, x and z rates (the second weighted by w) */
export const WATER_WAVE = {
  amp: 0.06,
  a: { t: 1.3, x: 0.55, z: 0.35 },
  b: { t: 0.9, x: -0.23, z: 0.71, w: 0.6 },
} as const;

/** the swell's height above the water's rest level at (x, z), time t */
export function waveSum(
  x: number,
  z: number,
  t: number,
  amp: number = WATER_WAVE.amp
) {
  const { a, b } = WATER_WAVE;
  return (
    (Math.sin(t * a.t + x * a.x + z * a.z) +
      Math.sin(t * b.t + x * b.x + z * b.z) * b.w) *
    amp
  );
}
