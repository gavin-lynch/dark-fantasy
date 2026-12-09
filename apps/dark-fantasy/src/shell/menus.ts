// Hollowmere's shell over the runtime's input devices: the title/pause flow
// (start, pause, the pause pages), music, the settings toggles (keys 1-7),
// going full screen from a tap, waking the sound on phones, and the picture's
// layout round the touch controls.

import type { InputMap, IntentFrame } from "@df/core/input/intents.ts";
import { features, setFeature } from "@df/render/material/context.ts";
import type { Frame } from "@df/render/material/frame.ts";
import type { Audio } from "@df/runtime/audio/audio.ts";
import { InputDevices } from "@df/runtime/input/devices.ts";
import type { ModeStack } from "@df/runtime/shell/modes.ts";
import type { UiTheme } from "@df/runtime/ui/theme.ts";
import type { GameMode } from "./types.ts";
import type { PartToggle } from "../presentation/hud-screens.ts";

// what the menus need of the camera, the HUD and the player, typed structurally
export interface InputCam<P = unknown> {
  snap: (player: P) => void;
}
export interface InputHud {
  resize: (width: number) => void;
  /** the HUD's theme, which the touch controls share */
  theme: UiTheme;
  /** HUD picture height in pixels (taller on a phone held upright) */
  height: number;
}

/** The slice of game state the menus read and write. */
export interface InputGameStatus {
  mode: string;
  page: number;
  dialog: unknown;
  music: boolean;
  touch?: unknown;
}

/** Everything in main.ts the menus need, passed in explicitly. */
// one setting: its row on the System page, whether it is on, how to flip it, and its toast if not `page ON/OFF`
interface Setting {
  page: string;
  on: () => boolean;
  flip: () => void;
  toast?: (on: boolean) => string;
}

export interface InputDeps<P = unknown> {
  state: InputGameStatus;
  modes: Pick<ModeStack<GameMode>, "push" | "pop" | "reset">;
  sfx: Audio;
  cam: InputCam<P>;
  player: P;
  frame: Frame;
  hud: InputHud;
  canvas: HTMLCanvasElement;
  toast: (msg: string) => void;
  /** the 30 fps cap, owned by main (the loop and the pause page both show it) */
  fps30: {
    get: () => boolean;
    set: (v: boolean) => void;
  };
  /** the title's input table: keys, pad, touch and what they mean */
  map: InputMap;
}

export function createInput<P>(deps: InputDeps<P>) {
  const { state, modes, sfx, cam, player, frame, hud, canvas, map } = deps;

  function startGame() {
    if (state.mode !== "title") {
      return;
    }
    sfx.start();
    sfx.select();
    modes.reset("play");
    cam.snap(player);
  }

  function togglePause() {
    if (state.mode === "play") {
      modes.push("paused");
      state.page = 0;
      state.dialog = null;
      sfx.select();
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } else if (state.mode === "paused") {
      modes.pop();
      sfx.blip();
    }
    if (map.pauseDrops) {
      devices.keys.drop(map.pauseDrops);
    } else {
      devices.keys.clearHits();
    }
  }

  function flipPage() {
    state.page = 1 - state.page;
    sfx.blip();
  }

  function fullScreen() {
    const el = document.documentElement,
      phone = Math.min(screen.width, screen.height) < 600;
    if (document.fullscreenElement || !el.requestFullscreen) {
      return;
    }
    el.requestFullscreen({ navigationUI: "hide" })
      .then(() => (phone ? screen.orientation?.lock?.("landscape") : undefined))
      .catch(() => {
        /* no-op */
      });
  }

  // invert the camera's up and down (mouse, arrow keys, a pad's right stick, a
  // touch drag); kept in this browser between visits
  const pref = {
    get(key: string) {
      try {
        return localStorage.getItem(`hollowmere.${key}`);
      } catch {
        return null;
      }
    },
    set(key: string, value: string) {
      try {
        localStorage.setItem(`hollowmere.${key}`, value);
      } catch {
        /* private window: just this visit */
      }
    },
  };
  let invertY = pref.get("invertY") === "1";

  // the settings (keys 1-7, the System page's rows in this order): UI here; PS1 switches via setFeature (D6).
  // `page` is the row's name; the toast says `page ON/OFF` unless the setting words its own
  const settings: Setting[] = [
    {
      page: "VERTEX SNAP",
      on: () => features().snap,
      flip: () => setFeature("snap", !features().snap),
    },
    {
      page: "AFFINE TEXTURES",
      on: () => features().affine,
      flip: () => setFeature("affine", !features().affine),
    },
    {
      page: "15-BIT + DITHER",
      on: () => frame.features().quantize,
      flip: () => frame.setFeature("quantize", !frame.features().quantize),
      toast: (on) => `15-BIT DITHER ${on ? "ON" : "OFF"}`,
    },
    {
      page: "320 X 240",
      on: () => frame.features().lowRes,
      flip: () => frame.setFeature("lowRes", !frame.features().lowRes),
      toast: (on) => (on ? "320 X 240" : "FULL RES"),
    },
    {
      page: "30 FPS",
      on: () => deps.fps30.get(),
      flip: () => deps.fps30.set(!deps.fps30.get()),
      toast: (on) => (on ? "30 FPS" : "60 FPS"),
    },
    {
      page: "CRT",
      on: () => frame.features().crt,
      flip: () => frame.setFeature("crt", !frame.features().crt),
    },
    {
      page: "INVERT CAMERA Y",
      on: () => invertY,
      flip: () => {
        invertY = !invertY;
        pref.set("invertY", invertY ? "1" : "0");
      },
    },
  ];
  // the System page's rows: key, name, on
  const settingRows = (): PartToggle[] =>
    settings.map((setting, i) => [String(i + 1), setting.page, setting.on()]);
  function toggle(slot: number) {
    const setting = settings[slot - 1];
    if (!setting) {
      return;
    }
    setting.flip();
    const on = setting.on();
    deps.toast(
      setting.toast ? setting.toast(on) : `${setting.page} ${on ? "ON" : "OFF"}`
    );
  }

  // the System page's switches can be clicked or tapped. Which row is under a
  // point: the screen point into the HUD's 320-wide picture, then into the
  // pause page's centred 4:3 band (rows as hud-screens draws them)
  function menuRow(x: number, y: number): number {
    if (state.mode !== "paused" || state.page !== 1) {
      return 0;
    }
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    const { view } = frame;
    const hx = (((x - rect.left) * scale - view.x) / view.w) * 320;
    const hy =
      (((y - rect.top) * scale - (canvas.height - view.y - view.h)) / view.h) *
        hud.height -
      Math.round((hud.height - 240) / 2);
    if (hx < 12 || hx > 308) {
      return 0;
    }
    const i = Math.floor((hy - 138) / 10);
    return i >= 0 && i < settings.length ? i + 1 : 0;
  }
  function menuTap(x: number, y: number): number {
    const n = menuRow(x, y);
    if (n) {
      toggle(n);
      sfx.select();
    }
    return n;
  }

  // touch controls (phones and tablets). Starting from a tap also goes full screen where the browser allows it,
  // turned sideways on a phone
  const devices = new InputDevices(
    canvas,
    map,
    {
      touch: {
        start: () => {
          startGame();
          fullScreen();
        },
        pause: () => {
          if (state.mode === "play") {
            togglePause();
          }
        },
        resume: () => {
          if (state.mode === "paused") {
            togglePause();
          }
        },
        page: () => {
          if (state.mode === "paused") {
            flipPage();
          }
        },
        tap: (x, y) => {
          if (state.mode === "play" && map.touch.tap) {
            devices.keys.tap(map.touch.tap);
          } else if (x !== undefined && y !== undefined) {
            menuTap(x, y);
          }
        },
        layout: () => layout(),
      },
      // the menu keys (title start, pause, the pause pages) come off the bindings table; true when the key was for the menus
      menuKey: (e) => {
        const cmd = devices.keys.menuCmd(e.code, state.mode);
        if (cmd === "start") {
          startGame();
          return true;
        }
        if (cmd === "page") {
          flipPage();
          return true;
        }
        if (cmd === "pause") {
          togglePause();
        }
        return false;
      },
      // the keys that mean a command the instant they go down: music, the settings (a digit past the last does nothing)
      commandKey: (e) => {
        if (e.code === "KeyM") {
          state.music = sfx.toggleMusic();
          deps.toast(`MUSIC ${state.music ? "ON" : "OFF"}`);
        }
        const digit = /^Digit(?<n>[1-9])$/.exec(e.code);
        if (digit?.groups) {
          toggle(Number(digit.groups.n));
        }
      },
      pointerMenu: (e) => {
        if (state.mode === "title") {
          startGame();
          return true;
        }
        if (state.mode === "paused") {
          // a setting switch, or back to the game
          if (!menuTap(e.clientX, e.clientY)) {
            togglePause();
          }
          return true;
        }
        return false;
      },
    },
    hud.theme
  );
  const { touch } = devices;

  addEventListener("visibilitychange", () => {
    if (document.hidden && touch.on && state.mode === "play") {
      togglePause();
    }
  }); // switched away on a phone: wait paused

  // sound on phones: it may only start, or start again after the phone suspended it, inside a touch or a key press. On a
  // touch screen the very first touch on the title starts it (whichever of touchend and pointerup the browser sends first)
  for (const eventType of ["touchend", "pointerup", "keydown"]) {
    addEventListener(
      eventType,
      () => {
        if (!sfx.ctx && touch.on && state.mode === "title") {
          sfx.start();
        } else {
          sfx.wake();
        }
      },
      true
    );
  }

  // the picture's shape follows the window (and the touch controls, which a taller picture keeps clear of)
  function layout() {
    frame.resize();
    hud.resize(Math.round(320 / frame.aspect));
  }
  frame.reserve = () => touch.reserve();
  layout();
  addEventListener("resize", layout);

  function readIntents(): IntentFrame {
    const intents = devices.read();
    state.touch = touch.on;
    touch.sync(state);
    sfx.ambientGain = touch.on ? 0.45 : 1; // the sea and wind, softer on a phone's speaker
    if (invertY) {
      intents.lookY = -intents.lookY;
      if ("camY" in intents.axes) {
        intents.axes.camY = -intents.axes.camY;
      }
    }
    return intents;
  }

  return {
    readIntents,
    startGame,
    togglePause,
    flipPage,
    toggle,
    touch,
    invertY: () => invertY,
    settingRows,
  };
}
