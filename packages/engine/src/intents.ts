// Intents: what the player means, not which key they pressed. The engine reads
// devices — keys, a gamepad, the touch controls, the mouse — and folds them
// through the title's InputMap into one IntentFrame of NAMED axes, holds and
// presses. The engine never names a verb: "jump", "whistle", "throw" are the
// title's words, declared in its map; a squad game and a sword game share
// every device path and differ only in the table.
import type { Bindings, KeyActions, KeyBind } from "./bindings.ts";

/** One gamepad stick axis (standard mapping index) pushing a named axis. */
export interface PadStick {
  index: number;
  axis: string;
  scale: number;
}

/** The gamepad as data: sticks into axes, buttons as KeyBinds (axis/hold/press). */
export interface PadMap {
  sticks: PadStick[];
  /** standard-mapping button index -> what it does; a press fires on the down edge */
  buttons: Record<number, KeyBind>;
  deadzone: number;
}

/** The four face buttons of the touch diamond, by glyph: cross, circle, triangle, square. */
export type TouchButton = "x" | "o" | "t" | "s";

/** The touch controls as data: the stick's two axes, the face buttons, the quick-tap press. */
export interface TouchMap {
  stick: [x: string, y: string];
  buttons: Record<TouchButton, KeyBind & { label: string }>;
  /** a quick tap on the camera side fires this press (in play) */
  tap?: string;
  /** touch look drag, scaled into mouse-look units */
  lookScale: number;
  /** which face buttons blink this frame, from the title's own state */
  lit?: (state: unknown) => Partial<Record<TouchButton, boolean>>;
}

/** The title's whole input table. */
export interface InputMap {
  keys: Bindings;
  pad: PadMap;
  touch: TouchMap;
  /** a left click fires this press */
  click?: string;
  /** the mouse wheel (notches, down positive) pushes this axis */
  wheel?: string;
  /** presses a pause or resume swallows mid-frame (default: all) */
  pauseDrops?: string[];
  /** axis pairs held to unit length (a move stick plus keys never exceeds 1) */
  unit?: [string, string][];
  /** per-axis clamp after every device has added in */
  clamp?: Record<string, [number, number]>;
}

/** One frame of intent. Missing names read as 0 / false. */
export interface IntentFrame {
  axes: Record<string, number>;
  holds: Record<string, boolean>;
  presses: Record<string, boolean>;
  /** pointer-look delta this frame (mouse, or touch drag scaled to match) */
  lookX: number;
  lookY: number;
}

export const axis = (f: IntentFrame, name: string) => f.axes[name] ?? 0;
export const held = (f: IntentFrame, name: string) => f.holds[name] ?? false;
export const hit = (f: IntentFrame, name: string) => f.presses[name] ?? false;

/** A gamepad as the merge needs it: axes and which buttons are down. */
export interface PadState {
  axes: readonly number[];
  pressed: readonly boolean[];
}

/** What the touch controls report for one frame, in device terms. */
export interface TouchRead {
  x: number;
  y: number;
  lookDX: number;
  lookDY: number;
  press: Record<TouchButton, boolean>;
  held: Record<TouchButton, boolean>;
}

export interface IntentSources {
  keys: KeyActions;
  pad: PadState | null;
  /** last frame's pad buttons, for down edges; updated in place */
  padPrev: boolean[];
  touch: TouchRead | null;
  mouseX: number;
  mouseY: number;
  /** wheel notches since last frame */
  wheel?: number;
}

function applyBind(f: IntentFrame, b: KeyBind, down: boolean, edge: boolean) {
  if (!down) {
    return;
  }
  if (b.axis) {
    f.axes[b.axis[0]] = (f.axes[b.axis[0]] ?? 0) + b.axis[1];
  }
  if (b.hold) {
    f.holds[b.hold] = true;
  }
  if (b.press && edge) {
    f.presses[b.press] = true;
  }
}

function addKeys(f: IntentFrame, map: InputMap, keys: KeyActions) {
  for (const b of Object.values(map.keys)) {
    if (b.axis) {
      f.axes[b.axis[0]] ??= keys.axis(b.axis[0]);
    }
    if (b.hold) {
      f.holds[b.hold] ||= keys.held(b.hold);
    }
    if (b.press) {
      f.presses[b.press] ||= keys.hit(b.press);
    }
  }
}

function addPad(f: IntentFrame, pad: PadMap, s: PadState, prev: boolean[]) {
  const dz = (v: number) => (Math.abs(v) < pad.deadzone ? 0 : v);
  for (const st of pad.sticks) {
    f.axes[st.axis] =
      (f.axes[st.axis] ?? 0) + dz(s.axes[st.index] ?? 0) * st.scale;
  }
  for (const [i, b] of Object.entries(pad.buttons)) {
    const n = Number(i),
      down = !!s.pressed[n];
    applyBind(f, b, down, down && !prev[n]);
  }
  for (let i = 0; i < s.pressed.length; i += 1) {
    prev[i] = !!s.pressed[i];
  }
}

function addTouch(f: IntentFrame, t: TouchMap, r: TouchRead) {
  f.axes[t.stick[0]] = (f.axes[t.stick[0]] ?? 0) + r.x;
  f.axes[t.stick[1]] = (f.axes[t.stick[1]] ?? 0) + r.y;
  for (const [g, b] of Object.entries(t.buttons) as [TouchButton, KeyBind][]) {
    if (r.held[g]) {
      applyBind(f, { axis: b.axis, hold: b.hold }, true, false);
    }
    if (b.press && r.press[g]) {
      f.presses[b.press] = true;
    }
  }
}

/** Fold every device through the map into one frame of intent. Pure but for padPrev. */
export function composeIntents(map: InputMap, src: IntentSources): IntentFrame {
  const f: IntentFrame = {
    axes: {},
    holds: {},
    presses: {},
    lookX: 0,
    lookY: 0,
  };
  addKeys(f, map, src.keys);
  if (src.pad) {
    addPad(f, map.pad, src.pad, src.padPrev);
  }
  let lx = src.mouseX,
    ly = src.mouseY;
  if (src.touch) {
    addTouch(f, map.touch, src.touch);
    lx += src.touch.lookDX * map.touch.lookScale;
    ly += src.touch.lookDY * map.touch.lookScale;
  }
  if (map.wheel && src.wheel) {
    f.axes[map.wheel] = (f.axes[map.wheel] ?? 0) + src.wheel;
  }
  for (const [a, b] of map.unit ?? []) {
    const x = f.axes[a] ?? 0,
      y = f.axes[b] ?? 0,
      l = Math.hypot(x, y);
    if (l > 1) {
      f.axes[a] = x / l;
      f.axes[b] = y / l;
    }
  }
  for (const [a, [lo, hi]] of Object.entries(map.clamp ?? {})) {
    f.axes[a] = Math.max(lo, Math.min(hi, f.axes[a] ?? 0));
  }
  f.lookX = lx;
  f.lookY = ly;
  return f;
}
