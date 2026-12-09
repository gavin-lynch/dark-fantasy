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

export const axis = (frame: IntentFrame, name: string) => frame.axes[name] ?? 0;
export const held = (frame: IntentFrame, name: string) =>
  frame.holds[name] ?? false;
export const hit = (frame: IntentFrame, name: string) =>
  frame.presses[name] ?? false;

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

function applyBind(
  frame: IntentFrame,
  bind: KeyBind,
  down: boolean,
  edge: boolean
) {
  if (!down) {
    return;
  }
  if (bind.axis) {
    frame.axes[bind.axis[0]] = (frame.axes[bind.axis[0]] ?? 0) + bind.axis[1];
  }
  if (bind.hold) {
    frame.holds[bind.hold] = true;
  }
  if (bind.press && edge) {
    frame.presses[bind.press] = true;
  }
}

function addKeys(frame: IntentFrame, map: InputMap, keys: KeyActions) {
  for (const bind of Object.values(map.keys)) {
    if (bind.axis) {
      frame.axes[bind.axis[0]] ??= keys.axis(bind.axis[0]);
    }
    if (bind.hold) {
      frame.holds[bind.hold] ||= keys.held(bind.hold);
    }
    if (bind.press) {
      frame.presses[bind.press] ||= keys.hit(bind.press);
    }
  }
}

function addPad(
  frame: IntentFrame,
  pad: PadMap,
  state: PadState,
  prev: boolean[]
) {
  const deadzoned = (v: number) => (Math.abs(v) < pad.deadzone ? 0 : v);
  for (const stick of pad.sticks) {
    frame.axes[stick.axis] =
      (frame.axes[stick.axis] ?? 0) +
      deadzoned(state.axes[stick.index] ?? 0) * stick.scale;
  }
  for (const [key, bind] of Object.entries(pad.buttons)) {
    const index = Number(key),
      down = !!state.pressed[index];
    applyBind(frame, bind, down, down && !prev[index]);
  }
  for (let i = 0; i < state.pressed.length; i += 1) {
    prev[i] = !!state.pressed[i];
  }
}

function addTouch(frame: IntentFrame, touchMap: TouchMap, read: TouchRead) {
  frame.axes[touchMap.stick[0]] = (frame.axes[touchMap.stick[0]] ?? 0) + read.x;
  frame.axes[touchMap.stick[1]] = (frame.axes[touchMap.stick[1]] ?? 0) + read.y;
  for (const [button, bind] of Object.entries(touchMap.buttons) as [
    TouchButton,
    KeyBind,
  ][]) {
    if (read.held[button]) {
      applyBind(frame, { axis: bind.axis, hold: bind.hold }, true, false);
    }
    if (bind.press && read.press[button]) {
      frame.presses[bind.press] = true;
    }
  }
}

/** Fold every device through the map into one frame of intent. Pure but for padPrev. */
export function composeIntents(map: InputMap, src: IntentSources): IntentFrame {
  const frame: IntentFrame = {
    axes: {},
    holds: {},
    presses: {},
    lookX: 0,
    lookY: 0,
  };
  addKeys(frame, map, src.keys);
  if (src.pad) {
    addPad(frame, map.pad, src.pad, src.padPrev);
  }
  let lookX = src.mouseX,
    lookY = src.mouseY;
  if (src.touch) {
    addTouch(frame, map.touch, src.touch);
    lookX += src.touch.lookDX * map.touch.lookScale;
    lookY += src.touch.lookDY * map.touch.lookScale;
  }
  if (map.wheel && src.wheel) {
    frame.axes[map.wheel] = (frame.axes[map.wheel] ?? 0) + src.wheel;
  }
  for (const [axisA, axisB] of map.unit ?? []) {
    const x = frame.axes[axisA] ?? 0,
      y = frame.axes[axisB] ?? 0,
      mag = Math.hypot(x, y);
    if (mag > 1) {
      frame.axes[axisA] = x / mag;
      frame.axes[axisB] = y / mag;
    }
  }
  for (const [axisName, [lo, hi]] of Object.entries(map.clamp ?? {})) {
    frame.axes[axisName] = Math.max(
      lo,
      Math.min(hi, frame.axes[axisName] ?? 0)
    );
  }
  frame.lookX = lookX;
  frame.lookY = lookY;
  return frame;
}
