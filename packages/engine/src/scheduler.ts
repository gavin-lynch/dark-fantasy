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
  when?: (ctx: FrameCtx) => boolean;
  update: (dt: number, ctx: FrameCtx) => void;
}

export class Scheduler {
  private readonly systems: System[] = [];

  add(system: System) {
    this.systems.push(system);
    return this;
  }

  run(ctx: FrameCtx) {
    for (const system of this.systems) {
      if (system.when && !system.when(ctx)) {
        continue;
      }
      system.update(ctx.dt, ctx);
    }
  }
}
