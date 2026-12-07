// Hollowmere's controls: what every key, pad button and touch glyph means to the
// knight. WASD / left stick walk, the arrows / right stick / shoulders turn the
// camera, space / cross jumps (held, it climbs higher), E / Enter / square talk,
// shift / circle rolls (held in the water, dives), F / J / triangle / a left
// click swing the sword; the menus take start on the title, pause anywhere and
// flip pages while paused. The engine only sees the names.
import type { InputMap, IntentFrame } from "@df/core/input/intents.ts";
import { axis, held, hit } from "@df/core/input/intents.ts";

export const HOLLOWMERE_INPUT: InputMap = {
  keys: {
    KeyW: { axis: ["y", 1] },
    KeyS: { axis: ["y", -1] },
    KeyD: { axis: ["x", 1], menu: { paused: "page" } },
    KeyA: { axis: ["x", -1], menu: { paused: "page" } },
    ArrowUp: { axis: ["camY", -1] },
    ArrowDown: { axis: ["camY", 1] },
    ArrowLeft: { axis: ["camX", -1], menu: { paused: "page" } },
    ArrowRight: { axis: ["camX", 1], menu: { paused: "page" } },
    Space: {
      press: "jump",
      hold: "jump",
      stop: true,
      menu: { title: "start" },
    },
    KeyE: { press: "use", menu: { title: "start", paused: "page" } },
    Enter: { press: "use", menu: { title: "start" } },
    ShiftLeft: { press: "dash", hold: "dive" },
    ShiftRight: { press: "dash", hold: "dive" },
    KeyK: { press: "dash", hold: "dive" },
    KeyC: { hold: "dive" },
    KeyF: { press: "attack" },
    KeyJ: { press: "attack" },
    KeyQ: { menu: { paused: "page" } },
    Escape: { menu: { "*": "pause" } },
    KeyP: { menu: { "*": "pause" } },
  },
  pad: {
    deadzone: 0.18,
    sticks: [
      { index: 0, axis: "x", scale: 1 },
      { index: 1, axis: "y", scale: -1 },
      { index: 2, axis: "camX", scale: 1 },
      { index: 3, axis: "camY", scale: 1 },
    ],
    buttons: {
      0: { press: "jump", hold: "jump" },
      1: { press: "dash", hold: "dive" },
      2: { press: "use" },
      3: { press: "attack" },
      4: { axis: ["camX", -1], press: "shoulder" },
      5: { axis: ["camX", 1], press: "shoulder" },
      9: { press: "start" },
      12: { axis: ["y", 1] },
      13: { axis: ["y", -1] },
      14: { axis: ["x", -1] },
      15: { axis: ["x", 1] },
    },
  },
  touch: {
    stick: ["x", "y"],
    lookScale: 1.6,
    tap: "use",
    buttons: {
      x: { press: "jump", hold: "jump", label: "JUMP" },
      t: { press: "attack", label: "SWORD" },
      o: { press: "dash", hold: "dive", label: "ROLL" },
      s: { press: "use", label: "TALK" },
    },
    // the button you need blinks: square when someone's there to talk to,
    // cross for a climb or the next line
    lit: (state) => {
      const gameState = state as { prompt?: string | null; dialog?: unknown };
      return {
        s: gameState.prompt === "TALK" && !gameState.dialog,
        x: gameState.prompt === "CLIMB" || !!gameState.dialog,
      };
    },
  },
  click: "attack",
  pauseDrops: ["jump", "use", "dash"],
  unit: [["x", "y"]],
  clamp: { camX: [-1, 1] },
};

/** One frame of the knight's controls, as the game step reads them. */
export interface KnightInput {
  x: number;
  y: number;
  camX: number;
  camY: number;
  mouseX: number;
  mouseY: number;
  jump: boolean;
  jumpHeld: boolean;
  use: boolean;
  dash: boolean;
  diveHeld: boolean;
  attack: boolean;
  start: boolean;
  shoulder: boolean;
}

export function knightInput(frame: IntentFrame): KnightInput {
  return {
    x: axis(frame, "x"),
    y: axis(frame, "y"),
    camX: axis(frame, "camX"),
    camY: axis(frame, "camY"),
    mouseX: frame.lookX,
    mouseY: frame.lookY,
    jump: hit(frame, "jump"),
    jumpHeld: held(frame, "jump"),
    use: hit(frame, "use"),
    dash: hit(frame, "dash"),
    diveHeld: held(frame, "dive"),
    attack: hit(frame, "attack"),
    start: hit(frame, "start"),
    shoulder: hit(frame, "shoulder"),
  };
}
