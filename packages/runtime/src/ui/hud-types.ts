// What the HUD draws from: the frame's state the host hands it (life, the boss bar, the talk box, a bark, the
// area card, the prompt) as plain shapes, so a game's state can carry them without importing the painter.

export interface HudBoss {
  name: string;
  hp: number;
  max: number;
}

export interface HudDialog {
  name: string;
  shown: string;
  done: boolean;
}

export interface HudBark {
  name: string;
  text: string;
  t: number;
}

export interface HudAreaCard {
  text: string;
  t: number;
}

export interface HudPrompt {
  prompt: string;
  promptKey: string;
  touch?: unknown;
}

/** The slice of game state the HUD reads (a title's own state satisfies it). */
export interface HudState {
  mode: string;
  t: number;
  flash: number;
  allDone: number;
  hp: number | null;
  maxHp: number;
  downFade: number;
  boss: HudBoss | null;
  prompt: string | null;
  promptKey: string;
  touch?: unknown;
  dialog: HudDialog | null;
  bark?: HudBark | null;
  toast: string | null;
  toastT: number;
  area?: HudAreaCard | null;
  caption?: string | null;
}
