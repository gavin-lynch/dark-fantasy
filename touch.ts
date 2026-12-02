// Touch controls for phones and tablets. They switch on by themselves on a touch screen (or with ?touch in the
// address, to try them with a mouse):
//  - a stick on the left: put a thumb down anywhere on the left of the screen and the stick centres under it; push to
//    walk, further to run. If the thumb slides past the rim, the stick follows it.
//  - drag anywhere on the right to turn the camera; a quick tap there talks, or turns to the next line.
//  - four face buttons in the PlayStation diamond: ✕ jump / climb, △ sword, ○ roll (hold it in the water to dive),
//    □ talk. The button you need blinks gold (✕ for a climb or the next line, □ when someone's there to talk to).
//    The whole diamond is live: a touch between buttons goes to the nearest one, and a thumb can slide from one
//    button onto another (roll, then slide onto ✕ to jump). About 60 px across on a typical phone.
//  - START at the top right pauses and resumes; while paused, SELECT flips the pages.
// They're drawn the way the HUD is: hard-edged pixel art in its palette (bevelled grey rims, the face-button glyphs
// in their colours, grey key caps, a dithered stick well, a cream-bordered panel), drawn small and scaled up with no
// smoothing, so they sit with the 320x240 picture instead of over it. The title screen shows a small legend of what
// each button does; in play the glyphs speak for themselves (the HUD's prompts use the same ones).
// In landscape the 4:3 picture leaves bars at the sides, so the stick and the buttons mostly sit on the bars.
const BONE = "#f0e6d0",
  BONE_D = "#8a7a66",
  INK = "#120a10",
  GOLD = "#ffd070",
  FONT = '"Press Start 2P", monospace';
const COL = { x: "#7ab4ff", o: "#ff6a6a", t: "#6ae09a", s: "#ff8ad8" };
const NAME = { x: "JUMP", t: "SWORD", o: "ROLL", s: "TALK" };

// ---- pixel art: drawn at its own small resolution, shown scaled up without smoothing ----
function art(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  // px(x, y, colour[, w, h]) for single pixels, or px(x, y, w, h, colour) like the HUD's
  draw((x, y, a, b, c2) => {
    if (typeof a === "string") {
      g.fillStyle = a;
      g.fillRect(x, y, b ?? 1, c2 ?? 1);
    } else {
      g.fillStyle = c2;
      g.fillRect(x, y, a, b);
    }
  }, g);
  return c;
}
// show art in a visible canvas at `scale` CSS pixels per art pixel, crisp at the device's resolution
function show(el, a, scale) {
  const dpr = Math.min(devicePixelRatio || 1, 3),
    W = Math.max(1, Math.round(a.width * scale * dpr)),
    H = Math.max(1, Math.round(a.height * scale * dpr));
  if (el.width !== W || el.height !== H) {
    el.width = W;
    el.height = H;
  }
  el.style.width = `${a.width * scale}px`;
  el.style.height = `${a.height * scale}px`;
  const g = el.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, W, H);
  g.drawImage(a, 0, 0, W, H);
}
// a line of text as a hard-edged bitmap with the HUD's ink shadow
function textArt(str, col, shadow = INK) {
  const w = str.length * 8 + 2,
    h = 10;
  return art(w, h, (_px, g) => {
    g.font = `8px ${FONT}`;
    g.textBaseline = "top";
    if (shadow) {
      g.fillStyle = shadow;
      g.fillText(str, 1, 1);
    }
    g.fillStyle = col;
    g.fillText(str, 0, 0);
    const d = g.getImageData(0, 0, w, h);
    for (let i = 3; i < d.data.length; i += 4) {
      d.data[i] = d.data[i] > 110 ? 255 : 0;
    }
    g.putImageData(d, 0, 0);
  });
}
// the face-button glyphs, on a grid centred between pixels (u, v: offsets of a pixel's centre)
const SHAPE = {
  x: (u, v) =>
    Math.max(Math.abs(u), Math.abs(v)) <= 3.5 &&
    Math.abs(Math.abs(u) - Math.abs(v)) <= 1,
  o: (u, v) => {
    const d = Math.hypot(u, v);
    return d >= 2.3 && d <= 4.2;
  },
  t: (u, v) => {
    const hw = (v + 4.5) * 0.56;
    return (
      v >= -3.5 &&
      v <= 3.5 &&
      Math.abs(u) <= hw &&
      !(v >= -1.5 && v <= 1.5 && Math.abs(u) <= hw - 2.2)
    );
  },
  s: (u, v) =>
    Math.max(Math.abs(u), Math.abs(v)) <= 3.5 &&
    Math.max(Math.abs(u), Math.abs(v)) > 1.5,
};
// a face button: a dark convex cap in a bevelled grey rim, its glyph in colour with an ink shadow. 'down' sinks it
// (the bevel flips, the glyph drops a pixel); 'lit' is the gold blink frame for the button you need
function buttonArt(kind, state) {
  const down = state === "down",
    lit = state === "lit";
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  return art(22, 22, (px) => {
    for (let j = 0; j < 22; j += 1) {
      for (let i = 0; i < 22; i += 1) {
        const u = i + 0.5 - 11,
          v = j + 0.5 - 11,
          d = Math.hypot(u, v),
          s = u + v,
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          chk = (i + j) & 1;
        if (d > 10.4) {
          continue;
        }
        if (d > 9.4) {
          px(i, j, lit ? GOLD : "#0c0a10");
          continue;
        }
        if (d > 8.2) {
          const hiC = lit ? "#fff0b0" : "#c8c4d4",
            loC = lit ? "#b8801e" : "#4a4658",
            midC = lit ? GOLD : "#8a8698";
          const hi = down ? s > 2 : s < -2,
            lo = down ? s < -2 : s > 2;
          // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          px(i, j, hi ? hiC : lo ? loC : midC);
          continue;
        }
        let c = down ? "#1c1a24" : "#2a2733";
        if (!down && s <= -7 && chk) {
          c = "#3a3648";
        }
        if (!down && s >= 8 && chk) {
          c = "#211e2a";
        }
        px(i, j, c);
      }
    }
    const f = SHAPE[kind],
      o = down ? 1 : 0;
    if (!down) {
      for (let j = 0; j < 22; j += 1) {
        for (let i = 0; i < 22; i += 1) {
          if (f(i - 1 + 0.5 - 11, j - 1 + 0.5 - 11)) {
            px(i, j, "#0c0a10");
          }
        }
      }
    }
    for (let j = 0; j < 22; j += 1) {
      for (let i = 0; i < 22; i += 1) {
        if (f(i - o + 0.5 - 11, j - o + 0.5 - 11)) {
          px(i, j, COL[kind]);
        }
      }
    }
  });
}
// the analog stick's well: a dithered (see-through) dark disc in a grey rim, with ticks at the four points
const baseArt = () =>
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  art(42, 42, (px) => {
    for (let j = 0; j < 42; j += 1) {
      for (let i = 0; i < 42; i += 1) {
        const u = i + 0.5 - 21,
          v = j + 0.5 - 21,
          d = Math.hypot(u, v),
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          chk = (i + j) & 1;
        if (d > 20.4) {
          continue;
        }
        if (d > 19.4) {
          px(i, j, "#0c0a10");
        } else if (d > 18.2) {
          // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          px(i, j, u + v < -3 ? "#8a8698" : u + v > 3 ? "#3a3646" : "#5e5a6c");
        } else if (d > 17.2) {
          px(i, j, "#1a1622");
        } else if (chk) {
          px(i, j, "#140e1c"); // screen-door: half the pixels, half see-through
        }
      }
    }
    for (const [x, y] of [
      [20, 5],
      [20, 35],
      [5, 20],
      [35, 20],
    ]) {
      px(x, y, BONE_D, 2, 2);
    }
  });
// the thumbstick: a grey rubber top with a groove ring and a little highlight
const knobArt = () =>
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  art(20, 20, (px) => {
    for (let j = 0; j < 20; j += 1) {
      for (let i = 0; i < 20; i += 1) {
        const u = i + 0.5 - 10,
          v = j + 0.5 - 10,
          d = Math.hypot(u, v),
          s = u + v,
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          chk = (i + j) & 1;
        if (d > 9.4) {
          continue;
        }
        if (d > 8.4) {
          px(i, j, "#0c0a10");
        } else if (d > 7.0) {
          // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
          px(i, j, s < -3 ? "#6a6680" : s > 3 ? "#26232e" : "#3e3a4c");
        } else if (d > 4.4 && d <= 5.4) {
          px(i, j, "#36323f");
        } else {
          px(
            i,
            j,
            // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
            s <= -5 && chk ? "#6e6a84" : s >= 5 && chk ? "#3e3a4c" : "#4e4a5e"
          );
        }
      }
    }
  });
// a grey key cap with a label, the HUD's own (as in "SPACE", "E"), sinking a pixel when pressed
function keyArt(label, down) {
  const w = label.length * 8 + 4,
    t = textArt(label, "#241e2c", null);
  return art(w + 1, 11, (px, g) => {
    const o = down ? 1 : 0;
    if (!down) {
      px(1, 1, w, 10, "#0c0a10");
    }
    px(o, o, w, 10, down ? "#a8a4b4" : "#c8c4d0");
    px(o, o, w, 1, down ? "#c8c4d0" : "#f0eef8");
    px(o, o + 9, w, 1, "#7a7688");
    g.drawImage(t, o + 2, o + 1);
  });
}
// a HUD panel (cream border, brown inner line, dark plum fill, drop shadow) with lines of text, and glyphs if given
function panelArt(rows) {
  const tw = Math.max(...rows.map((r) => r.text.length * 8 + (r.g ? 16 : 0))),
    w = tw + 16,
    h = rows.length * 13 + 9;
  return art(w + 2, h + 2, (px, g) => {
    px(2, h, w, 2, "rgba(0,0,0,0.55)");
    px(w, 2, 2, h, "rgba(0,0,0,0.55)");
    for (let i = 0; i < h; i += 1) {
      const k = i / h;
      px(
        1,
        i,
        w - 2,
        1,
        `rgba(${
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          (22 + k * 10) | 0
        },${
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          (14 + k * 6) | 0
        },${
          // biome-ignore lint/suspicious/noBitwiseOperators: pre-existing game code; clean up incrementally
          (26 + k * 14) | 0
        },0.86)`
      );
    }
    px(1, 0, w - 2, 1, BONE);
    px(1, h - 1, w - 2, 1, BONE);
    px(0, 1, 1, h - 2, BONE);
    px(w - 1, 1, 1, h - 2, BONE);
    px(2, 2, w - 4, 1, BONE_D);
    px(2, h - 3, w - 4, 1, BONE_D);
    px(2, 2, 1, h - 4, BONE_D);
    px(w - 3, 2, 1, h - 4, BONE_D);
    rows.forEach((r, k) => {
      const y = 6 + k * 13;
      if (r.g) {
        hudGlyph(px, r.g, 13, y + 4);
      }
      g.drawImage(textArt(r.text, r.col || BONE), r.g ? 24 : 8, y);
    });
  });
}
// the HUD's little face-button glyph (11 px), as hud.js draws it
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
function hudGlyph(px, kind, x, y) {
  for (let j = -5; j <= 5; j += 1) {
    for (let i = -5; i <= 5; i += 1) {
      const d = Math.hypot(i, j);
      if (d > 5.4) {
        continue;
      }
      px(
        x + i,
        y + j,
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        d > 4.4 ? (i + j < 0 ? "#b8b8c8" : "#4a4a58") : "#26242e"
      );
    }
  }
  const c = COL[kind];
  if (kind === "x") {
    for (let i = -2; i <= 2; i += 1) {
      px(x + i, y + i, c);
      px(x + i, y - i, c);
    }
  }
  if (kind === "o") {
    for (let a = 0; a < 16; a += 1) {
      px(
        Math.round(x + Math.cos((a / 16) * 6.28) * 2.6),
        Math.round(y + Math.sin((a / 16) * 6.28) * 2.6),
        c
      );
    }
  }
  if (kind === "t") {
    for (let i = -2; i <= 2; i += 1) {
      px(x + i, y + 2, c);
    }
    for (let k = 0; k < 3; k += 1) {
      px(x - 2 + k, y + 2 - k * 2, c, 1, 2);
      px(x + 2 - k, y + 2 - k * 2, c, 1, 2);
    }
  }
  if (kind === "s") {
    px(x - 2, y - 2, c, 5, 1);
    px(x - 2, y + 2, c, 5, 1);
    px(x - 2, y - 2, c, 1, 5);
    px(x + 2, y - 2, c, 1, 5);
  }
}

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
  for (const t of ["gesturestart", "gesturechange", "gestureend"]) {
    document.addEventListener(t, (e) => e.preventDefault(), opts);
  }
  document.addEventListener("dblclick", (e) => e.preventDefault(), opts);
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  const vp: any = document.querySelector('meta[name="viewport"]'),
    vv = window.visualViewport;
  if (!(vp && vv)) {
    return;
  }
  const base = vp.content;
  vv.addEventListener("resize", () => {
    if (vv.scale <= 1.01) {
      return;
    }
    vp.content = base.replace("initial-scale=1", "initial-scale=1.0001");
    requestAnimationFrame(() => {
      vp.content = base;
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

export class Touch {
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  btns: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  dx: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  dy: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  h: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  held: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  knob: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  look: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  mode: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  on: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  pad: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  press: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  probe: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  ptr: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  root: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  stick: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  x: any;
  // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
  y: any;

  // h: what the buttons that aren't held do (start, pause, resume, page, tap)
  constructor(h) {
    this.h = h;
    this.on = false;
    this.mode = null;
    this.x = 0;
    this.y = 0;
    this.dx = 0;
    this.dy = 0;
    this.held = { x: false, o: false, t: false, s: false };
    this.press = { x: false, o: false, t: false, s: false };
    this.ptr = new Map();
    this.look = {};
    noZoom();
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    // biome-ignore lint/suspicious/noAssignInExpressions: pre-existing game code; clean up incrementally
    const root = (this.root = document.createElement("div"));
    root.id = "tc";
    const d = "var(--b) * 1.0";
    root.innerHTML = `
      <div class="stick"><canvas class="base"></canvas><div class="knob"><canvas></canvas></div></div>
      <div class="pad">
        <div class="btn" data-b="t" style="left:50%;top:calc(50% - ${d})"><canvas></canvas></div>
        <div class="btn" data-b="s" style="left:calc(50% - ${d});top:50%"><canvas></canvas></div>
        <div class="btn" data-b="o" style="left:calc(50% + ${d});top:50%"><canvas></canvas></div>
        <div class="btn" data-b="x" style="left:50%;top:calc(50% + ${d})"><canvas></canvas></div>
      </div>
      <div class="keys"><div class="key" data-b="select"><canvas></canvas></div><div class="key" data-b="start"><canvas></canvas></div></div>
      <canvas class="legend"></canvas>
      <div class="probe"></div>`;
    document.body.appendChild(root);
    this.stick = root.querySelector(".stick");
    this.knob = root.querySelector(".knob");
    this.probe = root.querySelector(".probe");
    this.pad = root.querySelector(".pad");
    this.btns = Object.fromEntries(
      // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
      [...root.querySelectorAll("[data-b]")].map((e: any) => [e.dataset.b, e])
    );
    root.addEventListener("pointerdown", (e) => this.down(e));
    root.addEventListener("pointermove", (e) => this.move(e));
    root.addEventListener("pointerup", (e) => this.up(e, false));
    root.addEventListener("pointercancel", (e) => this.up(e, true));
    root.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("resize", () => this.paint(true));
    document.fonts
      ?.load(`8px ${FONT}`)
      .then(() => this.paint(true))
      // biome-ignore lint/suspicious/noEmptyBlockStatements: pre-existing game code; clean up incrementally
      .catch(() => {});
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
    const cs = getComputedStyle(this.probe),
      sa = (k) => Number.parseFloat(cs[k]) || 0;
    return {
      top: sa("paddingTop") + 11 * this.keyPx + 34,
      bottom: sa("paddingBottom") + this.size * 3 + 16,
    };
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  get size() {
    return Math.max(52, Math.min(72, 0.14 * Math.min(innerWidth, innerHeight)));
  } // --b in the CSS
  // the HUD's own pixel size on screen (it draws at 320x240 into the largest 4:3 box that fits)
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  get hudPx() {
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
    const p = this.size / 20,
      k = this.keyPx;
    if (all) {
      this.look = {};
      show(this.root.querySelector(".base"), baseArt(), p);
      show(this.knob.firstChild, knobArt(), p);
      show(
        this.root.querySelector(".legend"),
        panelArt(["x", "t", "o", "s"].map((g) => ({ g, text: NAME[g] }))),
        this.hudPx
      );
    }
    for (const b of ["x", "o", "t", "s", "start", "select"]) {
      const el = this.btns[b],
        down = el.dataset.down === "1",
        // biome-ignore lint/style/noNestedTernary: pre-existing game code; clean up incrementally
        state = down ? "down" : el.dataset.lit === "1" ? "lit" : "up";
      if (this.look[b] === state) {
        continue;
      }
      this.look[b] = state;
      if (b.length === 1) {
        show(el.firstChild, buttonArt(b, state), p);
      } else {
        show(el.firstChild, keyArt(b.toUpperCase(), down), k);
      }
    }
  }

  down(e) {
    e.preventDefault();
    try {
      this.root.setPointerCapture(e.pointerId);
    } catch {
      /* already gone */
    }
    let b = e.target.closest?.("[data-b]")?.dataset.b;
    if (!b || b in this.held) {
      b = this.nearest(e.clientX, e.clientY) || b; // anywhere on the diamond: the nearest button
    }
    // biome-ignore lint/suspicious/noExplicitAny: pre-existing game code; clean up incrementally
    const P: any = {
      x0: e.clientX,
      y0: e.clientY,
      x: e.clientX,
      y: e.clientY,
      t0: performance.now(),
    };
    if (b) {
      P.kind = "btn";
      P.b = b;
      if (b in this.held) {
        this.hold(b, true);
      } else {
        this.btns[b].dataset.down = "1";
        this.paint();
      }
      this.tick();
    } else if (
      e.clientX < innerWidth * 0.42 &&
      this.mode === "play" &&
      ![...this.ptr.values()].some((q) => q.kind === "stick")
    ) {
      P.kind = "stick";
      this.stick.classList.add("live");
      this.place(P);
    } else {
      P.kind = "cam";
    }
    this.ptr.set(e.pointerId, P);
  }
  move(e) {
    const P = this.ptr.get(e.pointerId);
    if (!P) {
      return;
    }
    const dx = e.clientX - P.x,
      dy = e.clientY - P.y;
    P.x = e.clientX;
    P.y = e.clientY;
    if (P.kind === "stick") {
      this.place(P);
    } else if (P.kind === "cam") {
      this.dx += dx;
      this.dy += dy;
    } else if (P.kind === "btn" && P.b in this.held) {
      // slid onto another button: let go of this one, press that
      const nb = this.nearest(P.x, P.y);
      if (nb && nb !== P.b) {
        const old = P.b;
        P.b = nb;
        this.hold(old, false);
        this.hold(nb, true);
        this.tick();
      }
    }
  }
  // the face button nearest a point on the button diamond (or a little past its edge); none elsewhere
  nearest(x, y) {
    if (!this.pad.offsetParent) {
      return null; // hidden (paused, cutscene)
    }
    const r = this.pad.getBoundingClientRect(),
      m = this.size * 0.2;
    if (
      x < r.left - m ||
      x > r.right + m ||
      y < r.top - m ||
      y > r.bottom + m
    ) {
      return null;
    }
    // biome-ignore lint/suspicious/noEvolvingTypes: pre-existing game code; clean up incrementally
    let best = null,
      bd = Number.POSITIVE_INFINITY;
    for (const b of ["x", "o", "t", "s"]) {
      const q = this.btns[b].getBoundingClientRect(),
        d = Math.hypot(x - q.x - q.width / 2, y - q.y - q.height / 2);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }
  // a face button is down while any finger is on it; pressing it counts once
  hold(b, on) {
    const down =
      on || [...this.ptr.values()].some((q) => q.kind === "btn" && q.b === b);
    this.held[b] = down;
    this.btns[b].dataset.down = down ? "1" : "0";
    if (on) {
      this.press[b] = true;
    }
    this.paint();
  }
  // biome-ignore lint/style/useThisInClassMethods: pre-existing game code; clean up incrementally
  tick() {
    if (navigator.userActivation?.hasBeenActive) {
      navigator.vibrate?.(8);
    }
  } // a tick under the thumb (where phones allow it)
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing game code; clean up incrementally
  up(e, cancel) {
    const P = this.ptr.get(e.pointerId);
    if (!P) {
      return;
    }
    this.ptr.delete(e.pointerId);
    if (P.kind === "btn") {
      if (P.b in this.held) {
        this.hold(P.b, false); // (up unless another finger is still on it)
      } else {
        this.btns[P.b].dataset.down = "0";
        this.paint();
        if (!cancel && P.b === "start") {
          this.h[this.mode === "paused" ? "resume" : "pause"]?.(); // START and SELECT act on release
        }
        if (!cancel && P.b === "select") {
          this.h.page?.();
        }
      }
    }
    if (P.kind === "stick") {
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      this.x = this.y = 0;
      this.stick.classList.remove("live");
      // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
      this.stick.style.left = this.stick.style.top = "";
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
      P.kind === "cam" &&
      performance.now() - P.t0 < 260 &&
      Math.hypot(P.x - P.x0, P.y - P.y0) < 12
    ) {
      this.h.tap?.();
    }
  }
  // the stick under the thumb: the knob as far as the rim, the base dragged along past it
  place(P) {
    const R = this.size * 0.8;
    let ox = P.x - P.x0,
      oy = P.y - P.y0,
      L = Math.hypot(ox, oy);
    if (L > R) {
      P.x0 += ox * (1 - R / L);
      P.y0 += oy * (1 - R / L);
      ox = P.x - P.x0;
      oy = P.y - P.y0;
      L = R;
    }
    this.stick.style.left = `${P.x0}px`;
    this.stick.style.top = `${P.y0}px`;
    const s = this.size / 20,
      qx = Math.round(ox / s) * s,
      qy = Math.round(oy / s) * s; // the knob moves in whole art pixels
    this.knob.style.transform = `translate(calc(-50% + ${qx}px), calc(-50% + ${qy}px))`;
    const k = L / R,
      live = k < 0.14 ? 0 : (k - 0.14) / 0.86;
    this.x = L ? (ox / L) * live : 0;
    this.y = L ? (-oy / L) * live : 0;
  }
  // what the touch controls add to this step's input (the presses count once)
  read() {
    const r = {
      x: this.x,
      y: this.y,
      dx: this.dx,
      dy: this.dy,
      jump: this.press.x,
      jumpHeld: this.held.x,
      attack: this.press.t,
      dash: this.press.o,
      diveHeld: this.held.o,
      use: this.press.s,
    };
    // biome-ignore lint/style/noMultiAssign: pre-existing game code; clean up incrementally
    this.dx = this.dy = 0;
    // biome-ignore lint/suspicious/noForIn: pre-existing game code; clean up incrementally
    // biome-ignore lint/suspicious/useGuardForIn: pre-existing game code; clean up incrementally
    for (const k in this.press) {
      this.press[k] = false;
    }
    return r;
  }
  // follow the game: which controls show, and which blink
  sync(S) {
    if (!this.on) {
      return;
    }
    if (S.mode !== this.mode) {
      this.mode = S.mode;
      for (const m of ["title", "paused", "finale"]) {
        this.root.classList.toggle(m, S.mode === m);
      }
      if (S.mode !== "play") {
        for (const [id, P] of this.ptr) {
          if (P.kind === "stick") {
            this.up({ pointerId: id }, true);
          }
        }
      }
    }
    const blink = Math.floor((S.t || 0) * 3) % 2 === 0;
    const lit = {
      s: S.prompt === "TALK" && !S.dialog,
      x: S.prompt === "CLIMB" || !!S.dialog,
    };
    for (const b of ["s", "x"]) {
      this.btns[b].dataset.lit = lit[b] && blink ? "1" : "0";
    }
    this.paint();
  }
}
