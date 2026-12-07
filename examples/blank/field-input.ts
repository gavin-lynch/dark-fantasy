// The field's controls, declared the way any title declares them. WASD, the
// arrows, the left stick or the touch stick walk the captain; shift / circle
// jogs, space / cross hops, C / square picks up or puts down a load, F / R2
// acts on what is in reach. Q/E,
// the shoulders or the touch circle/cross turn; Z, triangle or the touch
// triangle cycle the zoom presets; R, the right-stick click or the touch
// square recentre behind the walker; the wheel zooms. The same engine path
// that reads Hollowmere's jump and sword reads these.
import type { InputMap, IntentFrame } from "@df/core/input/intents.ts";
import { axis, hit } from "@df/core/input/intents.ts";
import type { FieldInput } from "./field-camera.ts";

export const FIELD_INPUT: InputMap = {
  keys: {
    KeyW: { axis: ["moveY", 1] },
    KeyS: { axis: ["moveY", -1] },
    KeyA: { axis: ["moveX", -1] },
    KeyD: { axis: ["moveX", 1] },
    ArrowUp: { axis: ["moveY", 1] },
    ArrowDown: { axis: ["moveY", -1] },
    ArrowLeft: { axis: ["moveX", -1] },
    ArrowRight: { axis: ["moveX", 1] },
    ShiftLeft: { hold: "jog" },
    Space: { press: "hop", stop: true },
    KeyC: { press: "carry" },
    KeyF: { press: "use" },
    KeyQ: { axis: ["rotate", -1] },
    KeyE: { axis: ["rotate", 1] },
    KeyZ: { press: "cycleZoom" },
    KeyR: { press: "recenter" },
  },
  pad: {
    deadzone: 0.18,
    sticks: [
      { index: 0, axis: "moveX", scale: 1 },
      { index: 1, axis: "moveY", scale: -1 },
      { index: 2, axis: "dragX", scale: 6 },
    ],
    buttons: {
      0: { press: "hop" },
      1: { hold: "jog" },
      2: { press: "carry" },
      7: { press: "use" },
      3: { press: "cycleZoom" },
      4: { axis: ["rotate", -1] },
      5: { axis: ["rotate", 1] },
      11: { press: "recenter" },
    },
  },
  touch: {
    stick: ["moveX", "moveY"],
    lookScale: 1,
    buttons: {
      x: { axis: ["rotate", -1], label: "TURN L" },
      o: { axis: ["rotate", 1], label: "TURN R" },
      t: { press: "cycleZoom", label: "ZOOM" },
      s: { press: "recenter", label: "CENTRE" },
    },
  },
  wheel: "zoom",
  unit: [["moveX", "moveY"]],
  clamp: { rotate: [-1, 1] },
};

export function fieldInput(frame: IntentFrame): FieldInput {
  return {
    rotate: Math.sign(axis(frame, "rotate")) as -1 | 0 | 1,
    recenter: hit(frame, "recenter"),
    cycleZoom: hit(frame, "cycleZoom"),
    wheel: axis(frame, "zoom"),
    dragX: axis(frame, "dragX") + frame.lookX,
    dragY: frame.lookY,
  };
}
