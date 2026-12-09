// The talk box's runtime: long lines paged to fit the box, typed out a few
// characters at a time with a blip, and advanced or hurried by a press. Who
// says what, and when a talk opens, is the title's.
import type { HudDialog } from "./hud-types.ts";
import { wrap } from "./hud.ts";

/** characters typed per second */
export const DIALOG_CPS = 42;

export interface Dialog<N = unknown> extends HudDialog {
  npc: N;
  lines: string[];
  i: number;
  chars: number;
}

export interface DialogPress {
  use?: boolean;
  jump?: boolean;
  attack?: boolean;
}

/** Split long lines into HUD pages (four rows of 34). */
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

/** a talk with `npc`, its lines paged, nothing typed yet */
export function openDialog<N>(npc: N, name: string, lines: string[]) {
  return {
    npc,
    name,
    lines: pages(lines),
    i: 0,
    chars: 0,
    done: false,
    shown: "",
  } satisfies Dialog<N>;
}

/** type the open line on; a press finishes it, then turns the page, then closes */
export function advanceDialog(
  dt: number,
  inp: DialogPress,
  holder: { dialog: Dialog | null },
  blip: () => void
): void {
  const { dialog } = holder;
  if (!dialog) {
    return;
  }
  const line = dialog.lines[dialog.i];
  if (!dialog.done) {
    const before = Math.floor(dialog.chars);
    dialog.chars += dt * DIALOG_CPS;
    const now = Math.floor(dialog.chars);
    if (now !== before && now % 2 === 0) {
      blip();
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
      blip();
    } else {
      holder.dialog = null;
    }
  }
}
