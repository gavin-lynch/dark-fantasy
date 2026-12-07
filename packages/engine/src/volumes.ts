// Volumes: the named boxes and discs a game asks "what contains this point?"
// about — the Quake trigger_brush, pared to what these games use. One source
// answers every spatial question a title hangs off a place: the enter/exit
// edges (a name card), an eased weight that swells as you walk in and glows
// near a doorway (a camera's way into a room, a light), whether a sight line
// passes through one (walls that fade), and which target is nearest within
// reach (talk, examine, a door prompt). Three.js-free.
import { damp } from "./motion.ts";

interface Pt {
  x: number;
  y: number;
  z: number;
}

/** a box footprint, or a disc when `round` is set; y0/y1 bound the height
 * band (open when absent) */
export interface Volume {
  name?: string;
  x0?: number;
  x1?: number;
  z0?: number;
  z1?: number;
  round?: { x: number; z: number; r: number };
  y0?: number;
  y1?: number;
}

export function contains(v: Volume, p: Pt) {
  // an unset side compares false, as undefined does: it contains nothing
  const {
    x0 = Number.NaN,
    x1 = Number.NaN,
    z0 = Number.NaN,
    z1 = Number.NaN,
  } = v;
  return (
    (v.round
      ? Math.hypot(p.x - v.round.x, p.z - v.round.z) < v.round.r
      : p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) &&
    (v.y0 === undefined || p.y > v.y0) &&
    (v.y1 === undefined || p.y < v.y1)
  );
}

const _s = { x: 0, y: 0, z: 0 };
/** does the segment a→b pass through the volume? sampled at `steps`
 * interior points (the ends are left out: the eye and the subject) */
export function crosses(v: Volume, a: Pt, b: Pt, steps = 14) {
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    _s.x = a.x + (b.x - a.x) * t;
    _s.y = a.y + (b.y - a.y) * t;
    _s.z = a.z + (b.z - a.z) * t;
    if (contains(v, _s)) {
      return true;
    }
  }
  return false;
}

export interface FieldStep<V> {
  entered: V[];
  exited: V[];
  /** the heaviest volume, and its weight (null and 0 when none is above 0) */
  best: V | null;
  bestW: number;
}

/**
 * A fixed list of volumes walked with a moving point. Each update reports the
 * enter/exit edges and eases a weight per volume toward 1 inside, or toward
 * `near(v, p)` outside (a doorway's glow; 0 when absent), at `rate` per second.
 */
export class VolumeField<V extends Volume> {
  readonly volumes: V[];
  readonly w: number[];
  private readonly inside: boolean[];
  private readonly near: ((v: V, p: Pt) => number) | null;
  private readonly rate: number;

  constructor(
    volumes: V[],
    near: ((v: V, p: Pt) => number) | null = null,
    rate = 3.5
  ) {
    this.volumes = volumes;
    this.near = near;
    this.rate = rate;
    this.w = volumes.map(() => 0);
    this.inside = volumes.map(() => false);
  }

  update(p: Pt, dt = 0): FieldStep<V> {
    const k = damp(this.rate, dt);
    const out: FieldStep<V> = {
      entered: [],
      exited: [],
      best: null,
      bestW: 0,
    };
    this.volumes.forEach((v, i) => {
      const inside = contains(v, p);
      const target = inside ? 1 : (this.near?.(v, p) ?? 0);
      this.w[i] += (target - this.w[i]) * k;
      if (this.w[i] > out.bestW) {
        out.bestW = this.w[i];
        out.best = v;
      }
      if (inside && !this.inside[i]) {
        out.entered.push(v);
      } else if (!inside && this.inside[i]) {
        out.exited.push(v);
      }
      this.inside[i] = inside;
    });
    return out;
  }
}

/** the candidate nearest `from` (horizontal distance) inside `reach`; ties
 * keep list order. `eligible` filters first (hidden, out of height, locked). */
export function nearest<T>(
  from: { x: number; z: number },
  candidates: Iterable<T>,
  reach: number,
  position: (c: T) => { x: number; z: number },
  eligible?: (c: T) => boolean
): T | null {
  let best: T | null = null,
    bd = reach;
  for (const c of candidates) {
    if (eligible && !eligible(c)) {
      continue;
    }
    const q = position(c),
      d = Math.hypot(q.x - from.x, q.z - from.z);
    if (d < bd) {
      best = c;
      bd = d;
    }
  }
  return best;
}
