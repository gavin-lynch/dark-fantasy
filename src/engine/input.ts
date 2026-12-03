// Input: the keyboard, the mouse (pointer lock, or drag to look round), the
// gamepad and the touch controls, all merged into one readInput() the game step
// calls each frame. Also the title/pause flow (start, pause, the pause pages)
// and the PS1 feature toggles (1-6).
import { U } from "./ps1.ts";
import type { Frame } from "./ps1.ts";
import { Touch } from "./touch.ts";
import type { Audio } from "./audio.ts";

// what input needs of the camera, the HUD and the player, typed structurally so
// the engine doesn't reach into the std tier
export interface InputCam {
  snap: (player: unknown) => void;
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

export interface RawInput {
  x: number;
  y: number;
  camX: number;
  camY: number;
  jumpHeld: boolean;
  jump: boolean;
  use: boolean;
  dash: boolean;
  attack: boolean;
  start: boolean;
  diveHeld: boolean;
  shoulder: boolean;
}

/** Everything in main.ts the input system needs, passed in explicitly. */
export interface InputDeps {
  state: InputGameStatus;
  sfx: Audio;
  cam: InputCam;
  player: unknown;
  frame: Frame;
  hud: InputHud;
  canvas: HTMLCanvasElement;
  toast: (msg: string) => void;
  /** the 30 fps cap, owned by main (the loop and the pause page both show it) */
  fps30: {
    get: () => boolean;
    set: (v: boolean) => void;
  };
}

export function createInput(deps: InputDeps) {
  const { state, sfx, cam, player, frame, hud, canvas } = deps;
  const keys = new Set();
  let jumpPress = false,
    usePress = false,
    dashPress = false,
    attackPress = false,
    mdx = 0,
    mdy = 0,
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
    jumpPress = false;
    usePress = false;
    dashPress = false;
  }

  function flipPage() {
    state.page = 1 - state.page;
    sfx.blip();
  }

  // touch controls (phones and tablets): touch.js. Starting from a tap also goes full screen where the browser allows
  // it, turned sideways on a phone
  const touch = new Touch({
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
      if (state.mode === "play") {
        usePress = true;
      }
    },
    layout: () => layout(),
  });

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
  for (const t of ["touchend", "pointerup", "keydown"]) {
    addEventListener(
      t,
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

  // the PS1 feature toggles (keys 1-6), as a table so each entry stays small
  const toggles: Record<number, { flip: () => void; label: () => string }> = {
    1: {
      flip: () => {
        U.uSnap.value = 1 - U.uSnap.value;
      },
      label: () => `VERTEX SNAP ${U.uSnap.value > 0.5 ? "ON" : "OFF"}`,
    },
    2: {
      flip: () => {
        U.uAffine.value = 1 - U.uAffine.value;
      },
      label: () => `AFFINE TEXTURES ${U.uAffine.value > 0.5 ? "ON" : "OFF"}`,
    },
    3: {
      flip: () => {
        frame.quantize = !frame.quantize;
      },
      label: () => `15-BIT DITHER ${frame.quantize ? "ON" : "OFF"}`,
    },
    4: {
      flip: () => frame.setLow(!frame.lowRes),
      label: () => (frame.lowRes ? "320 X 240" : "FULL RES"),
    },
    5: {
      flip: () => deps.fps30.set(!deps.fps30.get()),
      label: () => (deps.fps30.get() ? "30 FPS" : "60 FPS"),
    },
    6: {
      flip: () => {
        frame.crt = !frame.crt;
      },
      label: () => `CRT ${frame.crt ? "ON" : "OFF"}`,
    },
  };
  function toggle(n) {
    const t = toggles[n];
    if (!t) {
      return;
    }
    t.flip();
    deps.toast(t.label());
  }

  // the menu keys (title start, pause, the pause pages); true when the key was for the menus
  function menuKey(e) {
    if (
      state.mode === "title" &&
      (e.code === "Enter" || e.code === "Space" || e.code === "KeyE")
    ) {
      startGame();
      return true;
    }
    if (e.code === "Escape" || e.code === "KeyP") {
      togglePause();
    }
    if (
      state.mode === "paused" &&
      ["ArrowLeft", "ArrowRight", "KeyQ", "KeyE", "KeyA", "KeyD"].includes(
        e.code
      )
    ) {
      flipPage();
      return true;
    }
    return false;
  }

  // the keys that press an action: jump, use, dash, attack, music, and the toggles
  function actionKey(e) {
    if (e.code === "Space") {
      jumpPress = true;
      e.preventDefault();
    }
    if (e.code === "KeyE" || e.code === "Enter") {
      usePress = true;
    }
    if (
      e.code === "ShiftLeft" ||
      e.code === "ShiftRight" ||
      e.code === "KeyK"
    ) {
      dashPress = true;
    }
    if (e.code === "KeyF" || e.code === "KeyJ") {
      attackPress = true;
    }
    if (e.code === "KeyM") {
      state.music = sfx.toggleMusic();
      deps.toast(`MUSIC ${state.music ? "ON" : "OFF"}`);
    }
    const d = /^Digit(?<n>[1-6])$/.exec(e.code);
    if (d?.groups) {
      toggle(Number(d.groups.n));
    }
  }

  addEventListener("keydown", (e) => {
    if (e.repeat) {
      return;
    }
    keys.add(e.code);
    if (menuKey(e)) {
      return;
    }
    actionKey(e);
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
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
    if (e.button === 0) {
      attackPress = true; // left click swings the sword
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

  // the held keys on the keyboard fill the base input
  function readKeys(r: RawInput) {
    const k = (c) => keys.has(c);
    r.x = (k("KeyD") ? 1 : 0) - (k("KeyA") ? 1 : 0);
    r.y = (k("KeyW") ? 1 : 0) - (k("KeyS") ? 1 : 0);
    r.camX = (k("ArrowRight") ? 1 : 0) - (k("ArrowLeft") ? 1 : 0);
    r.camY = (k("ArrowDown") ? 1 : 0) - (k("ArrowUp") ? 1 : 0);
    r.jumpHeld = k("Space");
    r.jump = jumpPress;
    r.use = usePress;
    r.dash = dashPress;
    r.attack = attackPress;
    r.start = false;
    r.diveHeld = k("ShiftLeft") || k("ShiftRight") || k("KeyK") || k("KeyC");
    r.shoulder = false;
  }

  // clear the edge-triggered presses and fold the mouse look into one frame's worth
  function endFrame(r: RawInput) {
    jumpPress = false;
    usePress = false;
    dashPress = false;
    attackPress = false;
    const l = Math.hypot(r.x, r.y);
    if (l > 1) {
      r.x /= l;
      r.y /= l;
    }
    const mouseX = mdx,
      mouseY = mdy;
    mdx = 0;
    mdy = 0;
    return { mouseX, mouseY };
  }

  function readInput() {
    const r: RawInput = {
      x: 0,
      y: 0,
      camX: 0,
      camY: 0,
      jumpHeld: false,
      jump: false,
      use: false,
      dash: false,
      attack: false,
      start: false,
      diveHeld: false,
      shoulder: false,
    };
    readKeys(r);
    const pad = navigator.getGamepads
      ? [...navigator.getGamepads()].find((p) => p)
      : null;
    if (pad) {
      readPad(pad, r);
    }
    if (touch.on) {
      readTouch(r);
    }
    state.touch = touch.on;
    touch.sync(state);
    sfx.ambientGain = touch.on ? 0.45 : 1; // the sea and wind, softer on a phone's speaker
    const { mouseX, mouseY } = endFrame(r);
    return {
      x: r.x,
      y: r.y,
      camX: Math.max(-1, Math.min(1, r.camX)),
      camY: r.camY,
      jump: r.jump,
      jumpHeld: r.jumpHeld,
      use: r.use,
      dash: r.dash,
      diveHeld: r.diveHeld,
      start: r.start,
      mouseX,
      mouseY,
      shoulder: r.shoulder,
      attack: r.attack,
    };
  }

  // the gamepad: sticks and d-pad (movement and camera)
  function readPadSticks(pad, r: RawInput) {
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
    r.x += dz(pad.axes[0]);
    r.y -= dz(pad.axes[1]);
    r.camX += dz(pad.axes[2] ?? 0);
    r.camY += dz(pad.axes[3] ?? 0);
    const b = (i) => !!pad.buttons[i]?.pressed;
    if (b(14)) {
      r.x -= 1;
    }
    if (b(15)) {
      r.x += 1;
    }
    if (b(12)) {
      r.y += 1;
    }
    if (b(13)) {
      r.y -= 1;
    }
    if (b(4)) {
      r.camX -= 1;
    }
    if (b(5)) {
      r.camX += 1;
    }
  }

  // the gamepad: shoulders (camera), face buttons and start (edge-triggered against last frame)
  function readPadButtons(pad, r: RawInput) {
    const b = (i) => !!pad.buttons[i]?.pressed;
    if ((b(4) && !padPrev[4]) || (b(5) && !padPrev[5])) {
      r.shoulder = true;
    }
    r.jumpHeld = r.jumpHeld || b(0);
    const edge = (i) => b(i) && !padPrev[i];
    if (edge(0)) {
      r.jump = true;
    }
    if (edge(2)) {
      r.use = true;
    }
    if (edge(3)) {
      r.attack = true;
    }
    if (edge(1)) {
      r.dash = true;
    }
    r.diveHeld = r.diveHeld || b(1);
    if (edge(9)) {
      r.start = true;
    }
    for (let i = 0; i < pad.buttons.length; i += 1) {
      padPrev[i] = b(i);
    }
  }

  // the gamepad: sticks, d-pad, shoulders (camera), face buttons (edge-triggered against last frame)
  function readPad(pad, r: RawInput) {
    readPadSticks(pad, r);
    readPadButtons(pad, r);
  }

  function readTouch(r: RawInput) {
    const T = touch.read();
    r.x += T.x;
    r.y += T.y;
    mdx += T.lookDX * 1.6;
    mdy += T.lookDY * 1.6;
    r.jump ||= T.jump;
    r.jumpHeld ||= T.jumpHeld;
    r.attack ||= T.attack;
    r.dash ||= T.dash;
    r.diveHeld ||= T.diveHeld;
    r.use ||= T.use;
  }

  return { readInput, startGame, togglePause, flipPage, toggle, touch };
}
