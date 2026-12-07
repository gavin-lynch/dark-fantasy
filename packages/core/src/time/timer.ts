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
