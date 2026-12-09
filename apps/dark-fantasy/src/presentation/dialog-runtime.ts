// When a talk opens, and the TALK/CLIMB prompts; the box itself is the
// runtime's (ui/dialog.ts), the scripts are dialogue.ts's.
import type { Dialog, DialogPress } from "@df/runtime/ui/dialog.ts";
import { advanceDialog, openDialog } from "@df/runtime/ui/dialog.ts";

export interface DialogDeps {
  state: {
    dialog: Dialog | null;
    prompt: string | null;
    promptKey: string | null;
  };
  player: { canClimb: boolean };
  sfx: { select: () => void; blip: () => void };
  finaleStarted: () => boolean;
}

/** The dialog box and the TALK/CLIMB prompts; true while the knight is busy talking. */
export function talkStep(
  dt: number,
  inp: DialogPress,
  playing: boolean,
  near: null | {
    name: string;
    lines: string[];
    happy?: string[];
    onTalk?: () => void;
  },
  deps: DialogDeps
): boolean {
  const { state, player, sfx, finaleStarted } = deps;
  let talked = false;
  if (playing && state.dialog) {
    talked = true;
    advanceDialog(dt, inp, state, () => sfx.blip());
  } else if (playing && player.canClimb) {
    state.prompt = "CLIMB";
    state.promptKey = "SPACE";
  } else if (playing && near) {
    state.prompt = "TALK";
    state.promptKey = "E";
    if (inp.use) {
      state.dialog = openDialog(
        near,
        near.name,
        finaleStarted() && near.happy ? near.happy : near.lines
      );
      sfx.select();
      talked = true;
      near.onTalk?.();
    }
  }
  return talked;
}
