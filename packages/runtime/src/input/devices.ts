// Input devices: the keyboard, the mouse (pointer lock, or drag to look round),
// the wheel, the gamepad and the touch controls, folded through the title's
// InputMap into one IntentFrame each frame (core's intents). Devices only:
// what a key means to the title's menus (start, pause, its own command keys)
// comes in through the hooks, ahead of and after the bindings.

import { KeyActions } from "@df/core/input/bindings.ts";
import type {
  InputMap,
  IntentFrame,
  PadState,
} from "@df/core/input/intents.ts";
import { composeIntents } from "@df/core/input/intents.ts";
import type { TouchHandlers } from "../ui/touch.ts";
import { Touch } from "../ui/touch.ts";
import type { UiTheme } from "@df/core/ui/theme.ts";
import { PERIOD_THEME } from "@df/core/ui/theme.ts";

export interface DeviceHooks {
  /** what the touch controls' non-held buttons do (start, pause, resume, page, tap, layout) */
  touch: TouchHandlers;
  /** a key going down, before the bindings see it; true when the title took it */
  menuKey?: (e: KeyboardEvent) => boolean;
  /** a key going down, after the bindings (instant commands: music, toggles) */
  commandKey?: (e: KeyboardEvent) => void;
  /** a click on the canvas, before it taps or locks the pointer; true when the title took it */
  pointerMenu?: (e: MouseEvent) => boolean;
}

export class InputDevices {
  readonly keys: KeyActions;
  readonly touch: Touch;
  private readonly map: InputMap;
  private readonly padPrev: boolean[] = [];
  private mdx = 0;
  private mdy = 0;
  private wheel = 0;
  private dragging = false;

  constructor(
    canvas: HTMLCanvasElement,
    map: InputMap,
    hooks: DeviceHooks,
    theme: UiTheme = PERIOD_THEME
  ) {
    this.map = map;
    this.keys = new KeyActions(map.keys);
    this.touch = new Touch(hooks.touch, map.touch, theme);
    const { keys } = this;

    addEventListener("keydown", (e) => {
      if (e.repeat) {
        return;
      }
      const binding = keys.down(e.code);
      if (hooks.menuKey?.(e)) {
        return;
      }
      if (binding?.press) {
        keys.tap(binding.press);
      }
      if (binding?.stop) {
        e.preventDefault();
      }
      hooks.commandKey?.(e);
    });
    addEventListener("keyup", (e) => keys.release(e.code));
    addEventListener("blur", () => keys.clear());
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("mousedown", (e) => {
      if (hooks.pointerMenu?.(e)) {
        return;
      }
      if (e.button === 0 && map.click) {
        keys.tap(map.click);
      }
      this.dragging = e.button !== 0 || !document.pointerLockElement;
      if (!document.pointerLockElement && canvas.requestPointerLock) {
        try {
          const r = canvas.requestPointerLock();
          if (r?.catch) {
            r.catch(() => {
              /* no-op */
            });
          }
        } catch {
          /* drag instead */
        }
      }
    });
    if (map.wheel) {
      canvas.addEventListener(
        "wheel",
        (e) => {
          this.wheel += Math.sign(e.deltaY);
          e.preventDefault();
        },
        { passive: false }
      );
    }
    addEventListener("mouseup", () => {
      this.dragging = false;
    });
    addEventListener("mousemove", (e) => {
      if (document.pointerLockElement === canvas || this.dragging) {
        this.mdx += e.movementX;
        this.mdy += e.movementY;
      }
    });
  }

  private readPadState(): PadState | null {
    void this;
    const pad = navigator.getGamepads
      ? [...navigator.getGamepads()].find((p) => p)
      : null;
    return pad
      ? { axes: pad.axes, pressed: pad.buttons.map((b) => !!b?.pressed) }
      : null;
  }

  /** every device through the title's map; the edge presses and the mouse look then start the next frame fresh */
  read(): IntentFrame {
    const { touch } = this;
    const intents = composeIntents(this.map, {
      keys: this.keys,
      pad: this.readPadState(),
      padPrev: this.padPrev,
      touch: touch.on ? touch.read() : null,
      mouseX: this.mdx,
      mouseY: this.mdy,
      wheel: this.wheel,
    });
    this.wheel = 0;
    this.keys.clearHits();
    this.mdx = 0;
    this.mdy = 0;
    return intents;
  }
}
