// Talk-box runtime: paging long lines, advancing dialog, TALK/CLIMB prompts.
// Scripts stay in dialogue.ts; this is the genre shell main.ts used to own.
import { wrap } from "@df/kit/hud.ts";

/** Split long NPC lines into HUD pages (four rows of 34). */
export function pages(lines: string[]): string[] {
  return lines.flatMap((ln) => {
    const r = wrap(ln, 34),
      per = Math.ceil(r.length / Math.ceil(r.length / 4)),
      out: string[] = [];
    for (let i = 0; i < r.length; i += per) {
      out.push(r.slice(i, i + per).join(" "));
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
  finaleT: () => number;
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
  const { state, player, sfx, finaleT } = deps;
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
        lines: pages(finaleT() >= 0 && near.happy ? near.happy : near.lines),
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
  const d = state.dialog;
  if (!d) {
    return;
  }
  const line = d.lines[d.i];
  if (!d.done) {
    const before = Math.floor(d.chars);
    d.chars += dt * 42;
    const now = Math.floor(d.chars);
    if (now !== before && now % 2 === 0) {
      sfx.blip();
    }
    d.shown = line.slice(0, now);
    if (now >= line.length) {
      d.done = true;
      d.shown = line;
    }
  }
  if (inp.use || inp.jump || inp.attack) {
    if (!d.done) {
      d.done = true;
      d.shown = line;
      d.chars = line.length;
    } else if (d.i + 1 < d.lines.length) {
      d.i += 1;
      d.chars = 0;
      d.done = false;
      d.shown = "";
      sfx.blip();
    } else {
      state.dialog = null;
    }
  }
}
