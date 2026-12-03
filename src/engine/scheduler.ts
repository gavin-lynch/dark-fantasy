// The frame's work list, as the object every engine keeps. A System is one
// per-frame job with an optional gate (a mode, a switch the game owns); the
// Scheduler runs them in the order they were added, each with the same
// context. Games declare their list once at boot; the loop just runs it.
export interface FrameCtx {
  dt: number;
  t: number;
  /** playing, not title/pause/finale: the common gate */
  playing: boolean;
}

export interface System {
  /** shown in profilers and errors */
  name?: string;
  when?: (c: FrameCtx) => boolean;
  update: (dt: number, c: FrameCtx) => void;
}

export class Scheduler {
  private readonly systems: System[] = [];

  add(s: System) {
    this.systems.push(s);
    return this;
  }

  run(c: FrameCtx) {
    for (const s of this.systems) {
      if (s.when && !s.when(c)) {
        continue;
      }
      s.update(c.dt, c);
    }
  }
}
