// Volumes: the named boxes and discs a game asks "what contains this point?"
// about — the Quake trigger_brush, pared to what these games use. One source
// answers every spatial question a title hangs off a place: the enter/exit
// edges (a name card), an eased weight that swells as you walk in and glows
// near a doorway (a camera's way into a room, a light), whether a sight line
// passes through one (walls that fade), and which target is nearest within
// reach (talk, examine, a door prompt). Three.js-free.
import { damp } from "../math/scalar.ts";

interface Point {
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

export function contains(volume: Volume, point: Point) {
  // an unset side compares false, as undefined does: it contains nothing
  const {
    x0 = Number.NaN,
    x1 = Number.NaN,
    z0 = Number.NaN,
    z1 = Number.NaN,
  } = volume;
  return (
    (volume.round
      ? Math.hypot(point.x - volume.round.x, point.z - volume.round.z) <
        volume.round.r
      : point.x > x0 && point.x < x1 && point.z > z0 && point.z < z1) &&
    (volume.y0 === undefined || point.y > volume.y0) &&
    (volume.y1 === undefined || point.y < volume.y1)
  );
}

const _sample = { x: 0, y: 0, z: 0 };
/** does the segment a→b pass through the volume? sampled at `steps`
 * interior points (the ends are left out: the eye and the subject) */
export function crosses(volume: Volume, a: Point, b: Point, steps = 14) {
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    _sample.x = a.x + (b.x - a.x) * t;
    _sample.y = a.y + (b.y - a.y) * t;
    _sample.z = a.z + (b.z - a.z) * t;
    if (contains(volume, _sample)) {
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
  private readonly near: ((v: V, point: Point) => number) | null;
  private readonly rate: number;

  constructor(
    volumes: V[],
    near: ((v: V, point: Point) => number) | null = null,
    rate = 3.5
  ) {
    this.volumes = volumes;
    this.near = near;
    this.rate = rate;
    this.w = volumes.map(() => 0);
    this.inside = volumes.map(() => false);
  }

  update(point: Point, dt = 0): FieldStep<V> {
    const ease = damp(this.rate, dt);
    const out: FieldStep<V> = {
      entered: [],
      exited: [],
      best: null,
      bestW: 0,
    };
    this.volumes.forEach((volume, i) => {
      const inside = contains(volume, point);
      const target = inside ? 1 : (this.near?.(volume, point) ?? 0);
      this.w[i] += (target - this.w[i]) * ease;
      if (this.w[i] > out.bestW) {
        out.bestW = this.w[i];
        out.best = volume;
      }
      if (inside && !this.inside[i]) {
        out.entered.push(volume);
      } else if (!inside && this.inside[i]) {
        out.exited.push(volume);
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
  position: (candidate: T) => { x: number; z: number },
  eligible?: (candidate: T) => boolean
): T | null {
  let best: T | null = null,
    bestDist = reach;
  for (const candidate of candidates) {
    if (eligible && !eligible(candidate)) {
      continue;
    }
    const pos = position(candidate),
      dist = Math.hypot(pos.x - from.x, pos.z - from.z);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}
