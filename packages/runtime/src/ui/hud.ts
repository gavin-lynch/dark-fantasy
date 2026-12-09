// The 2D layer, drawn at the same 320x240 as the 3D picture so its pixels line up. Styled after the late-90s
// PlayStation RPG and action menus: framed panels with a bone-white bevelled border over a dark half-clear fill,
// tabs, glyphs, prompts, life/boss bars. Title / pause / victory / collectable chrome is host content —
// subclass Hud (see apps/dark-fantasy/src/presentation/hud-screens.ts) the same way HeroShape injects the knight.
import { texFromCanvas } from "@df/render/texture/canvas.ts";
import type { Feedback } from "../fx/feedback.ts";
import type { UiTheme } from "./theme.ts";
import { PERIOD_THEME } from "./theme.ts";

const WIDTH = 320,
  HEIGHT = 240;

export interface HudBoss {
  name: string;
  hp: number;
  max: number;
}
export interface HudDialog {
  name: string;
  shown: string;
  done: boolean;
}
export interface HudBark {
  name: string;
  text: string;
  t: number;
}
export interface HudAreaCard {
  text: string;
  t: number;
}
export interface HudPrompt {
  prompt: string;
  promptKey: string;
  touch?: unknown;
}

/** The slice of game state the HUD reads (a title's own state satisfies it). */
export interface HudState {
  mode: string;
  t: number;
  flash: number;
  allDone: number;
  hp: number | null;
  maxHp: number;
  downFade: number;
  boss: HudBoss | null;
  prompt: string | null;
  promptKey: string;
  touch?: unknown;
  dialog: HudDialog | null;
  bark?: HudBark | null;
  toast: string | null;
  toastT: number;
  area?: HudAreaCard | null;
  caption?: string | null;
}

const hasPrompt = (state: HudState): state is HudState & HudPrompt =>
  Boolean(state.prompt);

function context2d(
  canvas: HTMLCanvasElement,
  settings?: CanvasRenderingContext2DSettings
) {
  const ctx = canvas.getContext("2d", settings);
  if (!ctx) {
    throw new Error("2d context unavailable");
  }
  return ctx;
}

interface PutOpts {
  size?: number;
  color?: string;
  shadow?: string | null;
  grad?: string[] | null;
  outline?: string | null;
  center?: boolean;
  right?: boolean;
}

export class Hud {
  readonly theme: UiTheme;
  canvas: HTMLCanvasElement;
  cache: Map<string, HTMLCanvasElement>;
  ctx: CanvasRenderingContext2D;
  height: number;
  tex: ReturnType<typeof texFromCanvas>;

  constructor(theme: UiTheme = PERIOD_THEME) {
    this.theme = theme;
    this.canvas = document.createElement("canvas");
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.height = HEIGHT;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) {
      throw new Error("2d context unavailable");
    }
    this.ctx = ctx;
    this.tex = texFromCanvas(this.canvas);
    this.tex.flipY = true;
    this.cache = new Map();
  }
  clearCache() {
    this.cache.clear();
  }
  // the picture's height in HUD pixels: 240 at 4:3, taller with a phone held upright (always 320 wide). The top of
  // the HUD stays at the top, prompts and dialogue follow the bottom, the title and pause screens sit in a 4:3 band
  // across the middle
  resize(height: number) {
    if (height === this.height) {
      return;
    }
    this.height = height;
    this.canvas.height = height;
    this.tex.dispose();
    this.tex = texFromCanvas(this.canvas);
    this.tex.flipY = true;
  }

  // one line of text as a hard-edged bitmap (with a drop shadow or an outline), cached
  text(
    str: string,
    size = 8,
    color = this.theme.bone,
    shadow: string | null = this.theme.ink,
    grad: string[] | null = null,
    outline: string | null = null
  ) {
    const key = [str, size, color, shadow, grad, outline].join("|");
    let bitmap = this.cache.get(key);
    if (bitmap) {
      return bitmap;
    }
    const measure = context2d(document.createElement("canvas"));
    measure.font = `${size}px ${this.theme.font}`;
    const width = Math.ceil(measure.measureText(str).width) + 4,
      height = size + 4;
    bitmap = document.createElement("canvas");
    bitmap.width = width;
    bitmap.height = height;
    const ctx = context2d(bitmap, { willReadFrequently: true });
    ctx.font = `${size}px ${this.theme.font}`;
    ctx.textBaseline = "top";
    const fill = (
      col: string | CanvasGradient | CanvasPattern,
      x: number,
      y: number
    ) => {
      ctx.fillStyle = col;
      ctx.fillText(str, x, y);
    };
    if (outline) {
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
        [2, 2],
        [1, 2],
        [2, 1],
      ]) {
        fill(outline, 1 + dx, 1 + dy);
      }
    } else if (shadow) {
      fill(shadow, 2, 2);
    }
    if (grad) {
      const gradient = ctx.createLinearGradient(0, 1, 0, 1 + size);
      for (let i = 0; i < grad.length; i += 1) {
        gradient.addColorStop(i / (grad.length - 1), grad[i]);
      }
      fill(gradient, 1, 1);
    } else {
      fill(color, 1, 1);
    }
    const imageData = ctx.getImageData(0, 0, width, height),
      pixels = imageData.data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 110) {
        pixels[i + 3] = 0;
        continue;
      }
      pixels[i + 3] = 255;
      for (let k = 0; k < 3; k += 1) {
        pixels[i + k] = Math.min(248, Math.round(pixels[i + k] / 8) * 8); // 15-bit colours
      }
    }
    ctx.putImageData(imageData, 0, 0);
    this.cache.set(key, bitmap);
    return bitmap;
  }
  put(str: string, x: number, y: number, opts: PutOpts = {}) {
    const bitmap = this.text(
      str,
      opts.size ?? 8,
      opts.color ?? this.theme.bone,
      opts.shadow === undefined ? this.theme.ink : opts.shadow,
      opts.grad,
      opts.outline
    );
    let drawX = x;
    if (opts.center) {
      drawX = Math.round(drawX - bitmap.width / 2);
    }
    if (opts.right) {
      drawX = Math.round(drawX - bitmap.width);
    }
    this.ctx.drawImage(bitmap, Math.round(drawX), Math.round(y));
    return bitmap.width - 4;
  }
  px(
    x: number,
    y: number,
    w: number,
    h: number,
    col: string | CanvasGradient | CanvasPattern
  ) {
    this.ctx.fillStyle = col;
    this.ctx.fillRect(x, y, w, h);
  }

  // a framed panel: a dark, half-clear fill (B/2 + F/2 style), a bone-white border with a darker inner line,
  // nicked corners and a hard shadow down and to the right
  panel(
    x: number,
    y: number,
    w: number,
    h: number,
    { alpha = 0.78, fill = [22, 14, 26], accent = this.theme.boneDim } = {}
  ) {
    const { ctx } = this;
    this.px(x + 2, y + h, w, 2, "rgba(0,0,0,0.55)");
    this.px(x + w, y + 2, 2, h, "rgba(0,0,0,0.55)");
    for (let i = 0; i < h; i += 1) {
      const shade = i / h;
      ctx.fillStyle = `rgba(${Math.trunc(fill[0] + shade * 10)},${Math.trunc(fill[1] + shade * 6)},${Math.trunc(
        fill[2] + shade * 14
      )},${alpha})`;
      ctx.fillRect(x + 1, y + i, w - 2, 1);
    }
    this.px(x + 1, y, w - 2, 1, this.theme.bone);
    this.px(x + 1, y + h - 1, w - 2, 1, this.theme.bone);
    this.px(x, y + 1, 1, h - 2, this.theme.bone);
    this.px(x + w - 1, y + 1, 1, h - 2, this.theme.bone);
    this.px(x + 2, y + 2, w - 4, 1, accent);
    this.px(x + 2, y + h - 3, w - 4, 1, accent);
    this.px(x + 2, y + 2, 1, h - 4, accent);
    this.px(x + w - 3, y + 2, 1, h - 4, accent);
  }
  // a tab sitting on a panel's top edge, like the "Profile" label on the era's status screens
  tab(x: number, y: number, label: string, col = this.theme.bone) {
    const w = label.length * 8 + 12;
    this.px(x, y - 11, w, 12, "#2a1a24");
    this.px(x + 1, y - 12, w - 2, 1, this.theme.bone);
    this.px(x, y - 11, 1, 11, this.theme.bone);
    this.px(x + w - 1, y - 11, 1, 11, this.theme.bone);
    this.px(x + w, y - 10, 2, 10, "rgba(0,0,0,0.5)");
    this.put(label, x + 6, y - 10, { color: col });
    return w;
  }
  // a PlayStation face button: a dark round button with its coloured symbol
  glyph(kind: string, x: number, y: number) {
    const { ctx } = this;
    const symbolCol: Record<string, string> = {
      x: "#7ab4ff",
      o: "#ff6a6a",
      t: "#6ae09a",
      s: "#ff8ad8",
    };
    const col = symbolCol[kind];
    for (let j = -5; j <= 5; j += 1) {
      for (let i = -5; i <= 5; i += 1) {
        this.glyphDot(x, y, i, j);
      }
    }
    ctx.fillStyle = col;
    if (kind === "x") {
      for (let i = -2; i <= 2; i += 1) {
        ctx.fillRect(x + i, y + i, 1, 1);
        ctx.fillRect(x + i, y - i, 1, 1);
      }
    }
    if (kind === "o") {
      for (let a = 0; a < 16; a += 1) {
        ctx.fillRect(
          Math.round(x + Math.cos((a / 16) * 6.28) * 2.6),
          Math.round(y + Math.sin((a / 16) * 6.28) * 2.6),
          1,
          1
        );
      }
    }
    if (kind === "t") {
      for (let i = -2; i <= 2; i += 1) {
        ctx.fillRect(x + i, y + 2, 1, 1);
      }
      for (let k = 0; k < 3; k += 1) {
        ctx.fillRect(x - 2 + k, y + 2 - k * 2, 1, 2);
        ctx.fillRect(x + 2 - k, y + 2 - k * 2, 1, 2);
      }
    }
    if (kind === "s") {
      ctx.fillRect(x - 2, y - 2, 5, 1);
      ctx.fillRect(x - 2, y + 2, 5, 1);
      ctx.fillRect(x - 2, y - 2, 1, 5);
      ctx.fillRect(x + 2, y - 2, 1, 5);
    }
  }
  // one pixel of a face button's dark round body and its bevel
  glyphDot(x: number, y: number, i: number, j: number) {
    const dist = Math.hypot(i, j);
    if (dist > 5.4) {
      return;
    }
    let fillCol = "#26242e";
    if (dist > 4.4) {
      fillCol = i + j < 0 ? "#b8b8c8" : "#4a4a58";
    }
    this.ctx.fillStyle = fillCol;
    this.ctx.fillRect(x + i, y + j, 1, 1);
  }
  // a little grey key cap ("SPACE", "E")
  keycap(label: string, x: number, y: number) {
    const w = label.length * 8 + 4;
    this.px(x + 1, y + 1, w, 10, "#0c0a10");
    this.px(x, y, w, 10, "#c8c4d0");
    this.px(x, y, w, 1, "#f0eef8");
    this.px(x, y + 9, w, 1, "#7a7688");
    this.put(label, x + 1, y + 1, { color: "#241e2c", shadow: null });
    return w;
  }
  // a shoulder button tab (L1 / R1)
  shoulder(label: string, x: number, y: number) {
    this.px(x + 1, y + 1, 22, 11, "#0c0a10");
    this.px(x, y, 22, 11, "#9a98a8");
    this.px(x, y, 22, 1, "#e0dee8");
    this.px(x, y + 10, 22, 1, "#55535f");
    this.put(label, x + 3, y + 1, { color: "#1a1622", shadow: null });
  }
  // the knight's life: a red gem heart, then a row of iron-framed embers, one per point of health
  lifeBar(
    x: number,
    y: number,
    hp: number,
    max: number,
    time: number,
    hurt: number,
    heal = 0
  ) {
    this.px(x - 2, y - 2, 13 + max * 9 + 4, 14, "rgba(10,6,14,0.55)");
    this.heartIcon(x, y);
    const low = hp <= 2 && hp > 0,
      beat = low ? 0.5 + 0.5 * Math.sin(time * 9) : 0;
    for (let i = 0; i < max; i += 1) {
      this.ember(x + 11 + i * 9, y, i < hp, low, beat);
    }
    if (hurt > 0) {
      this.px(
        x + 11,
        y,
        max * 9,
        10,
        `rgba(255,255,255,${Math.min(0.7, hurt * 2)})`
      );
    }
    if (heal > 0) {
      for (let i = 0; i < hp; i += 1) {
        const emberX = x + 11 + i * 9,
          glow = Math.max(0, Math.min(1, heal * 1.6 - i * 0.08));
        if (glow > 0) {
          this.px(emberX - 1, y - 1, 10, 12, `rgba(255,220,120,${0.5 * glow})`);
          this.px(emberX + 2, y + 2, 4, 6, `rgba(255,255,230,${0.8 * glow})`);
        }
      } // a ripple of light along the embers
    }
  }
  // the red gem heart at the head of the life bar
  heartIcon(x: number, y: number) {
    const heart = [
      ".XX.XX.",
      "XXXXXXX",
      "XXXXXXX",
      ".XXXXX.",
      "..XXX..",
      "...X...",
    ];
    for (let j = 0; j < heart.length; j += 1) {
      const row = heart[j];
      for (let i = 0; i < row.length; i += 1) {
        if (row[i] !== "X") {
          continue;
        }
        let col = this.theme.blood;
        if (j < 2 && i < 3) {
          col = "#ff9aa8";
        } else if (j > 3) {
          col = "#8a1020";
        }
        this.px(x + i, y + 1 + j, 1, 1, col);
      }
    }
  }
  // one iron-framed ember of the life bar, lit or dark
  ember(left: number, y: number, lit: boolean, low: boolean, beat: number) {
    this.px(left, y, 8, 10, "#2a1e18");
    this.px(left, y, 8, 1, this.theme.gold);
    this.px(left, y + 9, 8, 1, "#8a5a20");
    this.px(left, y, 1, 10, this.theme.gold);
    this.px(left + 7, y, 1, 10, "#8a5a20");
    if (!lit) {
      this.px(left + 2, y + 2, 4, 6, "#140a0e");
      return;
    }
    this.px(
      left + 2,
      y + 2,
      4,
      6,
      low
        ? `rgb(255,${Math.trunc(60 + beat * 80)},${Math.trunc(70 + beat * 60)})`
        : "#e8303c"
    );
    this.px(left + 2, y + 2, 2, 2, "#ffb0b8");
    this.px(left + 4, y + 6, 2, 2, "#8a1020");
  }
  // a mini-boss's name and life along the bottom while you fight it
  bossBar(boss: HudBoss, _t: number) {
    const barW = 200,
      x = 160 - barW / 2,
      y = this.height - 26;
    this.panel(x - 8, y - 14, barW + 16, 30, {
      alpha: 0.8,
      fill: [36, 10, 18],
      accent: "#a83040",
    });
    this.put(boss.name, 160, y - 11, {
      center: true,
      grad: ["#ffe8b0", "#ff9a3a"],
      outline: this.theme.ink,
    });
    this.px(x, y + 2, barW, 7, "#0a0408");
    this.px(x, y + 2, Math.round((barW * boss.hp) / boss.max), 7, "#c8283a");
    this.px(x, y + 2, Math.round((barW * boss.hp) / boss.max), 2, "#ff7a80");
    for (let i = 1; i < boss.max; i += 1) {
      this.px(
        x + Math.round((barW * i) / boss.max),
        y + 2,
        1,
        7,
        "rgba(0,0,0,0.5)"
      );
    }
  }

  draw(state: HudState, feedback: Feedback) {
    const { ctx, height: hudH } = this;
    const { t: time } = state;
    const dy = hudH - 240,
      cy = Math.round(dy / 2); // dy: the bottom's offset; cy: the middle's
    ctx.clearRect(0, 0, WIDTH, hudH);
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, state.flash)})`;
      ctx.fillRect(0, 0, WIDTH, hudH);
    }
    const band = (paint: () => void) => {
      ctx.save();
      ctx.translate(0, cy);
      paint();
      ctx.restore();
    };
    if (state.mode === "title") {
      return band(() => this.title(state));
    }
    if (state.mode === "paused") {
      return band(() => this.pause(state));
    }
    if (state.mode === "finale") {
      this.drawFinale(state);
      return;
    }
    this.drawFades(state, cy, feedback);
    this.drawPlayChrome(state, feedback, time);
    if (state.hp !== null) {
      this.lifeBar(
        8,
        27,
        state.hp,
        state.maxHp,
        time,
        feedback.hurt,
        feedback.heal
      );
    }
    if (state.boss && !state.dialog) {
      this.bossBar(state.boss, time);
    }
    if (state.allDone > 0) {
      this.drawAllDone(time, cy);
    }
    if (hasPrompt(state) && !state.dialog) {
      this.drawPrompt(state);
    }
    if (state.dialog) {
      ctx.save();
      ctx.translate(0, dy);
      this.dialogBox(state.dialog, time);
      ctx.restore();
    } else if (state.bark) {
      this.drawBark(state.bark, dy);
    }
    if (state.toast && state.toastT > 0) {
      const toastImg = this.text(state.toast, 8, "#c8f0ff", this.theme.ink);
      this.panel(312 - toastImg.width - 6, 6, toastImg.width + 10, 16, {
        alpha: 0.7,
      });
      ctx.drawImage(toastImg, 312 - toastImg.width - 1, 10);
    }
    if (state.area && state.mode === "play") {
      this.drawAreaCard(state.area);
    }
  }

  // a cutscene: letterbox bars and a caption
  drawFinale(state: { caption?: string | null }) {
    const hudH = this.height;
    this.px(0, 0, WIDTH, 26, "#000000");
    this.px(0, hudH - 26, WIDTH, 26, "#000000");
    if (state.caption) {
      this.put(state.caption, 160, hudH - 19, {
        center: true,
        grad: ["#ffffff", "#ffe8a0", "#ffb050"],
        outline: this.theme.ink,
      });
    }
  }

  // the red hurt wash and the fade to black when the knight falls
  drawFades(
    state: { downFade: number },
    cy: number,
    feedback: { hurt: number }
  ) {
    const { ctx, height: hudH } = this;
    if (feedback.hurt > 0) {
      ctx.fillStyle = `rgba(200,20,40,${Math.min(0.45, feedback.hurt)})`;
      ctx.fillRect(0, 0, WIDTH, hudH);
    }
    if (state.downFade > 0) {
      ctx.fillStyle = `rgba(30,4,10,${Math.min(1, state.downFade)})`;
      ctx.fillRect(0, 0, WIDTH, hudH);
      if (state.downFade > 0.6) {
        this.drawFallen(108 + cy);
      }
    }
  }

  /** Host override: caption when the player is down. The runtime draws none. */
  drawFallen(_y: number) {
    void this;
    void _y;
  }

  /** Host override: victory banner when the finale clears. The runtime draws none. */
  drawAllDone(_t: number, _cy: number) {
    void this;
    void _t;
    void _cy;
  }

  /** Host override: title-specific play chrome (soul meter, collectable count). */
  drawPlayChrome(_s: HudState, _fb: Feedback, _t: number) {
    void this;
    void _s;
    void _fb;
    void _t;
  }

  drawPrompt(state: HudPrompt) {
    const promptGlyph: Record<string, string> = { SPACE: "x", E: "s" };
    const kind = promptGlyph[state.promptKey] || "x",
      key = state.touch ? "" : state.promptKey || "E"; // on a touch screen: just the button's glyph
    const width =
      14 + state.prompt.length * 8 + (key ? 8 + key.length * 8 + 4 : 0);
    const x = 160 - Math.round(width / 2),
      y = this.height - 32;
    this.panel(x - 6, y - 5, width + 12, 21, { alpha: 0.7 });
    this.glyph(kind, x + 5, y + 5);
    this.put(state.prompt, x + 14, y + 1, { color: this.theme.bone });
    if (key) {
      this.keycap(key, x + 14 + state.prompt.length * 8 + 6, y);
    }
  }

  // a passing remark: a smaller box that goes by itself
  drawBark(bark: HudBark, dy: number) {
    const lines = wrap(bark.text, 34).slice(0, 2),
      slide = Math.min(1, bark.t / 0.3);
    const y = 188 + dy + Math.round((1 - slide) * 40);
    this.panel(14, y, 292, 14 + lines.length * 12, { alpha: 0.78 });
    this.tab(20, y, bark.name, this.theme.gold);
    for (let i = 0; i < lines.length; i += 1) {
      this.put(lines[i], 22, y + 6 + i * 12, { color: this.theme.bone });
    }
  }

  // the place's name slides in on a banner card
  drawAreaCard(area: HudAreaCard) {
    const { ctx } = this;
    const slide = Math.min(1, (2.8 - area.t) / 0.3, area.t / 0.4),
      label = this.text(area.text, 8, "#ffe8b0", null, null, "#2a0a10");
    const width = label.width + 44,
      x = 160 - Math.round(width / 2),
      y = Math.round(34 - (1 - slide) * 46);
    this.panel(x, y, width, 22, {
      alpha: 0.86,
      fill: [40, 10, 20],
      accent: "#a83040",
    });
    for (const markX of [x + 8, x + width - 14]) {
      this.px(markX + 2, y + 7, 2, 8, this.theme.blood);
      this.px(markX, y + 9, 6, 4, this.theme.blood);
      this.px(markX + 2, y + 9, 2, 4, this.theme.gold);
    }
    ctx.drawImage(label, x + 22, y + 6);
  }

  // the dialogue box: a framed panel with the speaker's name on a tab, a blinking arrow when the line is done
  dialogBox(dialog: HudDialog, time: number) {
    const { ctx } = this;
    this.panel(10, 156, 300, 76, { alpha: 0.84 });
    this.tab(18, 156, dialog.name, this.theme.gold);
    const lines = wrap(dialog.shown, 34).slice(0, 4);
    for (let i = 0; i < lines.length; i += 1) {
      this.put(lines[i], 20, 166 + i * 14, { color: this.theme.bone });
    }
    if (dialog.done && Math.floor(time * 3) % 2 === 0) {
      ctx.fillStyle = this.theme.gold;
      for (let i = 0; i < 4; i += 1) {
        ctx.fillRect(292 + i, 218 + i, 7 - i * 2, 1);
      }
    }
    this.glyph("x", 280, 222);
  }

  /** Host override: title screen. The runtime draws none. */
  title(_s: HudState) {
    void this;
    void _s;
  }

  /** Host override: pause screens. The runtime draws none. */
  pause(_s: HudState) {
    void this;
    void _s;
  }
}

export function wrap(str: string, maxLen: number) {
  const words = str.split(" "),
    out: string[] = [];
  let line = "";
  for (const word of words) {
    if ((line + (line ? " " : "") + word).length > maxLen) {
      out.push(line);
      line = word;
    } else {
      line += (line ? " " : "") + word;
    }
  }
  if (line) {
    out.push(line);
  }
  return out;
}
