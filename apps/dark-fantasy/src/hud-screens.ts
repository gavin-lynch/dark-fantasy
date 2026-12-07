// Hollowmere title / pause / victory chrome — content that used to live in
// @df/kit/hud. Kit keeps draw primitives; this subclass paints the game.
import { BLOOD, BONE, BONE_D, GOLD, Hud, INK, SOUL } from "@df/kit/hud.ts";

const W = 320;

export class HollowmereHud extends Hud {
  drawFallen(y) {
    this.put("YOU HAVE FALLEN", 160, y, {
      center: true,
      grad: ["#ffb0b0", "#d8303c", "#6a0a14"],
      outline: INK,
    });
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

  title(s) {
    const { t } = s;
    const { ctx: g } = this;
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

  pauseStats(s) {
    const { ctx: g } = this;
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
}
