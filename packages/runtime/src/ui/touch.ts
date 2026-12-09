// Touch controls for phones and tablets. They switch on by themselves on a touch screen (or with ?touch in the
// address, to try them with a mouse):
//  - a stick on the left: put a thumb down anywhere on the left of the screen and the stick centres under it; push to
//    walk, further to run. If the thumb slides past the rim, the stick follows it.
//  - drag anywhere on the right to turn the camera; a quick tap there fires the title's tap press.
//  - four face buttons in the PlayStation diamond, ✕ ○ △ □. What each means, its legend label and when it
//    blinks gold are the title's (TouchMap in intents.ts); this file only knows glyphs.
//    The whole diamond is live: a touch between buttons goes to the nearest one, and a thumb can slide from one
//    button onto another. About 60 px across on a typical phone.
//  - START at the top right pauses and resumes; while paused, SELECT flips the pages.
// They're drawn the way the HUD is: hard-edged pixel art in its palette (bevelled grey rims, the face-button glyphs
// in their colours, grey key caps, a dithered stick well, a cream-bordered panel), drawn small and scaled up with no
// smoothing (touch-art.ts), so they sit with the 320x240 picture instead of over it. The title screen shows a small legend of what
// each button does; in play the glyphs speak for themselves (the HUD's prompts use the same ones).
// In landscape the 4:3 picture leaves bars at the sides, so the stick and the buttons mostly sit on the bars.
import type {
  TouchButton,
  TouchMap,
  TouchRead,
} from "@df/core/input/intents.ts";
import {
  baseArt,
  buttonArt,
  keyArt,
  knobArt,
  panelArt,
  show,
} from "./touch-art.ts";
import type { UiTheme } from "@df/core/ui/theme.ts";
import { PERIOD_THEME } from "@df/core/ui/theme.ts";

// Phones zooming in. iPhone Safari ignores the page's "no zooming" (it has since iOS 10, for accessibility), so a quick
// double tap on the buttons could zoom in on them, and with every touch going to the game there was no pinch left to
// zoom back out: stuck. So the zoom gestures are stopped by hand: a second tap within 350 ms, any finger drag (there's
// nothing to scroll), and Safari's own pinch events. The game reads pointer events, which these leave alone. And if a
// zoom slips through anyway, the page's viewport is nudged and put back, which makes Safari lay it out at 1:1 again
function noZoom() {
  const opts = { passive: false };
  let lastEnd = -1e9;
  document.addEventListener(
    "touchend",
    (e) => {
      if (e.timeStamp - lastEnd < 350) {
        e.preventDefault();
      }
      lastEnd = e.timeStamp;
    },
    opts
  );
  document.addEventListener("touchmove", (e) => e.preventDefault(), opts);
  for (const gesture of ["gesturestart", "gesturechange", "gestureend"]) {
    document.addEventListener(gesture, (e) => e.preventDefault(), opts);
  }
  document.addEventListener("dblclick", (e) => e.preventDefault(), opts);
  const viewportMeta = document.querySelector(
      'meta[name="viewport"]'
    ) as HTMLMetaElement | null,
    visualVp = window.visualViewport;
  if (!(viewportMeta && visualVp)) {
    return;
  }
  const base = viewportMeta.content;
  visualVp.addEventListener("resize", () => {
    if (visualVp.scale <= 1.01) {
      return;
    }
    viewportMeta.content = base.replace(
      "initial-scale=1",
      "initial-scale=1.0001"
    );
    requestAnimationFrame(() => {
      viewportMeta.content = base;
    });
  });
}

const CSS = `
#tc { position: fixed; inset: 0; z-index: 5; display: none; touch-action: none; user-select: none; -webkit-user-select: none;
  -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; --b: clamp(52px, 14vmin, 72px); }
#tc.on { display: block; }
#tc * { touch-action: none; }                                   /* (not inherited, so on every part) */
#tc canvas { display: block; position: static; inset: auto; pointer-events: none; image-rendering: pixelated; }   /* not the page's full-screen canvas rule */
#tc .btn { position: absolute; transform: translate(-50%, -50%); }
#tc .pad { position: absolute; width: calc(var(--b) * 3); height: calc(var(--b) * 3);
  right: calc(env(safe-area-inset-right, 0px) + 10px); bottom: calc(env(safe-area-inset-bottom, 0px) + 10px); }
#tc .stick { position: absolute; transform: translate(-50%, -50%); pointer-events: none; opacity: 0.75;
  left: calc(env(safe-area-inset-left, 0px) + var(--b) * 1.1 + 12px); top: calc(100% - env(safe-area-inset-bottom, 0px) - var(--b) * 1.1 - 12px); }
#tc .stick.live { opacity: 1; }
#tc .knob { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); }
#tc .keys { position: absolute; top: calc(env(safe-area-inset-top, 0px) + 2px); right: calc(env(safe-area-inset-right, 0px) + 2px); display: flex; }
#tc .key { padding: 14px; }                                    /* the tap area well past the cap */
#tc .legend { position: absolute; right: calc(env(safe-area-inset-right, 0px) + 12px); bottom: calc(env(safe-area-inset-bottom, 0px) + var(--b) * 3 + 18px); display: none; }
#tc .probe { position: absolute; visibility: hidden; padding: env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px); }   /* reads the safe areas */
#tc .key[data-b="select"] { display: none; }
#tc.paused .key[data-b="select"] { display: block; }
#tc.title .legend { display: block; }
#tc.paused .pad, #tc.paused .stick, #tc.title .keys, #tc.finale .pad, #tc.finale .stick { display: none; }
`;

export interface TouchHandlers {
  layout?: () => void;
  start?: () => void;
  pause?: () => void;
  resume?: () => void;
  page?: () => void;
  /** a short tap on the look pad; screen coords when the pause Settings page needs them */
  tap?: (x?: number, y?: number) => void;
}

type FaceBtn = TouchButton;
type BtnId = FaceBtn | "start" | "select";

// the face buttons are the one-letter ids; START and SELECT are spelt out
const isFaceKey = (btn: BtnId): btn is FaceBtn => btn.length === 1;

// what sync() follows on the game's state
export interface TouchGameView {
  mode: string;
  t?: number;
}

interface PtrState {
  x0: number;
  y0: number;
  x: number;
  y: number;
  t0: number;
  kind?: "btn" | "stick" | "cam";
  b?: BtnId;
}

export class Touch {
  readonly theme: UiTheme;
  buttons: Record<string, HTMLElement>;
  lookDX: number;
  lookDY: number;
  h: TouchHandlers;
  readonly map: TouchMap;
  held: Record<FaceBtn, boolean>;
  knob: HTMLElement;
  look: Record<string, string>;
  mode: string | null;
  on: boolean;
  pad: HTMLElement;
  press: Record<FaceBtn, boolean>;
  probe: HTMLElement;
  ptr: Map<number, PtrState>;
  root: HTMLElement;
  stick: HTMLElement;
  x: number;
  y: number;

  // h: what the buttons that aren't held do (start, pause, resume, page, tap);
  // map: the title's face-button labels and blink rule
  constructor(
    handlers: TouchHandlers,
    map: TouchMap,
    theme: UiTheme = PERIOD_THEME
  ) {
    this.theme = theme;
    this.h = handlers;
    this.map = map;
    this.on = false;
    this.mode = null;
    this.x = 0;
    this.y = 0;
    this.lookDX = 0;
    this.lookDY = 0;
    this.held = { x: false, o: false, t: false, s: false };
    this.press = { x: false, o: false, t: false, s: false };
    this.ptr = new Map();
    this.look = {};
    noZoom();
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    const root = document.createElement("div");
    this.root = root;
    root.id = "tc";
    const spread = "var(--b) * 1.0";
    root.innerHTML = `
      <div class="stick"><canvas class="base"></canvas><div class="knob"><canvas></canvas></div></div>
      <div class="pad">
        <div class="btn" data-b="t" style="left:50%;top:calc(50% - ${spread})"><canvas></canvas></div>
        <div class="btn" data-b="s" style="left:calc(50% - ${spread});top:50%"><canvas></canvas></div>
        <div class="btn" data-b="o" style="left:calc(50% + ${spread});top:50%"><canvas></canvas></div>
        <div class="btn" data-b="x" style="left:50%;top:calc(50% + ${spread})"><canvas></canvas></div>
      </div>
      <div class="keys"><div class="key" data-b="select"><canvas></canvas></div><div class="key" data-b="start"><canvas></canvas></div></div>
      <canvas class="legend"></canvas>
      <div class="probe"></div>`;
    document.body.appendChild(root);
    const stick = root.querySelector(".stick");
    const knob = root.querySelector(".knob");
    const probe = root.querySelector(".probe");
    const pad = root.querySelector(".pad");
    if (
      !(
        stick instanceof HTMLElement &&
        knob instanceof HTMLElement &&
        probe instanceof HTMLElement &&
        pad instanceof HTMLElement
      )
    ) {
      throw new Error("touch UI missing");
    }
    this.stick = stick;
    this.knob = knob;
    this.probe = probe;
    this.pad = pad;
    this.buttons = Object.fromEntries(
      [...root.querySelectorAll("[data-b]")].flatMap((node) => {
        const el = node as HTMLElement;
        const id = el.dataset.b;
        return id ? [[id, el]] : [];
      })
    );
    root.addEventListener("pointerdown", (e) => this.down(e));
    root.addEventListener("pointermove", (e) => this.move(e));
    root.addEventListener("pointerup", (e) => this.up(e, false));
    root.addEventListener("pointercancel", (e) => this.up(e, true));
    root.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("resize", () => this.paint(true));
    document.fonts
      ?.load(`8px ${this.theme.font}`)
      .then(() => this.paint(true))
      .catch(() => {
        /* no-op */
      });
    // on straight away on a device without a mouse; otherwise at the first touch (which then counts as a touch here)
    if (
      new URLSearchParams(location.search).has("touch") ||
      matchMedia("(hover: none) and (pointer: coarse)").matches
    ) {
      this.enable();
    }
    addEventListener(
      "pointerdown",
      (e) => {
        if (this.on || e.pointerType !== "touch") {
          return;
        }
        this.enable();
        e.preventDefault();
        e.stopPropagation();
        this.down(e);
      },
      true
    );
  }
  enable() {
    this.on = true;
    this.root.classList.add("on");
    this.paint(true);
    this.h.layout?.();
  }
  // what a taller picture (held upright) keeps clear of, in CSS px: the START key above, the stick and buttons below
  reserve() {
    if (!this.on) {
      return { top: 0, bottom: 0 };
    }
    const probeStyle = getComputedStyle(this.probe),
      safeArea = (prop: "paddingTop" | "paddingBottom") =>
        Number.parseFloat(probeStyle[prop]) || 0;
    return {
      top: safeArea("paddingTop") + 11 * this.keyPx + 34,
      bottom: safeArea("paddingBottom") + this.size * 3 + 16,
    };
  }
  get size() {
    void this;
    return Math.max(52, Math.min(72, 0.14 * Math.min(innerWidth, innerHeight)));
  } // --b in the CSS
  // the HUD's own pixel size on screen (it draws at 320x240 into the largest 4:3 box that fits)
  get hudPx() {
    void this;
    return Math.max(1, Math.min(innerHeight, innerWidth * 0.75) / 240);
  }
  get keyPx() {
    return Math.max(1.8, this.hudPx);
  } // START / SELECT's pixel size

  // draw every control at the current size; each button only when its look changes
  paint(all = false) {
    if (!this.on) {
      return;
    }
    const artScale = this.size / 20,
      keyScale = this.keyPx;
    if (all) {
      this.look = {};
      show(this.root.querySelector(".base"), baseArt(this.theme), artScale);
      show(this.knob.firstChild, knobArt(), artScale);
      show(
        this.root.querySelector(".legend"),
        panelArt(
          this.theme,
          (["x", "t", "o", "s"] as const).map((g) => ({
            g,
            text: this.map.buttons[g].label,
          }))
        ),
        this.hudPx
      );
    }
    const ids: BtnId[] = ["x", "o", "t", "s", "start", "select"];
    for (const btn of ids) {
      const el = this.buttons[btn],
        down = el.dataset.down === "1";
      let state = "up";
      if (down) {
        state = "down";
      } else if (el.dataset.lit === "1") {
        state = "lit";
      }
      if (this.look[btn] === state) {
        continue;
      }
      this.look[btn] = state;
      if (isFaceKey(btn)) {
        show(el.firstChild, buttonArt(this.theme, btn, state), artScale);
      } else {
        show(
          el.firstChild,
          keyArt(this.theme, btn.toUpperCase(), down),
          keyScale
        );
      }
    }
  }

  down(e: PointerEvent) {
    e.preventDefault();
    try {
      this.root.setPointerCapture(e.pointerId);
    } catch {
      /* already gone */
    }
    const target = e.target as HTMLElement;
    let btn = target.closest?.<HTMLElement>("[data-b]")?.dataset.b as
      | BtnId
      | undefined;
    if (!btn || this.isFace(btn)) {
      btn = this.nearest(e.clientX, e.clientY) || btn; // anywhere on the diamond: the nearest button
    }
    const pointer: PtrState = {
      x0: e.clientX,
      y0: e.clientY,
      x: e.clientX,
      y: e.clientY,
      t0: performance.now(),
    };
    if (btn) {
      pointer.kind = "btn";
      pointer.b = btn;
      if (this.isFace(btn)) {
        this.hold(btn, true);
      } else {
        this.buttons[btn].dataset.down = "1";
        this.paint();
      }
      this.tick();
    } else if (
      e.clientX < innerWidth * 0.42 &&
      this.mode === "play" &&
      ![...this.ptr.values()].some((q) => q.kind === "stick")
    ) {
      pointer.kind = "stick";
      this.stick.classList.add("live");
      this.place(pointer);
    } else {
      pointer.kind = "cam";
    }
    this.ptr.set(e.pointerId, pointer);
  }
  move(e: PointerEvent) {
    const pointer = this.ptr.get(e.pointerId);
    if (!pointer) {
      return;
    }
    const dx = e.clientX - pointer.x,
      dy = e.clientY - pointer.y;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (pointer.kind === "stick") {
      this.place(pointer);
    } else if (pointer.kind === "cam") {
      this.lookDX += dx;
      this.lookDY += dy;
    } else if (pointer.kind === "btn" && this.isFace(pointer.b)) {
      // slid onto another button: let go of this one, press that
      const next = this.nearest(pointer.x, pointer.y);
      if (next && next !== pointer.b) {
        const old = pointer.b;
        pointer.b = next;
        this.hold(old, false);
        this.hold(next, true);
        this.tick();
      }
    }
  }
  // the face button nearest a point on the button diamond (or a little past its edge); none elsewhere
  nearest(x: number, y: number) {
    if (!this.pad.offsetParent) {
      return null; // hidden (paused, cutscene)
    }
    const rect = this.pad.getBoundingClientRect(),
      margin = this.size * 0.2;
    if (
      x < rect.left - margin ||
      x > rect.right + margin ||
      y < rect.top - margin ||
      y > rect.bottom + margin
    ) {
      return null;
    }
    let best: FaceBtn | null = null,
      bestDist = Number.POSITIVE_INFINITY;
    const faces: FaceBtn[] = ["x", "o", "t", "s"];
    for (const b of faces) {
      const box = this.buttons[b].getBoundingClientRect(),
        dist = Math.hypot(
          x - box.x - box.width / 2,
          y - box.y - box.height / 2
        );
      if (dist < bestDist) {
        bestDist = dist;
        best = b;
      }
    }
    return best;
  }
  isFace(btn: BtnId | undefined): btn is FaceBtn {
    return btn !== undefined && btn in this.held;
  }
  // a face button is down while any finger is on it; pressing it counts once
  hold(btn: FaceBtn, pressing: boolean) {
    const down =
      pressing ||
      [...this.ptr.values()].some((q) => q.kind === "btn" && q.b === btn);
    this.held[btn] = down;
    this.buttons[btn].dataset.down = down ? "1" : "0";
    if (pressing) {
      this.press[btn] = true;
    }
    this.paint();
  }
  tick() {
    void this;
    if (navigator.userActivation?.hasBeenActive) {
      navigator.vibrate?.(8);
    }
  } // a tick under the thumb (where phones allow it)
  up(e: Pick<PointerEvent, "pointerId">, cancel: boolean) {
    const pointer = this.ptr.get(e.pointerId);
    if (!pointer) {
      return;
    }
    this.ptr.delete(e.pointerId);
    if (pointer.kind === "btn") {
      this.upButton(pointer, cancel);
    }
    if (pointer.kind === "stick") {
      this.x = 0;
      this.y = 0;
      this.stick.classList.remove("live");
      this.stick.style.left = "";
      this.stick.style.top = "";
      this.knob.style.transform = "";
    }
    if (cancel) {
      return;
    }
    // the title starts on a release (a release counts as a gesture for sound on phones; a press doesn't)
    if (this.mode === "title") {
      this.h.start?.();
      return;
    }
    if (
      pointer.kind === "cam" &&
      performance.now() - pointer.t0 < 260 &&
      Math.hypot(pointer.x - pointer.x0, pointer.y - pointer.y0) < 12
    ) {
      this.h.tap?.(pointer.x, pointer.y);
    }
  }
  // a finger lifted off a button
  upButton(pointer: PtrState, cancel: boolean) {
    const btn = pointer.b;
    if (btn === undefined) {
      throw new Error("touch: button pointer without a button");
    }
    if (this.isFace(btn)) {
      this.hold(btn, false); // (up unless another finger is still on it)
      return;
    }
    this.buttons[btn].dataset.down = "0";
    this.paint();
    if (!cancel && btn === "start") {
      this.h[this.mode === "paused" ? "resume" : "pause"]?.(); // START and SELECT act on release
    }
    if (!cancel && btn === "select") {
      this.h.page?.();
    }
  }
  // the stick under the thumb: the knob as far as the rim, the base dragged along past it
  place(pointer: PtrState) {
    const radius = this.size * 0.8;
    let ox = pointer.x - pointer.x0,
      oy = pointer.y - pointer.y0,
      len = Math.hypot(ox, oy);
    if (len > radius) {
      pointer.x0 += ox * (1 - radius / len);
      pointer.y0 += oy * (1 - radius / len);
      ox = pointer.x - pointer.x0;
      oy = pointer.y - pointer.y0;
      len = radius;
    }
    this.stick.style.left = `${pointer.x0}px`;
    this.stick.style.top = `${pointer.y0}px`;
    const pixel = this.size / 20,
      qx = Math.round(ox / pixel) * pixel,
      qy = Math.round(oy / pixel) * pixel; // the knob moves in whole art pixels
    this.knob.style.transform = `translate(calc(-50% + ${qx}px), calc(-50% + ${qy}px))`;
    const reach = len / radius,
      live = reach < 0.14 ? 0 : (reach - 0.14) / 0.86;
    this.x = len ? (ox / len) * live : 0;
    this.y = len ? (-oy / len) * live : 0;
  }
  // what the touch controls add to this step's input (the presses count once)
  read(): TouchRead {
    const out: TouchRead = {
      x: this.x,
      y: this.y,
      lookDX: this.lookDX,
      lookDY: this.lookDY,
      press: { ...this.press },
      held: { ...this.held },
    };
    this.lookDX = 0;
    this.lookDY = 0;
    for (const k of Object.keys(this.press) as FaceBtn[]) {
      this.press[k] = false;
    }
    return out;
  }
  // follow the game: which controls show, and which blink
  sync(game: TouchGameView) {
    if (!this.on) {
      return;
    }
    if (game.mode !== this.mode) {
      this.mode = game.mode;
      for (const cls of ["title", "paused", "finale"]) {
        this.root.classList.toggle(cls, game.mode === cls);
      }
      if (game.mode !== "play") {
        for (const [id, pointer] of this.ptr) {
          if (pointer.kind === "stick") {
            this.up({ pointerId: id }, true);
          }
        }
      }
    }
    const blink = Math.floor((game.t || 0) * 3) % 2 === 0;
    const lit = this.map.lit?.(game) ?? {};
    for (const b of ["x", "o", "t", "s"] as const) {
      this.buttons[b].dataset.lit = lit[b] && blink ? "1" : "0";
    }
    this.paint();
  }
}
