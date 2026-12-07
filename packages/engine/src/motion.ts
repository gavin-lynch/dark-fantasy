// The motion maths every frame leans on. Exponential smoothing that reads the
// same at 30 or 60 fps (damp gives the blend factor for a rate k over dt
// seconds), angle wrapping to (-pi, pi], and the scalar/vector interpolations.
// These were re-declared in a dozen files; they are the engine's, once.
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const lerpV = (a: number[], b: number[], t: number) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// a countdown that resets itself: tick(dt) returns true on the frames it
// fires, and picks a new period (a range, or a function of the old one)
export class Timer {
  t: number;
  private readonly period: number | [number, number];

  constructor(period: number | [number, number], initial?: number) {
    this.period = period;
    this.t = initial ?? Timer.pick(period);
  }

  static pick(period: number | [number, number]) {
    return Array.isArray(period)
      ? period[0] + Math.random() * (period[1] - period[0])
      : period;
  }

  tick(dt: number) {
    this.t -= dt;
    if (this.t > 0) {
      return false;
    }
    this.t = Timer.pick(this.period);
    return true;
  }
}
