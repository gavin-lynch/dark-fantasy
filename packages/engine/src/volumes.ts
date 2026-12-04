// Trigger volumes: the named boxes (and flat discs) a game asks "what
// contains this point?" about, plus the enter/exit edges — the Quake
// trigger_brush, pared to what this engine's games actually use.
// Consumers: the valley's name cards (std/rooms.ts); anything that should
// fire once on walking in or out registers here instead of hand-rolling a
// `lastRegion` comparison.
export interface Volume {
  name?: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** the floor the point must stand above, if any */
  y0?: number;
}

export function contains(v: Volume, p: { x: number; y: number; z: number }) {
  return (
    p.x > v.x0 &&
    p.x < v.x1 &&
    p.z > v.z0 &&
    p.z < v.z1 &&
    (v.y0 === undefined || p.y > v.y0)
  );
}

// walks a fixed list of volumes with a moving point and reports the edges:
// which it entered and left since the last update
export class VolumeTracker {
  private inside = new Set<number>();

  private readonly volumes: Volume[];

  constructor(volumes: Volume[]) {
    this.volumes = volumes;
  }

  update(p: { x: number; y: number; z: number }) {
    const now = new Set<number>();
    this.volumes.forEach((v, i) => {
      if (contains(v, p)) {
        now.add(i);
      }
    });
    const entered: Volume[] = [];
    const exited: Volume[] = [];
    for (const i of now) {
      if (!this.inside.has(i)) {
        entered.push(this.volumes[i]);
      }
    }
    for (const i of this.inside) {
      if (!now.has(i)) {
        exited.push(this.volumes[i]);
      }
    }
    this.inside = now;
    return { entered, exited };
  }
}
