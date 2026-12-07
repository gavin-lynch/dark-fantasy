// Walking a waypoint circuit: the state a strolling NPC carries — where in
// the loop it is, the pause left at a spot, the turn-to face there — and the
// step that advances it (the classic patrol/stroll machine). Games own the
// gates around it (stop for the player, dialog, the mode) and the shape of
// the ground; the walker just moves an XZ position along the circuit and
// reports the speed and heading it used.
export interface Waypoint {
  x: number;
  z: number;
  /** which way to turn while paused here; null/omitted keeps the walk facing */
  face?: number | null;
  /** seconds to pause here; omitted means a casual 1.2-3.2 */
  wait?: number;
}

export interface WalkStep {
  /** the speed used this frame (0 while pausing or just arrived) */
  sp: number;
  /** which way the walk is heading, when it is heading anywhere */
  heading: number | null;
}

export class Waypath {
  readonly pts: Waypoint[];
  /** the next waypoint, and the circuit's current pause and face */
  i = 1;
  wait: number;
  face: number | null;

  constructor(pts: Waypoint[]) {
    this.pts = pts;
    this.wait = pts[0].wait ?? 2;
    this.face = pts[0].face ?? null;
  }

  step(
    pos: { x: number; y: number; z: number },
    dt: number,
    speed: number,
    ground: (x: number, z: number, y: number) => number
  ): WalkStep {
    if (this.wait > 0) {
      this.wait -= dt;
      return { sp: 0, heading: null };
    }
    const target = this.pts[this.i],
      dx = target.x - pos.x,
      dz = target.z - pos.z,
      dist = Math.hypot(dx, dz);
    if (dist < 0.12) {
      this.face = target.face ?? null;
      this.wait = target.wait ?? 1.2 + Math.random() * 2;
      this.i = (this.i + 1) % this.pts.length;
      return { sp: 0, heading: null };
    }
    this.face = null;
    const stepSpeed = Math.min(speed, dist * 3);
    pos.x += (dx / dist) * stepSpeed * dt;
    pos.z += (dz / dist) * stepSpeed * dt;
    pos.y = ground(pos.x, pos.z, pos.y + 0.4);
    return { sp: stepSpeed, heading: Math.atan2(dx, dz) };
  }
}
