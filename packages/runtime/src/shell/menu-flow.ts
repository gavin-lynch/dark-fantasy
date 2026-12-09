// The title/pause flow every title with a menu has: start from the title
// card, pause and resume, flip the pause pages; play waits paused when a
// phone switches away, and a touch or key press wakes the sound (on a touch
// screen the title's first touch starts it).
import type { Audio } from "../audio/audio.ts";

export type MenuMode = "title" | "play" | "paused";

export interface MenuFlowDeps {
  state: { mode: string; page: number; dialog: unknown };
  modes: {
    push: (mode: MenuMode) => void;
    pop: () => void;
    reset: (mode: MenuMode) => void;
  };
  sfx: Pick<Audio, "ctx" | "start" | "select" | "blip" | "wake">;
  /** play has begun: snap the camera and the like */
  onStart: () => void;
  /** pausing or resuming: let go of the keys held across it */
  dropHeld: () => void;
}

export function createMenuFlow({
  state,
  modes,
  sfx,
  onStart,
  dropHeld,
}: MenuFlowDeps) {
  function startGame() {
    if (state.mode !== "title") {
      return;
    }
    sfx.start();
    sfx.select();
    modes.reset("play");
    onStart();
  }

  function togglePause() {
    if (state.mode === "play") {
      modes.push("paused");
      state.page = 0;
      state.dialog = null;
      sfx.select();
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } else if (state.mode === "paused") {
      modes.pop();
      sfx.blip();
    }
    dropHeld();
  }

  function flipPage() {
    state.page = 1 - state.page;
    sfx.blip();
  }

  /** the page's listeners: a hidden page pauses touch play, a gesture wakes the sound */
  function listen(touchOn: () => boolean) {
    addEventListener("visibilitychange", () => {
      if (document.hidden && touchOn() && state.mode === "play") {
        togglePause();
      }
    });
    for (const eventType of ["touchend", "pointerup", "keydown"]) {
      addEventListener(
        eventType,
        () => {
          if (!sfx.ctx && touchOn() && state.mode === "title") {
            sfx.start();
          } else {
            sfx.wake();
          }
        },
        true
      );
    }
  }

  return { startGame, togglePause, flipPage, listen };
}
