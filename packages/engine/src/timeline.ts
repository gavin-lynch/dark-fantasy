// Sequences as data: a clock and an ordered list of tracks, evaluated on each
// update in the order they were declared. A cue fires once, on the first
// update its clock is past `at`; a span runs on every update with
// from <= t < to, handed k = (t - from) / dur, capped at 1. What the tracks
// do (a camera shot, a light ramp, a door, a caption) is the title's; this is
// the clock and the order. Three.js-free.

export interface Cue {
  at: number;
  fire: () => void;
}
export interface Span {
  from: number;
  /** exclusive; default: forever */
  to?: number;
  /** the seconds k takes to reach 1; default to - from */
  dur?: number;
  run: (k: number, t: number, dt: number) => void;
}
export type Track = Cue | Span;

export class Timeline {
  /** seconds since start; -1 before it */
  t = -1;
  readonly tracks: readonly Track[];
  /** the clock time the sequence ends at (onEnd fires on the first update at or past it) */
  readonly end: number;
  readonly onEnd: (() => void) | null;
  private readonly fired: boolean[];

  constructor(
    tracks: readonly Track[],
    { end = Number.POSITIVE_INFINITY, onEnd = null as (() => void) | null } = {}
  ) {
    this.tracks = tracks;
    this.end = end;
    this.onEnd = onEnd;
    this.fired = tracks.map(() => false);
  }

  /** start the clock; false if it has already started */
  start() {
    if (this.t >= 0) {
      return false;
    }
    this.t = 0;
    this.fired.fill(false);
    return true;
  }

  update(dt: number) {
    this.t += dt;
    const { t } = this;
    this.tracks.forEach((track, i) => {
      if ("at" in track) {
        if (!this.fired[i] && t > track.at) {
          this.fired[i] = true;
          track.fire();
        }
        return;
      }
      const to = track.to ?? Number.POSITIVE_INFINITY;
      if (t >= track.from && t < to) {
        const dur = track.dur ?? to - track.from;
        track.run(Math.min(1, (t - track.from) / dur), t, dt);
      }
    });
    if (t >= this.end) {
      this.onEnd?.();
    }
  }
}

const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** a there-and-back weight at `t` seconds: eases up over `rise`, holds for
 * `hold`, eases back over `fall`; 0 outside (a glance, a flash, a duck) */
export function envelope(t: number, rise: number, hold: number, fall: number) {
  const total = rise + hold + fall;
  if (t <= 0 || t >= total) {
    return 0;
  }
  const back = rise + hold;
  return smooth(t / rise) * (1 - smooth((t - back) / (total - back)));
}
