// Talk-box runtime: paging long lines, advancing dialog, TALK/CLIMB prompts.
// Scripts stay in dialogue.ts; this is the genre shell main.ts used to own.
import { wrap } from "@df/runtime/ui/hud.ts";

/** Split long NPC lines into HUD pages (four rows of 34). */
export function pages(lines: string[]): string[] {
  return lines.flatMap((line) => {
    const rows = wrap(line, 34),
      per = Math.ceil(rows.length / Math.ceil(rows.length / 4)),
      out: string[] = [];
    for (let i = 0; i < rows.length; i += per) {
      out.push(rows.slice(i, i + per).join(" "));
    }
    return out;
  });
}

export interface DialogDeps {
  state: {
    dialog: null | {
      npc: unknown;
      name: string;
      lines: string[];
      i: number;
      chars: number;
      done: boolean;
      shown: string;
    };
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
  inp: { use?: boolean; jump?: boolean; attack?: boolean },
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
    advanceDialog(dt, inp, deps);
  } else if (playing && player.canClimb) {
    state.prompt = "CLIMB";
    state.promptKey = "SPACE";
  } else if (playing && near) {
    state.prompt = "TALK";
    state.promptKey = "E";
    if (inp.use) {
      state.dialog = {
        npc: near,
        name: near.name,
        lines: pages(finaleStarted() && near.happy ? near.happy : near.lines),
        i: 0,
        chars: 0,
        done: false,
        shown: "",
      };
      sfx.select();
      talked = true;
      near.onTalk?.();
    }
  }
  return talked;
}

export function advanceDialog(
  dt: number,
  inp: { use?: boolean; jump?: boolean; attack?: boolean },
  deps: DialogDeps
): void {
  const { state, sfx } = deps;
  const { dialog } = state;
  if (!dialog) {
    return;
  }
  const line = dialog.lines[dialog.i];
  if (!dialog.done) {
    const before = Math.floor(dialog.chars);
    dialog.chars += dt * 42;
    const now = Math.floor(dialog.chars);
    if (now !== before && now % 2 === 0) {
      sfx.blip();
    }
    dialog.shown = line.slice(0, now);
    if (now >= line.length) {
      dialog.done = true;
      dialog.shown = line;
    }
  }
  if (inp.use || inp.jump || inp.attack) {
    if (!dialog.done) {
      dialog.done = true;
      dialog.shown = line;
      dialog.chars = line.length;
    } else if (dialog.i + 1 < dialog.lines.length) {
      dialog.i += 1;
      dialog.chars = 0;
      dialog.done = false;
      dialog.shown = "";
      sfx.blip();
    } else {
      state.dialog = null;
    }
  }
}
