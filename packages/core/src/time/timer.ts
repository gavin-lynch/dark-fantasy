// a countdown that resets itself: tick(dt) returns true on the frames it
// fires, and picks a new period (a fixed one, a range, or a function that
// draws one). It fires once t reaches 0; strict, once it passes below 0.
// t is the seconds left, readable between ticks.
export type Period = number | [number, number] | (() => number);

export class Timer {
  t: number;
  private readonly period: Period;
  private readonly strict: boolean;

  constructor(period: Period, initial?: number, { strict = false } = {}) {
    this.period = period;
    this.strict = strict;
    this.t = initial ?? Timer.pick(period);
  }

  static pick(period: Period) {
    if (typeof period === "function") {
      return period();
    }
    return Array.isArray(period)
      ? period[0] + Math.random() * (period[1] - period[0])
      : period;
  }

  tick(dt: number) {
    this.t -= dt;
    if (this.strict ? this.t >= 0 : this.t > 0) {
      return false;
    }
    this.t = Timer.pick(this.period);
    return true;
  }
}
