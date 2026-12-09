// The motion maths every frame leans on. Exponential smoothing that reads the
// same at 30 or 60 fps (damp gives the blend factor for a rate k over dt
// seconds), angle wrapping to (-pi, pi], interpolation, clamping and the cubic ease.
// These were re-declared in a dozen files; they are the engine's, once.
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const clamp = (x: number, a: number, b: number) =>
  Math.max(a, Math.min(b, x));

/** the cubic ease 3x² - 2x³ on x already in 0..1 */
export const ease = (x: number) => x * x * (3 - 2 * x);

/** the cubic ease on any x, held at 0 and 1 outside 0..1 */
export const easeClamped = (x: number) => ease(clamp(x, 0, 1));

/** 0 below a, 1 above b, eased between */
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
