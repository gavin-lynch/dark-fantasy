// Hollowmere HUD chrome — title / pause / victory / soul meter / pause
// system pages. Kit keeps draw primitives + life/boss bars; this subclass
// paints the game.
import type { Feedback } from "@df/runtime/fx/feedback.ts";
import { Hud } from "@df/runtime/ui/hud.ts";
import type { GameState } from "../shell/types.ts";

const SCREEN_W = 320;

/** one row of the Settings page: the key that flips it, its name, whether it is on */
export type PartToggle = [key: string, name: string, on: boolean];
const isPartToggle = (entry: unknown): entry is PartToggle =>
  Array.isArray(entry) && entry.length === 3;

export class HollowmereHud extends Hud {
  drawPlayChrome(state: GameState, feedback: Feedback, t: number) {
    this.soulMeter(8, 8, state.gems, state.total, t, feedback.pickup);
  }

  skull(x: number, y: number) {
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
        let col = this.theme.bone;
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
    this.px(x + 3, y + 4, 1, 1, this.theme.blood);
    this.px(x + 7, y + 4, 1, 1, this.theme.blood);
  }

  soulMeter(
    x: number,
    y: number,
    count: number,
    total: number,
    time: number,
    flash: number
  ) {
    const barW = 112,
      fill = count / total;
    this.px(x - 2, y - 2, barW + 66, 18, "rgba(10,6,14,0.55)");
    this.skull(x, y + 1);
    const barX = x + 13;
    this.px(barX, y + 2, barW + 4, 9, "#2a1e18");
    this.px(barX, y + 2, barW + 4, 1, this.theme.gold);
    this.px(barX, y + 10, barW + 4, 1, "#8a5a20");
    this.px(barX + barW + 3, y + 2, 1, 9, "#8a5a20");
    this.px(barX, y + 2, 1, 9, this.theme.gold);
    this.px(barX + 2, y + 4, barW, 5, "#0a0812");
    const fillW = Math.round(barW * fill);
    for (let i = 0; i < fillW; i += 1) {
      const shimmer = 0.5 + 0.5 * Math.sin(i * 0.35 - time * 6);
      this.px(barX + 2 + i, y + 4, 1, 1, "#e8fcff");
      this.px(
        barX + 2 + i,
        y + 5,
        1,
        2,
        shimmer > 0.7 ? "#c8f4ff" : this.theme.soul
      );
      this.px(barX + 2 + i, y + 7, 1, 2, "#2a8ad0");
    }
    for (let i = 1; i < total; i += 1) {
      this.px(
        barX + 2 + Math.round((barW * i) / total),
        y + 4,
        1,
        5,
        "rgba(0,0,0,0.45)"
      );
    }
    if (flash > 0) {
      this.px(
        barX + 2,
        y + 4,
        fillW,
        5,
        `rgba(255,255,255,${Math.min(0.8, flash)})`
      );
    }
    this.put(
      `${String(count).padStart(2, "0")}/${total}`,
      barX + barW + 8,
      y + 1,
      {
        color: count === total ? this.theme.gold : this.theme.bone,
        outline: this.theme.ink,
      }
    );
  }

  drawFallen(y: number) {
    this.put("YOU HAVE FALLEN", 160, y, {
      center: true,
      grad: ["#ffb0b0", "#d8303c", "#6a0a14"],
      outline: this.theme.ink,
    });
  }

  drawAllDone(time: number, offsetY: number) {
    const y = 66 + offsetY + Math.round(Math.sin(time * 3) * 2);
    this.panel(40, y - 10, 240, 46, { alpha: 0.86 });
    this.put("THE BELLS RING AGAIN", 160, y, {
      center: true,
      grad: ["#ffffff", "#ffe08a", "#ff9a3a", "#c83a20"],
      outline: this.theme.ink,
    });
    this.put("DAWN RETURNS TO HOLLOWMERE", 160, y + 16, {
      center: true,
      color: "#c8f0ff",
    });
  }

  title(state: GameState) {
    const { t: time } = state;
    const { ctx } = this;
    for (let y = 30; y < 110; y += 1) {
      const fade = 1 - Math.abs(y - 70) / 40;
      ctx.fillStyle = `rgba(14,6,20,${0.55 * fade})`;
      ctx.fillRect(0, y, SCREEN_W, 1);
    }
    const y = 44 + Math.round(Math.sin(time * 1.4) * 2);
    this.put("HOLLOWMERE", 160, y, {
      size: 24,
      center: true,
      grad: ["#ffffff", "#f0e0c0", "#ff8a5a", "#c82838", "#5a0a20"],
      outline: "#12040c",
    });
    this.px(70, y + 34, 180, 1, this.theme.gold);
    this.px(70, y + 35, 180, 1, "#8a5a20");
    for (let i = -3; i <= 3; i += 1) {
      this.px(
        160 - (3 - Math.abs(i)),
        y + 31 + i + 3,
        (3 - Math.abs(i)) * 2 + 1,
        1,
        this.theme.blood
      );
    }
    this.put("THE LONG DUSK", 160, y + 42, {
      center: true,
      color: "#c8b8f0",
      outline: this.theme.ink,
    });
    if (Math.floor(time * 2.2) % 2 === 0) {
      this.put(state.touch ? "TAP TO START" : "PRESS START", 160, 152, {
        center: true,
        color: "#ffffff",
        outline: "#1a0a20",
      });
    }
    if (!state.touch) {
      const hint = this.text(
          "/ ENTER / CLICK",
          8,
          "#d8cce8",
          this.theme.ink,
          undefined,
          this.theme.ink
        ),
        hintX = Math.round(160 - (3 + hint.width) / 2);
      this.glyph("x", hintX, 175);
      ctx.drawImage(hint, hintX + 10, 171);
    }
    this.put("A PS1-STYLE DARK FANTASY", 160, 216, {
      center: true,
      color: "#f0e6d0",
      outline: this.theme.ink,
    });
  }

  pause(state: GameState) {
    const { t: time } = state;
    const fmt = (sec: number) => {
      const hours = Math.floor(sec / 3600),
        mins = Math.floor(sec / 60) % 60,
        secs = Math.floor(sec) % 60;
      return `${String(hours).padStart(3, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    };
    this.put(state.page === 0 ? "Knight's Condition" : "System", 312, 6, {
      right: true,
      color: this.theme.bone,
      size: 8,
    });
    const ruleW = (state.page === 0 ? 18 : 6) * 8;
    this.px(312 - ruleW, 16, ruleW, 1, this.theme.bone);
    if (state.page === 0) {
      this.pauseStats(state);
      this.pauseProfile();
    } else {
      this.pauseControls(state);
      this.pauseParts(state);
    }
    this.put("*", 12, 216, { color: this.theme.gold, outline: this.theme.ink });
    this.put(`${state.gems}/ ${state.total}`, 24, 216, {
      color: this.theme.bone,
      outline: this.theme.ink,
    });
    this.put("Time", 70, 216, {
      color: this.theme.bone,
      outline: this.theme.ink,
    });
    this.put(fmt(state.playT || 0), 106, 216, {
      color: this.theme.bone,
      outline: this.theme.ink,
    });
    if (!state.touch) {
      this.shoulder("L1", 196, 214);
      this.shoulder("R1", 290, 214);
    }
    this.put(state.page === 0 ? "SYSTEM" : "KNIGHT", 256, 215, {
      center: true,
      color: "#c8b8f0",
      outline: this.theme.ink,
    });
    if (!state.touch && Math.floor(time * 2) % 2 === 0) {
      this.put("START / ESC", 312, 226, {
        right: true,
        color: "#ffffff",
        outline: this.theme.ink,
      });
    }
  }

  pauseStats(state: Pick<GameState, "gems" | "total">) {
    const { ctx } = this;
    this.panel(10, 22, 172, 74, { alpha: 0.8 });
    this.put("SIR ALDRIC", 18, 28, { color: this.theme.bone });
    this.px(18, 38, 80, 1, this.theme.bone);
    this.px(140, 26, 36, 14, "#0e0a14");
    this.px(140, 26, 36, 1, this.theme.boneDim);
    this.px(140, 39, 36, 1, this.theme.boneDim);
    for (let i = 0; i < 3; i += 1) {
      this.px(
        146 + i * 9,
        30 + (i % 2) * 3,
        5,
        5,
        ["#d8303c", this.theme.gold, this.theme.soul][i]
      );
    }
    const hp = 120;
    this.put("HP", 18, 44, { color: this.theme.gold });
    this.put(`${hp}/ ${hp}`, 52, 44, { color: this.theme.bone });
    this.put("OATH", 132, 44, { color: "#c8b8f0" });
    ctx.fillStyle = "#3a7aff";
    ctx.fillRect(168, 46, 5, 5);
    this.put("STR 14 DEF 22 AGI 8", 18, 58, { color: this.theme.bone });
    this.put("RES  9 WIL 17 LCK 5", 18, 70, { color: this.theme.bone });
    this.put("SKULLS", 18, 82, { color: this.theme.soul });
    this.put(
      `${String(state.gems).padStart(2, "0")} / ${state.total}`,
      96,
      82,
      {
        color: this.theme.bone,
      }
    );
  }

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
        color: i === 0 ? this.theme.gold : this.theme.bone,
      });
    }
  }

  pauseControls(state: Pick<GameState, "touch" | "music">) {
    this.panel(10, 22, 300, 96, { alpha: 0.82 });
    this.tab(16, 22, "Controls");
    const rows: [glyph: string | null, key: string, what: string][] =
      state.touch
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
            [null, "M", `MUSIC ${state.music ? "ON" : "OFF"}`],
          ];
    rows.forEach(([glyphKey, key, what], i) => {
      const y = 28 + i * 12.5;
      if (glyphKey) {
        this.glyph(glyphKey, 24, y + 5);
      }
      this.keycap(key, 36, y);
      this.put(what, 132, y + 1, { color: this.theme.bone });
    });
  }

  pauseParts(state: Pick<GameState, "toggles">) {
    this.panel(10, 132, 300, 80, { alpha: 0.82 });
    this.tab(16, 132, "Settings");
    // main's menuRow() finds a click or tap on these rows
    state.toggles.forEach((entry, i) => {
      if (!isPartToggle(entry)) {
        return;
      }
      const [key, name, on] = entry;
      const y = 140 + i * 10;
      this.put(key, 22, y, { color: this.theme.gold });
      this.put(name, 40, y, { color: this.theme.bone });
      this.put(on ? "ON" : "OFF", 280, y, {
        color: on ? "#7aff9a" : "#ff6a6a",
        right: true,
      });
    });
  }
}
