// Input: the keyboard, the mouse (pointer lock, or drag to look round), the
// gamepad and the touch controls, folded through the title's InputMap into one
// IntentFrame the game step reads each frame (intents.ts). Also the title/pause
// flow (start, pause, the pause pages) and the PS1 feature toggles (1-6).

import type { Audio } from "../audio/audio.ts";
import { KeyActions } from "@df/core/input/bindings.ts";
import type {
  InputMap,
  IntentFrame,
  PadState,
} from "@df/core/input/intents.ts";
import { composeIntents } from "@df/core/input/intents.ts";
import type { Frame } from "@df/render/material/frame.ts";
import { features } from "@df/render/material/context.ts";
import { setFeature } from "@df/render/material/context.ts";
import { Touch } from "../ui/touch.ts";

// what input needs of the camera, the HUD and the player, typed structurally so
// the engine doesn't reach into the std tier
export interface InputCam<P = unknown> {
  snap: (player: P) => void;
}
export interface InputHud {
  resize: (width: number) => void;
}

/** The slice of game state input reads and writes. */
export interface InputGameStatus {
  mode: string;
  page: number;
  dialog: unknown;
  music: boolean;
  touch?: unknown;
}

/** Everything in main.ts the input system needs, passed in explicitly. */
export interface InputDeps<P = unknown> {
  state: InputGameStatus;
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
  const { state, sfx, cam, player, frame, hud, canvas, map } = deps;
  const keys = new KeyActions(map.keys);
  let mdx = 0,
    mdy = 0,
    wheel = 0,
    dragging = false;
  const padPrev: boolean[] = [];

  function startGame() {
    if (state.mode !== "title") {
      return;
    }
    sfx.start();
    sfx.select();
    state.mode = "play";
    cam.snap(player);
  }

  function togglePause() {
    if (state.mode === "play") {
      state.mode = "paused";
      state.page = 0;
      state.dialog = null;
      sfx.select();
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } else if (state.mode === "paused") {
      state.mode = "play";
      sfx.blip();
    }
    if (map.pauseDrops) {
      keys.drop(map.pauseDrops);
    } else {
      keys.clearHits();
    }
  }

  function flipPage() {
    state.page = 1 - state.page;
    sfx.blip();
  }

  // touch controls (phones and tablets): touch.js. Starting from a tap also goes full screen where the browser allows
  // it, turned sideways on a phone
  const touch = new Touch(
    {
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
      tap: () => {
        if (state.mode === "play" && map.touch.tap) {
          keys.tap(map.touch.tap);
        }
      },
      layout: () => layout(),
    },
    map.touch
  );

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

  // the PS1 feature toggles (keys 1-6): UI here, switches via setFeature (D6)
  const toggles: Record<number, { flip: () => void; label: () => string }> = {
    1: {
      flip: () => setFeature("snap", !features().snap),
      label: () => `VERTEX SNAP ${features().snap ? "ON" : "OFF"}`,
    },
    2: {
      flip: () => setFeature("affine", !features().affine),
      label: () => `AFFINE TEXTURES ${features().affine ? "ON" : "OFF"}`,
    },
    3: {
      flip: () => frame.setFeature("quantize", !frame.features().quantize),
      label: () => `15-BIT DITHER ${frame.features().quantize ? "ON" : "OFF"}`,
    },
    4: {
      flip: () => frame.setFeature("lowRes", !frame.features().lowRes),
      label: () => (frame.features().lowRes ? "320 X 240" : "FULL RES"),
    },
    5: {
      flip: () => deps.fps30.set(!deps.fps30.get()),
      label: () => (deps.fps30.get() ? "30 FPS" : "60 FPS"),
    },
    6: {
      flip: () => frame.setFeature("crt", !frame.features().crt),
      label: () => `CRT ${frame.features().crt ? "ON" : "OFF"}`,
    },
  };
  function toggle(slot: number) {
    const entry = toggles[slot];
    if (!entry) {
      return;
    }
    entry.flip();
    deps.toast(entry.label());
  }

  // the menu keys (title start, pause, the pause pages) come off the
  // bindings table now; true when the key was for the menus
  function menuKey(e: KeyboardEvent) {
    const cmd = keys.menuCmd(e.code, state.mode);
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
  }

  // the keys that mean a command the instant they go down: music, the toggles
  function commandKey(e: KeyboardEvent) {
    if (e.code === "KeyM") {
      state.music = sfx.toggleMusic();
      deps.toast(`MUSIC ${state.music ? "ON" : "OFF"}`);
    }
    const digit = /^Digit(?<n>[1-6])$/.exec(e.code);
    if (digit?.groups) {
      toggle(Number(digit.groups.n));
    }
  }

  addEventListener("keydown", (e) => {
    if (e.repeat) {
      return;
    }
    const binding = keys.down(e.code);
    if (menuKey(e)) {
      return;
    }
    if (binding?.press) {
      keys.tap(binding.press);
    }
    if (binding?.stop) {
      e.preventDefault();
    }
    commandKey(e);
  });
  addEventListener("keyup", (e) => keys.release(e.code));
  addEventListener("blur", () => keys.clear());
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("mousedown", (e) => {
    if (state.mode === "title") {
      startGame();
      return;
    }
    if (state.mode === "paused") {
      togglePause();
      return;
    }
    if (e.button === 0 && map.click) {
      keys.tap(map.click);
    }
    dragging = e.button !== 0 || !document.pointerLockElement;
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
        wheel += Math.sign(e.deltaY);
        e.preventDefault();
      },
      { passive: false }
    );
  }
  addEventListener("mouseup", () => {
    dragging = false;
  });
  addEventListener("mousemove", (e) => {
    if (document.pointerLockElement === canvas || dragging) {
      mdx += e.movementX;
      mdy += e.movementY;
    }
  });

  // the picture's shape follows the window (and the touch controls, which a taller picture keeps clear of)
  function layout() {
    frame.resize();
    hud.resize(Math.round(320 / frame.aspect));
  }
  frame.reserve = () => touch.reserve();
  layout();
  addEventListener("resize", layout);

  function readPadState(): PadState | null {
    const pad = navigator.getGamepads
      ? [...navigator.getGamepads()].find((p) => p)
      : null;
    return pad
      ? { axes: pad.axes, pressed: pad.buttons.map((b) => !!b?.pressed) }
      : null;
  }

  // every device through the title's map, then the edge presses and the
  // mouse look start the next frame fresh
  function readIntents(): IntentFrame {
    const intents = composeIntents(map, {
      keys,
      pad: readPadState(),
      padPrev,
      touch: touch.on ? touch.read() : null,
      mouseX: mdx,
      mouseY: mdy,
      wheel,
    });
    wheel = 0;
    state.touch = touch.on;
    touch.sync(state);
    sfx.ambientGain = touch.on ? 0.45 : 1; // the sea and wind, softer on a phone's speaker
    keys.clearHits();
    mdx = 0;
    mdy = 0;
    return intents;
  }

  return { readIntents, startGame, togglePause, flipPage, toggle, touch };
}
