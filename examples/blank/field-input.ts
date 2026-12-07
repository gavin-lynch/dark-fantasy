// The field camera's controls, declared the way any title declares them: Q/E,
// the shoulders or the touch circle/cross turn; Z, triangle or the touch
// triangle cycle the zoom presets; R, the right-stick click or the touch
// square recentre behind the walker; the wheel zooms. The same engine path
// that reads Hollowmere's jump and sword reads these.
import type { InputMap, IntentFrame } from "@df/engine/intents.ts";
import { axis, hit } from "@df/engine/intents.ts";
import type { FieldInput } from "./field-camera.ts";

export const FIELD_INPUT: InputMap = {
  keys: {
    KeyQ: { axis: ["rotate", -1] },
    KeyE: { axis: ["rotate", 1] },
    KeyZ: { press: "cycleZoom" },
    KeyR: { press: "recenter" },
  },
  pad: {
    deadzone: 0.18,
    sticks: [{ index: 2, axis: "dragX", scale: 6 }],
    buttons: {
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
  clamp: { rotate: [-1, 1] },
};

export function fieldInput(f: IntentFrame): FieldInput {
  return {
    rotate: Math.sign(axis(f, "rotate")) as -1 | 0 | 1,
    recenter: hit(f, "recenter"),
    cycleZoom: hit(f, "cycleZoom"),
    wheel: axis(f, "zoom"),
    dragX: axis(f, "dragX") + f.lookX,
    dragY: f.lookY,
  };
}
