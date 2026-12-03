// The 2D layer, drawn at the same 320x240 as the 3D picture so its pixels line up. Styled after the late-90s
// PlayStation RPG and action menus: framed panels with a bone-white bevelled border over a dark half-clear fill,
// tabs that sit on top of a panel ("Profile"), PlayStation button glyphs in the prompts, and a MediEvil-like
// soul meter (a skull, an ornate bar that fills with cold light, the count). The pause screen is a "Knight's
// Condition" page with the knight himself turning slowly on the right (main.js renders him on a backdrop) and a
// second page for controls and the PS1 switches, flipped with L1 / R1.
import { texFromCanvas } from "../engine/ps1.ts";

const W = 320,
  H = 240;
const FONT = '"Press Start 2P", monospace';
const BONE = "#f0e6d0",
  BONE_D = "#8a7a66",
  INK = "#120a10",
  GOLD = "#ffd070",
  BLOOD = "#d8303c",
  SOUL = "#7ae0ff";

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
  canvas: HTMLCanvasElement;
  cache: Map<string, HTMLCanvasElement>;
  ctx: CanvasRenderingContext2D;
  height: number;
  tex: ReturnType<typeof texFromCanvas>;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = W;
    this.canvas.height = H;
    this.height = H;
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
  resize(h) {
    if (h === this.height) {
      return;
    }
    this.height = h;
    this.canvas.height = h;
    this.tex.dispose();
    this.tex = texFromCanvas(this.canvas);
    this.tex.flipY = true;
  }

  // one line of text as a hard-edged bitmap (with a drop shadow or an outline), cached
  text(str, size = 8, color = BONE, shadow = INK, grad = null, outline = null) {
    const key = [str, size, color, shadow, grad, outline].join("|");
    let c = this.cache.get(key);
    if (c) {
      return c;
    }
    const m = document.createElement("canvas").getContext("2d");
    m.font = `${size}px ${FONT}`;
    const w = Math.ceil(m.measureText(str).width) + 4,
      h = size + 4;
    c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.font = `${size}px ${FONT}`;
    g.textBaseline = "top";
    const fill = (col, x, y) => {
      g.fillStyle = col;
      g.fillText(str, x, y);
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
      const gr = g.createLinearGradient(0, 1, 0, 1 + size);
      for (let i = 0; i < grad.length; i += 1) {
        gr.addColorStop(i / (grad.length - 1), grad[i]);
      }
      fill(gr, 1, 1);
    } else {
      fill(color, 1, 1);
    }
    const id = g.getImageData(0, 0, w, h),
      d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 110) {
        d[i + 3] = 0;
        continue;
      }
      d[i + 3] = 255;
      for (let k = 0; k < 3; k += 1) {
        d[i + k] = Math.min(248, Math.round(d[i + k] / 8) * 8); // 15-bit colours
      }
    }
    g.putImageData(id, 0, 0);
    this.cache.set(key, c);
    return c;
  }
  put(str, x, y, o: PutOpts = {}) {
    const c = this.text(
      str,
      o.size ?? 8,
      o.color ?? BONE,
      o.shadow === undefined ? INK : o.shadow,
      o.grad,
      o.outline
    );
    let px = x;
    if (o.center) {
      px = Math.round(px - c.width / 2);
    }
    if (o.right) {
      px = Math.round(px - c.width);
    }
    this.ctx.drawImage(c, Math.round(px), Math.round(y));
    return c.width - 4;
  }
  px(x, y, w, h, col) {
    this.ctx.fillStyle = col;
    this.ctx.fillRect(x, y, w, h);
  }

  // a framed panel: a dark, half-clear fill (B/2 + F/2 style), a bone-white border with a darker inner line,
  // nicked corners and a hard shadow down and to the right
  panel(
    x,
    y,
    w,
    h,
    { alpha = 0.78, fill = [22, 14, 26], accent = BONE_D } = {}
  ) {
    const { ctx: g } = this;
    this.px(x + 2, y + h, w, 2, "rgba(0,0,0,0.55)");
    this.px(x + w, y + 2, 2, h, "rgba(0,0,0,0.55)");
    for (let i = 0; i < h; i += 1) {
      const k = i / h;
      g.fillStyle = `rgba(${Math.trunc(fill[0] + k * 10)},${Math.trunc(fill[1] + k * 6)},${Math.trunc(
        fill[2] + k * 14
      )},${alpha})`;
      g.fillRect(x + 1, y + i, w - 2, 1);
    }
    this.px(x + 1, y, w - 2, 1, BONE);
    this.px(x + 1, y + h - 1, w - 2, 1, BONE);
    this.px(x, y + 1, 1, h - 2, BONE);
    this.px(x + w - 1, y + 1, 1, h - 2, BONE);
    this.px(x + 2, y + 2, w - 4, 1, accent);
    this.px(x + 2, y + h - 3, w - 4, 1, accent);
    this.px(x + 2, y + 2, 1, h - 4, accent);
    this.px(x + w - 3, y + 2, 1, h - 4, accent);
  }
  // a tab sitting on a panel's top edge, like the "Profile" label on the era's status screens
  tab(x, y, label, col = BONE) {
    const w = label.length * 8 + 12;
    this.px(x, y - 11, w, 12, "#2a1a24");
    this.px(x + 1, y - 12, w - 2, 1, BONE);
    this.px(x, y - 11, 1, 11, BONE);
    this.px(x + w - 1, y - 11, 1, 11, BONE);
    this.px(x + w, y - 10, 2, 10, "rgba(0,0,0,0.5)");
    this.put(label, x + 6, y - 10, { color: col });
    return w;
  }
  // a PlayStation face button: a dark round button with its coloured symbol
  glyph(kind, x, y) {
    const { ctx: g } = this;
    const col = { x: "#7ab4ff", o: "#ff6a6a", t: "#6ae09a", s: "#ff8ad8" }[
      kind
    ];
    for (let j = -5; j <= 5; j += 1) {
      for (let i = -5; i <= 5; i += 1) {
        this.glyphDot(x, y, i, j);
      }
    }
    g.fillStyle = col;
    if (kind === "x") {
      for (let i = -2; i <= 2; i += 1) {
        g.fillRect(x + i, y + i, 1, 1);
        g.fillRect(x + i, y - i, 1, 1);
      }
    }
    if (kind === "o") {
      for (let a = 0; a < 16; a += 1) {
        g.fillRect(
          Math.round(x + Math.cos((a / 16) * 6.28) * 2.6),
          Math.round(y + Math.sin((a / 16) * 6.28) * 2.6),
          1,
          1
        );
      }
    }
    if (kind === "t") {
      for (let i = -2; i <= 2; i += 1) {
        g.fillRect(x + i, y + 2, 1, 1);
      }
      for (let k = 0; k < 3; k += 1) {
        g.fillRect(x - 2 + k, y + 2 - k * 2, 1, 2);
        g.fillRect(x + 2 - k, y + 2 - k * 2, 1, 2);
      }
    }
    if (kind === "s") {
      g.fillRect(x - 2, y - 2, 5, 1);
      g.fillRect(x - 2, y + 2, 5, 1);
      g.fillRect(x - 2, y - 2, 1, 5);
      g.fillRect(x + 2, y - 2, 1, 5);
    }
  }
  // one pixel of a face button's dark round body and its bevel
  glyphDot(x, y, i, j) {
    const d = Math.hypot(i, j);
    if (d > 5.4) {
      return;
    }
    let fillCol = "#26242e";
    if (d > 4.4) {
      fillCol = i + j < 0 ? "#b8b8c8" : "#4a4a58";
    }
    this.ctx.fillStyle = fillCol;
    this.ctx.fillRect(x + i, y + j, 1, 1);
  }
  // a little grey key cap ("SPACE", "E")
  keycap(label, x, y) {
    const w = label.length * 8 + 4;
    this.px(x + 1, y + 1, w, 10, "#0c0a10");
    this.px(x, y, w, 10, "#c8c4d0");
    this.px(x, y, w, 1, "#f0eef8");
    this.px(x, y + 9, w, 1, "#7a7688");
    this.put(label, x + 1, y + 1, { color: "#241e2c", shadow: null });
    return w;
  }
  // a shoulder button tab (L1 / R1)
  shoulder(label, x, y) {
    this.px(x + 1, y + 1, 22, 11, "#0c0a10");
    this.px(x, y, 22, 11, "#9a98a8");
    this.px(x, y, 22, 1, "#e0dee8");
    this.px(x, y + 10, 22, 1, "#55535f");
    this.put(label, x + 3, y + 1, { color: "#1a1622", shadow: null });
  }
  // the bone skull at the head of the soul meter
  skull(x, y) {
    const rows = [
      "..XXXXXX..",
      ".XXXXXXXX.",
      "XXXXXXXXXX",
      "XX..XX..XX",
      "XX..XX..XX",
      "XXXXXXXXXX",
      ".XXX..XXX.",
      "..XXXXXX..",
      "..X.XX.X..",
      "..XXXXXX..",
    ];
    for (let j = 0; j < rows.length; j += 1) {
      const row = rows[j];
      for (let i = 0; i < row.length; i += 1) {
        if (row[i] !== "X") {
          continue;
        }
        let col = BONE;
        if (i < 3 && j < 4) {
          col = "#ffffff";
        } else if (j > 6) {
          col = "#b8ac90";
        }
        this.px(x + i, y + j, 1, 1, col);
      }
    }
    for (const [i, j] of [
      [3, 3],
      [3, 4],
      [6, 3],
      [6, 4],
    ]) {
      this.px(x + i, y + j, 2, 1, "#2a0c12");
    }
    this.px(x + 3, y + 4, 1, 1, BLOOD);
    this.px(x + 7, y + 4, 1, 1, BLOOD);
  }
  // a spinning soul shard
  shard(x, y, t) {
    const { ctx: g } = this;
    const f = Math.floor(t * 8) % 8,
      wd = [4, 3, 2, 1, 1, 2, 3, 4][f];
    for (let j = -6; j <= 6; j += 1) {
      const half = Math.round(wd * (1 - Math.abs(j) / 7));
      for (let i = -half; i <= half; i += 1) {
        let fillCol = SOUL;
        if (j < -2 && i <= 0) {
          fillCol = "#ffffff";
        } else if (i < 0) {
          fillCol = "#c8f4ff";
        } else if (i > half - 2 && half > 1) {
          fillCol = "#3a8ad0";
        }
        g.fillStyle = fillCol;
        g.fillRect(x + i, y + j, 1, 1);
      }
      g.fillStyle = "#0a1830";
      g.fillRect(x - half - 1, y + j, 1, 1);
      g.fillRect(x + half + 1, y + j, 1, 1);
    }
    g.fillStyle = "#0a1830";
    g.fillRect(x, y - 7, 1, 1);
    g.fillRect(x, y + 7, 1, 1);
  }
  // a little skull with glowing eyes (the counter's icon), turning its head
  skullIcon(x, y, t) {
    this.skull(x, y);
    const k = Math.floor(t * 2) % 4 === 3 ? 1 : 0;
    this.px(x + 3 + k, y + 3, 2, 2, SOUL);
    this.px(x + 6 + k, y + 3, 2, 2, SOUL);
  }
  // the soul meter: skull, an iron-and-gold frame, cold light that fills it as skulls come in, the count
  soulMeter(x, y, n, total, t, flash) {
    const bw = 112,
      k = n / total;
    this.px(x - 2, y - 2, bw + 66, 18, "rgba(10,6,14,0.55)");
    this.skull(x, y + 1);
    const bx = x + 13;
    this.px(bx, y + 2, bw + 4, 9, "#2a1e18");
    this.px(bx, y + 2, bw + 4, 1, GOLD);
    this.px(bx, y + 10, bw + 4, 1, "#8a5a20");
    this.px(bx + bw + 3, y + 2, 1, 9, "#8a5a20");
    this.px(bx, y + 2, 1, 9, GOLD);
    this.px(bx + 2, y + 4, bw, 5, "#0a0812");
    const fw = Math.round(bw * k);
    for (let i = 0; i < fw; i += 1) {
      const s = 0.5 + 0.5 * Math.sin(i * 0.35 - t * 6);
      this.px(bx + 2 + i, y + 4, 1, 1, "#e8fcff");
      this.px(bx + 2 + i, y + 5, 1, 2, s > 0.7 ? "#c8f4ff" : SOUL);
      this.px(bx + 2 + i, y + 7, 1, 2, "#2a8ad0");
    }
    for (let i = 1; i < total; i += 1) {
      this.px(
        bx + 2 + Math.round((bw * i) / total),
        y + 4,
        1,
        5,
        "rgba(0,0,0,0.45)"
      );
    }
    if (flash > 0) {
      this.px(
        bx + 2,
        y + 4,
        fw,
        5,
        `rgba(255,255,255,${Math.min(0.8, flash)})`
      );
    }
    this.put(`${String(n).padStart(2, "0")}/${total}`, bx + bw + 8, y + 1, {
      color: n === total ? GOLD : BONE,
      outline: INK,
    });
  }

  // the knight's life: a red gem heart, then a row of iron-framed embers, one per point of health
  lifeBar(x, y, hp, max, t, hurt, heal = 0) {
    this.px(x - 2, y - 2, 13 + max * 9 + 4, 14, "rgba(10,6,14,0.55)");
    this.heartIcon(x, y);
    const low = hp <= 2 && hp > 0,
      beat = low ? 0.5 + 0.5 * Math.sin(t * 9) : 0;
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
        const bx = x + 11 + i * 9,
          k = Math.max(0, Math.min(1, heal * 1.6 - i * 0.08));
        if (k > 0) {
          this.px(bx - 1, y - 1, 10, 12, `rgba(255,220,120,${0.5 * k})`);
          this.px(bx + 2, y + 2, 4, 6, `rgba(255,255,230,${0.8 * k})`);
        }
      } // a ripple of light along the embers
    }
  }
  // the red gem heart at the head of the life bar
  heartIcon(x, y) {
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
        let col = BLOOD;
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
  ember(bx, y, lit, low, beat) {
    this.px(bx, y, 8, 10, "#2a1e18");
    this.px(bx, y, 8, 1, GOLD);
    this.px(bx, y + 9, 8, 1, "#8a5a20");
    this.px(bx, y, 1, 10, GOLD);
    this.px(bx + 7, y, 1, 10, "#8a5a20");
    if (!lit) {
      this.px(bx + 2, y + 2, 4, 6, "#140a0e");
      return;
    }
    this.px(
      bx + 2,
      y + 2,
      4,
      6,
      low
        ? `rgb(255,${Math.trunc(60 + beat * 80)},${Math.trunc(70 + beat * 60)})`
        : "#e8303c"
    );
    this.px(bx + 2, y + 2, 2, 2, "#ffb0b8");
    this.px(bx + 4, y + 6, 2, 2, "#8a1020");
  }
  // a mini-boss's name and life along the bottom while you fight it
  bossBar(b, _t) {
    const w = 200,
      x = 160 - w / 2,
      y = this.height - 26;
    this.panel(x - 8, y - 14, w + 16, 30, {
      alpha: 0.8,
      fill: [36, 10, 18],
      accent: "#a83040",
    });
    this.put(b.name, 160, y - 11, {
      center: true,
      grad: ["#ffe8b0", "#ff9a3a"],
      outline: INK,
    });
    this.px(x, y + 2, w, 7, "#0a0408");
    this.px(x, y + 2, Math.round((w * b.hp) / b.max), 7, "#c8283a");
    this.px(x, y + 2, Math.round((w * b.hp) / b.max), 2, "#ff7a80");
    for (let i = 1; i < b.max; i += 1) {
      this.px(x + Math.round((w * i) / b.max), y + 2, 1, 7, "rgba(0,0,0,0.5)");
    }
  }

  draw(s) {
    const { ctx: g, height: hudH } = this;
    const { t } = s;
    const dy = hudH - 240,
      cy = Math.round(dy / 2); // dy: the bottom's offset; cy: the middle's
    g.clearRect(0, 0, W, hudH);
    if (s.flash > 0) {
      g.fillStyle = `rgba(255,255,255,${Math.min(1, s.flash)})`;
      g.fillRect(0, 0, W, hudH);
    }
    const band = (f) => {
      g.save();
      g.translate(0, cy);
      f();
      g.restore();
    };
    if (s.mode === "title") {
      return band(() => this.title(s));
    }
    if (s.mode === "paused") {
      return band(() => this.pause(s));
    }
    if (s.mode === "finale") {
      this.drawFinale(s);
      return;
    }
    this.drawFades(s, cy);
    this.soulMeter(8, 8, s.gems, s.total, t, s.gotFlash ?? 0);
    if (s.hp !== null) {
      this.lifeBar(8, 27, s.hp, s.maxHp, t, s.hurtFlash ?? 0, s.lifeFlash ?? 0);
    }
    if (s.boss && !s.dialog) {
      this.bossBar(s.boss, t);
    }
    if (s.allDone > 0) {
      this.drawAllDone(t, cy);
    }
    if (s.prompt && !s.dialog) {
      this.drawPrompt(s);
    }
    if (s.dialog) {
      g.save();
      g.translate(0, dy);
      this.dialogBox(s.dialog, t);
      g.restore();
    } else if (s.bark) {
      this.drawBark(s.bark, dy);
    }
    if (s.toast && s.toastT > 0) {
      const c = this.text(s.toast, 8, "#c8f0ff", INK);
      this.panel(312 - c.width - 6, 6, c.width + 10, 16, { alpha: 0.7 });
      g.drawImage(c, 312 - c.width - 1, 10);
    }
    if (s.area && s.mode === "play") {
      this.drawAreaCard(s.area);
    }
  }

  // a cutscene: letterbox bars and a caption
  drawFinale(s) {
    const hudH = this.height;
    this.px(0, 0, W, 26, "#000000");
    this.px(0, hudH - 26, W, 26, "#000000");
    if (s.caption) {
      this.put(s.caption, 160, hudH - 19, {
        center: true,
        grad: ["#ffffff", "#ffe8a0", "#ffb050"],
        outline: INK,
      });
    }
  }

  // the red hurt wash and the fade to black when the knight falls
  drawFades(s, cy) {
    const { ctx: g, height: hudH } = this;
    if (s.hurtFlash > 0) {
      g.fillStyle = `rgba(200,20,40,${Math.min(0.45, s.hurtFlash)})`;
      g.fillRect(0, 0, W, hudH);
    }
    if (s.downFade > 0) {
      g.fillStyle = `rgba(30,4,10,${Math.min(1, s.downFade)})`;
      g.fillRect(0, 0, W, hudH);
      if (s.downFade > 0.6) {
        this.put("YOU HAVE FALLEN", 160, 108 + cy, {
          center: true,
          grad: ["#ffb0b0", "#d8303c", "#6a0a14"],
          outline: INK,
        });
      }
    }
  }

  drawAllDone(t, cy) {
    const y = 66 + cy + Math.round(Math.sin(t * 3) * 2);
    this.panel(40, y - 10, 240, 46, { alpha: 0.86 });
    this.put("THE BELLS RING AGAIN", 160, y, {
      center: true,
      grad: ["#ffffff", "#ffe08a", "#ff9a3a", "#c83a20"],
      outline: INK,
    });
    this.put("DAWN RETURNS TO HOLLOWMERE", 160, y + 16, {
      center: true,
      color: "#c8f0ff",
    });
  }

  drawPrompt(s) {
    const kind = { SPACE: "x", E: "s" }[s.promptKey] || "x",
      key = s.touch ? "" : s.promptKey || "E"; // on a touch screen: just the button's glyph
    const w = 14 + s.prompt.length * 8 + (key ? 8 + key.length * 8 + 4 : 0);
    const x = 160 - Math.round(w / 2),
      y = this.height - 32;
    this.panel(x - 6, y - 5, w + 12, 21, { alpha: 0.7 });
    this.glyph(kind, x + 5, y + 5);
    this.put(s.prompt, x + 14, y + 1, { color: BONE });
    if (key) {
      this.keycap(key, x + 14 + s.prompt.length * 8 + 6, y);
    }
  }

  // a passing remark: a smaller box that goes by itself
  drawBark(bark, dy) {
    const lines = wrap(bark.text, 34).slice(0, 2),
      k = Math.min(1, bark.t / 0.3);
    const y = 188 + dy + Math.round((1 - k) * 40);
    this.panel(14, y, 292, 14 + lines.length * 12, { alpha: 0.78 });
    this.tab(20, y, bark.name, GOLD);
    for (let i = 0; i < lines.length; i += 1) {
      this.put(lines[i], 22, y + 6 + i * 12, { color: BONE });
    }
  }

  // the place's name slides in on a banner card
  drawAreaCard(a) {
    const { ctx: g } = this;
    const k = Math.min(1, (2.8 - a.t) / 0.3, a.t / 0.4),
      c = this.text(a.text, 8, "#ffe8b0", null, null, "#2a0a10");
    const w = c.width + 44,
      x = 160 - Math.round(w / 2),
      y = Math.round(34 - (1 - k) * 46);
    this.panel(x, y, w, 22, {
      alpha: 0.86,
      fill: [40, 10, 20],
      accent: "#a83040",
    });
    for (const sx of [x + 8, x + w - 14]) {
      this.px(sx + 2, y + 7, 2, 8, BLOOD);
      this.px(sx, y + 9, 6, 4, BLOOD);
      this.px(sx + 2, y + 9, 2, 4, GOLD);
    }
    g.drawImage(c, x + 22, y + 6);
  }

  // the dialogue box: a framed panel with the speaker's name on a tab, a blinking arrow when the line is done
  dialogBox(d, t) {
    const { ctx: g } = this;
    this.panel(10, 156, 300, 76, { alpha: 0.84 });
    this.tab(18, 156, d.name, GOLD);
    const lines = wrap(d.shown, 34).slice(0, 4);
    for (let i = 0; i < lines.length; i += 1) {
      this.put(lines[i], 20, 166 + i * 14, { color: BONE });
    }
    if (d.done && Math.floor(t * 3) % 2 === 0) {
      g.fillStyle = GOLD;
      for (let i = 0; i < 4; i += 1) {
        g.fillRect(292 + i, 218 + i, 7 - i * 2, 1);
      }
    }
    this.glyph("x", 280, 222);
  }

  title(s) {
    const { t } = s;
    const { ctx: g } = this;
    // a dark band behind the name, so it reads over the moving picture
    for (let y = 30; y < 110; y += 1) {
      const k = 1 - Math.abs(y - 70) / 40;
      g.fillStyle = `rgba(14,6,20,${0.55 * k})`;
      g.fillRect(0, y, W, 1);
    }
    const y = 44 + Math.round(Math.sin(t * 1.4) * 2);
    this.put("HOLLOWMERE", 160, y, {
      size: 24,
      center: true,
      grad: ["#ffffff", "#f0e0c0", "#ff8a5a", "#c82838", "#5a0a20"],
      outline: "#12040c",
    });
    // an ornamental rule with a diamond, then the subtitle
    this.px(70, y + 34, 180, 1, GOLD);
    this.px(70, y + 35, 180, 1, "#8a5a20");
    for (let i = -3; i <= 3; i += 1) {
      this.px(
        160 - (3 - Math.abs(i)),
        y + 31 + i + 3,
        (3 - Math.abs(i)) * 2 + 1,
        1,
        BLOOD
      );
    }
    this.put("THE LONG DUSK", 160, y + 42, {
      center: true,
      color: "#c8b8f0",
      outline: INK,
    });
    if (Math.floor(t * 2.2) % 2 === 0) {
      this.put(s.touch ? "TAP TO START" : "PRESS START", 160, 152, {
        center: true,
        color: "#ffffff",
        outline: "#1a0a20",
      });
    }
    if (!s.touch) {
      // the ✕ button and "/ ENTER / CLICK", centred together under PRESS START
      const c = this.text("/ ENTER / CLICK", 8, "#d8cce8", INK, undefined, INK),
        cx = Math.round(160 - (3 + c.width) / 2);
      this.glyph("x", cx, 175);
      g.drawImage(c, cx + 10, 171);
    }
    this.put("A PS1-STYLE DARK FANTASY", 160, 216, {
      center: true,
      color: "#f0e6d0",
      outline: INK,
    });
  }

  // the pause screen. Page 0: the knight's condition (stats and profile; he turns on the right). Page 1: system.
  pause(s) {
    const { t } = s;
    const fmt = (sec) => {
      const h = Math.floor(sec / 3600),
        m = Math.floor(sec / 60) % 60,
        q = Math.floor(sec) % 60;
      return `${String(h).padStart(3, "0")}:${String(m).padStart(2, "0")}:${String(q).padStart(2, "0")}`;
    };
    this.put(s.page === 0 ? "Knight's Condition" : "System", 312, 6, {
      right: true,
      color: BONE,
      size: 8,
    });
    const tw = (s.page === 0 ? 18 : 6) * 8;
    this.px(312 - tw, 16, tw, 1, BONE);
    if (s.page === 0) {
      this.pauseStats(s);
      this.pauseProfile();
    } else {
      this.pauseControls(s);
      this.pauseParts(s);
    }
    // the bottom line: shards, play time, the page tabs, how to go back
    this.put("*", 12, 216, { color: GOLD, outline: INK });
    this.put(`${s.gems}/ ${s.total}`, 24, 216, { color: BONE, outline: INK });
    this.put("Time", 70, 216, { color: BONE, outline: INK });
    this.put(fmt(s.playT || 0), 106, 216, { color: BONE, outline: INK });
    if (!s.touch) {
      this.shoulder("L1", 196, 214);
      this.shoulder("R1", 290, 214);
    }
    this.put(s.page === 0 ? "SYSTEM" : "KNIGHT", 256, 215, {
      center: true,
      color: "#c8b8f0",
      outline: INK,
    });
    if (!s.touch && Math.floor(t * 2) % 2 === 0) {
      this.put("START / ESC", 312, 226, {
        right: true,
        color: "#ffffff",
        outline: INK,
      });
    }
  }
  // the stats panel
  pauseStats(s) {
    const { ctx: g } = this;
    // the stats panel
    this.panel(10, 22, 172, 74, { alpha: 0.8 });
    this.put("SIR ALDRIC", 18, 28, { color: BONE });
    this.px(18, 38, 80, 1, BONE);
    this.px(140, 26, 36, 14, "#0e0a14");
    this.px(140, 26, 36, 1, BONE_D);
    this.px(140, 39, 36, 1, BONE_D);
    for (let i = 0; i < 3; i += 1) {
      this.px(146 + i * 9, 30 + (i % 2) * 3, 5, 5, ["#d8303c", GOLD, SOUL][i]);
    }
    const hp = 120;
    this.put("HP", 18, 44, { color: GOLD });
    this.put(`${hp}/ ${hp}`, 52, 44, { color: BONE });
    this.put("OATH", 132, 44, { color: "#c8b8f0" });
    g.fillStyle = "#3a7aff";
    g.fillRect(168, 46, 5, 5);
    this.put("STR 14 DEF 22 AGI 8", 18, 58, { color: BONE });
    this.put("RES  9 WIL 17 LCK 5", 18, 70, { color: BONE });
    this.put("SKULLS", 18, 82, { color: SOUL });
    this.put(`${String(s.gems).padStart(2, "0")} / ${s.total}`, 96, 82, {
      color: BONE,
    });
  }

  // the profile, under its tab
  pauseProfile() {
    this.panel(10, 114, 172, 94, { alpha: 0.8 });
    this.tab(16, 114, "Profile");
    const rows = [
      "Oathsworn Knight",
      "Age: 31 (M)",
      "Origin: Ashen Order",
      "Height: 6'0\"",
      "Weight: 268lbs",
      "Build: Broad",
      "Right-handed",
    ];
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      this.put(r.length > 20 ? r.slice(0, 20) : r, 18, 120 + i * 12, {
        color: i === 0 ? GOLD : BONE,
      });
    }
  }

  // the controls list
  pauseControls(s) {
    this.panel(10, 22, 300, 96, { alpha: 0.82 });
    this.tab(16, 22, "Controls");
    const rows = s.touch
      ? [
          ["x", "TAP", "JUMP / CLIMB"],
          ["t", "TAP", "SWORD (TAP x3)"],
          ["o", "TAP", "ROLL / HOLD: DIVE"],
          ["s", "TAP", "TALK"],
          [null, "LEFT", "STICK: MOVE"],
          [null, "RIGHT", "DRAG: CAMERA"],
          [null, "TAP", "PICTURE: TALK / NEXT"],
        ]
      : [
          ["x", "SPACE", "JUMP / CLIMB"],
          ["t", "CLICK", "SWORD (CLICK x3)"],
          ["o", "SHIFT", "ROLL (DODGES) / DIVE"],
          ["s", "E", "TALK"],
          [null, "WASD", "MOVE"],
          [null, "MOUSE", "CAMERA"],
          [null, "M", `MUSIC ${s.music ? "ON" : "OFF"}`],
        ];
    rows.forEach(([gk, key, what], i) => {
      const y = 28 + i * 12.5;
      if (gk) {
        this.glyph(gk, 24, y + 5);
      }
      this.keycap(key, 36, y);
      this.put(what, 132, y + 1, { color: BONE });
    });
  }

  // the PS1 parts toggles
  pauseParts(s) {
    this.panel(10, 132, 300, 80, { alpha: 0.82 });
    this.tab(16, 132, "PS1 Parts");
    s.toggles.forEach(([k, name, on], i) => {
      const y = 140 + i * 11;
      this.put(k, 22, y, { color: GOLD });
      this.put(name, 40, y, { color: BONE });
      this.put(on ? "ON" : "OFF", 280, y, {
        color: on ? "#7aff9a" : "#ff6a6a",
        right: true,
      });
    });
  }
}

export function wrap(str, n) {
  const words = str.split(" "),
    out: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + (line ? " " : "") + w).length > n) {
      out.push(line);
      line = w;
    } else {
      line += (line ? " " : "") + w;
    }
  }
  if (line) {
    out.push(line);
  }
  return out;
}
