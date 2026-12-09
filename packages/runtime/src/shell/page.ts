// The page round a running title: the picture refitted whenever the window
// changes, and window.game, the game laid open for the console and the
// harness's scripted checks.
import type { Clock } from "@df/core/time/clock.ts";

/** fit the picture now and on every resize; `fit` may be called early (by the touch controls) */
export function fitView(fit: () => void) {
  fit();
  addEventListener("resize", fit);
}

export interface GameLoopHandle {
  step: (dt: number) => void;
  render: () => void;
  clock: Clock;
}

/** window.game: the title's own handles, plus step(n) — n fixed steps, then a picture — and render() */
export function exposeGame<T extends object>(
  fields: T,
  { step, render, clock }: GameLoopHandle
) {
  const game = {
    ...fields,
    step(n = 1) {
      for (let i = 0; i < n; i += 1) {
        step(clock.step);
      }
      render();
    },
    render,
  };
  (window as unknown as { game: typeof game }).game = game;
  return game;
}
