// The game state's starting record: the one GameState object the step reads
// and writes and the HUD draws (shell/types.ts says what each field is).
import type { GameState } from "./types.ts";

export function newGameState(play: boolean, total: number): GameState {
  return {
    mode: play ? "play" : "title",
    t: 0,
    gems: 0,
    total,
    flash: 0,
    allDone: 0,
    prompt: null,
    promptKey: "E",
    dialog: null,
    toast: null,
    toastT: 0,
    music: true,
    toggles: [],
    page: 0,
    playT: 0,
    // hit-feel numbers live in the Feedback system below
    hp: 8,
    maxHp: 8,
    downFade: 0,
    dying: null,
    boss: null,
  };
}
