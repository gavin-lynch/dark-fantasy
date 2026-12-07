// The water's surface as the simulation sees it: the same waves the water's
// vertex shader makes, so things float on what is drawn.

/** level is the water's rest height, which the game decides (the mere's WATER_Y) */
export function waveY(x: number, z: number, t: number, level = 0) {
  return (
    level +
    (Math.sin(t * 1.3 + x * 0.55 + z * 0.35) +
      Math.sin(t * 0.9 - x * 0.23 + z * 0.71) * 0.6) *
      0.06
  );
}
