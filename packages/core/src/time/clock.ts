// The frame clock: logic at a fixed step, the picture on its own gate.
// Each display frame hands advance() the timestamp; it answers how many
// fixed logic steps to run (the wall time owed, capped so a stall never
// turns into a spiral of catch-up) and whether to draw this frame. With
// renderEvery set (1/30: the PS1's 30 fps) the picture skips frames while
// logic keeps its step; 0 draws every frame. Timestamps are the caller's
// (requestAnimationFrame's, performance.now(), or a test's), in ms.

export interface ClockOpts {
  /** the logic step, seconds (default 1/60) */
  step?: number;
  /** the longest frame counted, seconds; a stall beyond it is dropped (default 0.1) */
  maxFrame?: number;
  /** the most logic steps one frame runs; past it the debt is forgiven (default 6) */
  maxSteps?: number;
  /** seconds between drawn frames; 0 draws every frame (default 0) */
  renderEvery?: number;
  /** how early a gated frame may draw, so vsync jitter never skips one (default 0.004) */
  renderSlack?: number;
}

export interface Tick {
  /** fixed logic steps to run this frame */
  steps: number;
  /** draw this frame */
  render: boolean;
}

export class Clock {
  readonly step: number;
  readonly maxFrame: number;
  readonly maxSteps: number;
  readonly renderSlack: number;
  /** seconds between drawn frames; may change between frames (a 30/60 fps toggle) */
  renderEvery: number;
  private last: number;
  /** owed logic time; starts one step in, so the first drawn frame has had an update */
  private owed: number;
  /** time since the last drawn frame */
  private sinceDraw = 1;

  constructor(start: number, opts: ClockOpts = {}) {
    this.step = opts.step ?? 1 / 60;
    this.maxFrame = opts.maxFrame ?? 0.1;
    this.maxSteps = opts.maxSteps ?? 6;
    this.renderEvery = opts.renderEvery ?? 0;
    this.renderSlack = opts.renderSlack ?? 0.004;
    this.last = start;
    this.owed = this.step;
  }

  advance(now: number): Tick {
    const dt = Math.max(0, Math.min(this.maxFrame, (now - this.last) / 1000));
    this.last = now;
    this.owed += dt;
    this.sinceDraw += dt;
    let steps = 0;
    while (this.owed >= this.step && steps < this.maxSteps) {
      this.owed -= this.step;
      steps += 1;
    }
    if (steps === this.maxSteps) {
      this.owed = 0;
    }
    const every = this.renderEvery;
    const gate = every ? every - this.renderSlack : 0;
    if (this.sinceDraw < gate) {
      return { steps, render: false };
    }
    this.sinceDraw = every
      ? Math.max(0, Math.min(this.sinceDraw - every, every))
      : 0;
    return { steps, render: true };
  }
}
