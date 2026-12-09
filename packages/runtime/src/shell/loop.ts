// The loop: logic at the clock's fixed step, the picture on its render gate
// (core's Clock decides both from each display frame's timestamp). A frozen
// loop draws every frame and runs no logic — a still for screenshots.

import type { Clock } from "@df/core/time/clock.ts";

export interface LoopHooks {
  /** one fixed logic step of clock.step seconds */
  step: (dt: number) => void;
  /** draw the picture */
  render: () => void;
  /** draw every frame and run no logic */
  frozen?: boolean;
}

type Raf = (callback: (now: number) => void) => unknown;

export function startLoop(
  clock: Clock,
  hooks: LoopHooks,
  raf: Raf = requestAnimationFrame
) {
  let running = true;
  const frame = (now: number) => {
    if (!running) {
      return;
    }
    raf(frame);
    if (hooks.frozen) {
      hooks.render();
      return;
    }
    const tick = clock.advance(now);
    for (let i = 0; i < tick.steps; i += 1) {
      hooks.step(clock.step);
    }
    if (tick.render) {
      hooks.render();
    }
  };
  raf(frame);
  return {
    stop: () => {
      running = false;
    },
  };
}
