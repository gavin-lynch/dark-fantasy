// The knight's two hand-painted pages: armour and cloth on one, helm, crest, plume and glowing eyes
// on the other, painted in code and cut to the PS1 palette.
import type * as THREE from "three";
import { canvas2d, texFromCanvas } from "@df/render/texture/canvas.ts";
import { mixHex, shadeRgb } from "@df/render/texture/paint.ts";
import { ps1Texture } from "@df/render/material/psx.ts";
import { clamp } from "@df/core/math/scalar.ts";
import { PAGE_A, PAGE_B, TEX_SIZE } from "./knight-atlas.ts";
import { parkMiller } from "@df/core/math/random.ts";

// ---------- the masks that pick the trim, the lames, the mail and the glow ----------
const edgeK = (
  y: number,
  y0: number,
  y1: number,
  k0: number,
  k1: number,
  mid = 1
) => {
  if (y === y0) {
    return k0;
  }
  if (y === y1) {
    return k1;
  }
  return mid;
};
const bandK = (
  y: number,
  a: number,
  b: number,
  ka: number,
  kb: number,
  mid = 1
) => {
  if (y === a) {
    return ka;
  }
  if (y > b) {
    return kb;
  }
  return mid;
};
const glowCol = (dist: number) => {
  if (dist < 0.3) {
    return "#fffaf0";
  }
  if (dist < 0.6) {
    return "#ffe0a0";
  }
  return "#ff9a4a";
};
const joyMask = (dy: number, r: number) => {
  if (dy > 0.5) {
    return 2;
  }
  if (Math.abs(r - 4) < 1.4) {
    return 0.5;
  }
  return 2;
};
const lameK = (row: number) => {
  if (row === 0) {
    return 1.25;
  }
  if (row === 6) {
    return 0.55;
  }
  return 1;
};
const chainK = (x: number, y: number) => {
  if (y === 54 || y === 59) {
    return 0.7;
  }
  if ((x + y) % 6 < 3) {
    return 1.1;
  }
  return 0.9;
};

// ---------- hand-painted textures ----------
const bladeCol = (fromSpine: number, fromMid: number) => {
  if (fromSpine > 0.82 || fromMid > 0.9) {
    return "#f4f8ff";
  }
  if (fromSpine < 0.14) {
    return shadeRgb("#7a8498", 1);
  }
  return shadeRgb("#c4cee0", 1.05 - fromSpine * 0.35);
};
const mixc = (
  a: THREE.ColorRepresentation,
  b: THREE.ColorRepresentation,
  t: number
) => mixHex(a, b, clamp(t, 0, 1));
function painter(ctx: CanvasRenderingContext2D, seed = 1) {
  const rnd = parkMiller(seed);
  const plot = (x: number, y: number, col: string, w = 1, h = 1) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const ell = (cx: number, cy: number, rx: number, ry: number, col: string) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) {
          plot(x, y, col);
        }
      }
    }
  };
  return { px: plot, ell, rnd };
}
const lit = (u: number) => Math.cos((u - 0.58) * 6.283); // u in 0..1 round the part, lit from the front-left
const PAL = {
  steel: "#6e7d96",
  steelL: "#d2deec",
  steelD: "#2c3440",
  gold: "#d6a640",
  goldL: "#ffe08a",
  goldD: "#7a5418",
  leather: "#4a3020",
  leatherL: "#7a5232",
  trousers: "#262a3a",
  mail: "#3c4452",
  cloak: "#215a72",
  cloakD: "#123446",
  cream: "#ece0c2",
  creamD: "#c4b08a",
  plume: "#b01e22",
};
// polished plate: a cool base, a bright streak on the lit side, darker toward the edges and the plate's lower edge
const steelK = (u: number, v: number) => {
  const light = lit(u);
  return (
    0.6 +
    0.36 * (light * 0.5 + 0.5) +
    (light > 0.55 && light < 0.86
      ? 0.42 * (1 - Math.abs(light - 0.7) / 0.16)
      : 0) -
    0.14 * v
  );
};

export function paintBody() {
  const { canvas, g: ctx } = canvas2d(TEX_SIZE, TEX_SIZE, "paintBody");
  const { px: plot, ell, rnd } = painter(ctx, 7);
  const plate = (
    reg: number[],
    y0: number,
    y1: number,
    { col = PAL.steel, trimTop = false, trimBot = false, u0 = 0, u1 = 1 } = {}
  ) => {
    const [regX, regY, regW] = reg;
    for (let y = y0; y < y1; y += 1) {
      for (let x = Math.floor(u0 * regW); x < Math.ceil(u1 * regW); x += 1) {
        const u = (x + 0.5) / regW,
          v = (y - y0) / Math.max(1, y1 - y0 - 1);
        plot(
          regX + x,
          regY + y,
          shadeRgb(col, steelK(u, v) * edgeK(y, y0, y1 - 1, 1.25, 0.6))
        );
      }
    }
    for (let x = Math.floor(u0 * regW); x < Math.ceil(u1 * regW); x += 1) {
      const shine = 0.75 + 0.4 * (lit((x + 0.5) / regW) * 0.5 + 0.5);
      if (trimTop) {
        plot(regX + x, regY + y0, shadeRgb(PAL.gold, shine * 1.2));
        plot(regX + x, regY + y0 + 1, shadeRgb(PAL.gold, shine * 0.85));
      }
      if (trimBot) {
        plot(regX + x, regY + y1 - 2, shadeRgb(PAL.gold, shine * 1.1));
        plot(regX + x, regY + y1 - 1, shadeRgb(PAL.goldD, shine));
      }
    }
  };
  const rivets = (reg: number[], y: number, step = 8) => {
    for (let x = 3; x < reg[2]; x += step) {
      plot(reg[0] + x, reg[1] + y, PAL.goldD, 2, 2);
      plot(reg[0] + x, reg[1] + y, PAL.goldL);
    }
  };
  const scratches = (reg: number[], y0: number, y1: number, n: number) => {
    for (let i = 0; i < n; i += 1) {
      const x = reg[0] + rnd() * reg[2],
        y = reg[1] + y0 + rnd() * (y1 - y0);
      for (let k = 0; k < 4; k += 1) {
        plot(x + k, y + k * 0.35, shadeRgb(PAL.steelL, 0.95));
      }
    }
  };
  const pbTorso = () => {
    // ----- torso: breastplate and backplate, gold-trimmed edges, a sunburst on the chest, fauld lames, belt, mail -----
    const { torso } = PAGE_A,
      ridgeX = torso[0] + 64;
    plate(torso, 0, 7, { trimBot: true });
    plate(torso, 7, 63, { trimTop: false });
    for (let y = 7; y < 63; y += 1) {
      plot(ridgeX, torso[1] + y, shadeRgb(PAL.steelL, 1.05));
      plot(ridgeX + 1, torso[1] + y, shadeRgb(PAL.steel, 0.55));
    } // the ridge
    for (let x = 0; x < 128; x += 1) {
      const k = 0.75 + 0.4 * (lit((x + 0.5) / 128) * 0.5 + 0.5);
      plot(torso[0] + x, torso[1] + 7, shadeRgb(PAL.gold, k * 1.15));
      plot(torso[0] + x, torso[1] + 8, shadeRgb(PAL.goldD, k));
      plot(torso[0] + x, torso[1] + 61, shadeRgb(PAL.gold, k));
      plot(torso[0] + x, torso[1] + 62, shadeRgb(PAL.goldD, k));
    }
    for (const side of [-1, 1]) {
      for (let y = 9; y < 61; y += 1) {
        plot(ridgeX + side * 37, torso[1] + y, shadeRgb(PAL.gold, 0.95));
        plot(ridgeX + side * 38, torso[1] + y, PAL.goldD);
      } // side seams
    }
    return { T: torso, tx: ridgeX };
  };
  const { T: torso, tx: ridgeX } = pbTorso();
  const pbSunburst = () => {
    for (let a = 0; a < 16; a += 1) {
      const angle = (a / 16) * 6.283,
        rayLen = a % 2 ? 6 : 10;
      for (let k = 0; k < rayLen; k += 1) {
        plot(
          ridgeX + Math.cos(angle) * k,
          torso[1] + 30 + Math.sin(angle) * k * 0.9,
          shadeRgb(PAL.gold, 1.1 - k * 0.03)
        );
      }
    }
    ell(ridgeX, torso[1] + 30, 3, 3, PAL.goldL);
    for (let y = 12; y < 60; y += 8) {
      for (const side of [-1, 1]) {
        plot(ridgeX + side * 33, torso[1] + y, PAL.goldD, 2, 2);
        plot(ridgeX + side * 33, torso[1] + y, PAL.goldL);
      }
    }
    scratches(torso, 10, 58, 18);
    for (let i = 0; i < 3; i += 1) {
      plate(torso, 63 + i * 3, 66 + i * 3, { trimBot: i === 2 });
    }
  };
  pbSunburst();
  const pbBelt = () => {
    for (let y = 72; y < 80; y += 1) {
      for (let x = 0; x < 128; x += 1) {
        plot(
          torso[0] + x,
          torso[1] + y,
          shadeRgb(
            PAL.leather,
            (y === 72 || y === 79 ? 0.6 : 1) *
              (0.8 + 0.3 * (lit((x + 0.5) / 128) * 0.5 + 0.5))
          )
        );
      }
    }
    for (let x = 2; x < 128; x += 6) {
      plot(torso[0] + x, torso[1] + 75, PAL.gold, 2, 2);
    }
    plot(ridgeX - 6, torso[1] + 72, PAL.goldD, 13, 8);
    plot(ridgeX - 5, torso[1] + 73, PAL.gold, 11, 6);
    plot(ridgeX - 3, torso[1] + 75, PAL.goldD, 7, 2);
    plot(ridgeX - 5, torso[1] + 73, PAL.goldL, 11, 1);
  };
  pbBelt();
  const pbMail = () => {
    for (let y = 80; y < 96; y += 1) {
      for (let x = 0; x < 128; x += 1) {
        const ring2 = (x + (y % 2) * 2) % 4 < 2 ? 1.15 : 0.75;
        plot(
          torso[0] + x,
          torso[1] + y,
          shadeRgb(
            PAL.mail,
            ring2 * (0.75 + 0.35 * (lit((x + 0.5) / 128) * 0.5 + 0.5))
          )
        );
      }
    }
  };
  pbMail();
  const pbLegs = () => {
    // ----- legs: cuisse on the front over dark trousers, a bright knee cop with a gold boss, the greave -----
    const { leg } = PAGE_A;
    for (let y = 0; y < 96; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        plot(
          leg[0] + x,
          leg[1] + y,
          shadeRgb(PAL.trousers, 0.75 + 0.3 * (lit((x + 0.5) / 64) * 0.5 + 0.5))
        );
      }
    }
    plate(leg, 0, 50, { u0: 0.22, u1: 0.78, trimBot: true });
    plate(leg, 50, 60, { trimTop: true });
    ell(leg[0] + 32, leg[1] + 55, 3, 3, PAL.gold);
    plot(leg[0] + 31, leg[1] + 53, PAL.goldL, 2, 2);
    plate(leg, 60, 96, { trimTop: true, trimBot: true });
    for (const y of [70, 82]) {
      for (let x = 0; x < 64; x += 1) {
        plot(leg[0] + x, leg[1] + y, shadeRgb(PAL.steel, 0.5));
      }
    }
    scratches(leg, 4, 90, 10);
  };
  pbLegs();
  const pbArms = () => {
    // ----- arms: rerebrace over a dark gambeson, elbow cop, vambrace with gold bands, the cuff -----
    const { arm } = PAGE_A;
    for (let y = 0; y < 96; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        plot(
          arm[0] + x,
          arm[1] + y,
          shadeRgb("#3a3442", 0.75 + 0.3 * (lit((x + 0.5) / 64) * 0.5 + 0.5))
        );
      }
    }
    plate(arm, 0, 50, { u0: 0.15, u1: 0.85, trimBot: true });
    plate(arm, 50, 58, {});
    plate(arm, 60, 90, { trimTop: true, trimBot: true });
    plate(arm, 90, 96, { trimTop: true });
    for (let i = 0; i < 4; i += 1) {
      plot(arm[0] + 8 + i * 14, arm[1] + 54, PAL.goldL, 2, 2);
    }
  };
  pbArms();
  const pbGaunt = () => {
    // ----- gauntlets: finger lames -----
    plate(PAGE_A.gaunt, 0, 32, {});
    for (let y = 0; y < 6; y += 1) {
      plot(
        PAGE_A.gaunt[0],
        PAGE_A.gaunt[1] + y,
        shadeRgb(PAL.gold, y < 2 ? 1.15 : 0.85),
        64,
        1
      );
    }
    for (let y = 14; y < 32; y += 4) {
      for (let x = 0; x < 64; x += 1) {
        plot(
          PAGE_A.gaunt[0] + x,
          PAGE_A.gaunt[1] + y,
          shadeRgb(PAL.steel, 0.45)
        );
      }
    }
  };
  pbGaunt();
  const pbSabaton = () => {
    // ----- sabatons: overlapping lames, a gold tip, dark soles -----
    plate(PAGE_A.shaft, 0, 24, { trimTop: true });
    const { foot } = PAGE_A;
    for (let y = 0; y < 40; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const lame = Math.floor(y / 7),
          lameRow = y % 7;
        plot(
          foot[0] + x,
          foot[1] + y,
          shadeRgb(
            PAL.steel,
            steelK((x + 0.5) / 64, 0) * lameK(lameRow) * (1 - lame * 0.02)
          )
        );
      }
    }
    for (let y = 0; y < 40; y += 1) {
      plot(foot[0], foot[1] + y, "#1a1a20", 8, 1);
      plot(foot[0] + 56, foot[1] + y, "#1a1a20", 8, 1);
    }
    for (let y = 34; y < 40; y += 1) {
      plot(
        foot[0] + 10,
        foot[1] + y,
        shadeRgb(PAL.gold, y === 34 ? 1.25 : 1),
        44,
        1
      );
    }
  };
  pbSabaton();
  const pbPauld = () => {
    // ----- pauldrons and tassets: plates with gold edges and rivets -----
    plate(PAGE_A.pauld, 0, 18, { trimBot: true });
    plate(PAGE_A.pauld, 18, 32, { trimTop: true, trimBot: true });
    rivets(PAGE_A.pauld, 12, 10);
    rivets(PAGE_A.pauld, 25, 10);
    plate(PAGE_A.tasset, 0, 32, { trimTop: true, trimBot: true });
    for (let y = 0; y < 32; y += 1) {
      plot(PAGE_A.tasset[0], PAGE_A.tasset[1] + y, PAL.gold, 2, 1);
      plot(PAGE_A.tasset[0] + 62, PAGE_A.tasset[1] + y, PAL.goldD, 2, 1);
    }
    rivets(PAGE_A.tasset, 5, 12);
  };
  pbPauld();
  const pbScarf = () => {
    // ----- scarf, cloak -----
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        plot(
          PAGE_A.scarf[0] + x,
          PAGE_A.scarf[1] + y,
          shadeRgb(
            PAL.cream,
            (0.82 + 0.22 * (lit((x + 0.5) / 64) * 0.5 + 0.5)) *
              (x % 4 === 0 ? 0.9 : 1)
          )
        );
      }
    }
    for (let x = 0; x < 64; x += 3) {
      plot(PAGE_A.scarf[0] + x, PAGE_A.scarf[1] + 26, PAL.creamD, 2, 6);
      plot(PAGE_A.scarf[0] + x + 2, PAGE_A.scarf[1] + 28, PAL.cream, 1, 4);
    }
  };
  pbScarf();
  const pbCloak = () => {
    const { cloak } = PAGE_A;
    for (let y = 0; y < 64; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const fold = Math.sin((x / 64) * Math.PI * 6 + y * 0.04);
        plot(
          cloak[0] + x,
          cloak[1] + y,
          shadeRgb(PAL.cloak, 0.78 + 0.22 * fold - 0.12 * (y / 64))
        );
      }
    }
    for (let x = 0; x < 64; x += 1) {
      for (let y = 54; y < 60; y += 1) {
        plot(cloak[0] + x, cloak[1] + y, shadeRgb(PAL.gold, chainK(x, y)));
      }
    }
    for (let y = 0; y < 60; y += 1) {
      plot(cloak[0], cloak[1] + y, PAL.gold, 2, 1);
      plot(cloak[0] + 62, cloak[1] + y, PAL.gold, 2, 1);
    }
    for (let x = 0; x < 64; x += 1) {
      const hem = 61 + Math.round(1.5 * Math.sin(x * 1.7));
      ctx.clearRect(cloak[0] + x, cloak[1] + hem, 1, 64 - hem);
    }
    for (let x = 0; x < 64; x += 1) {
      plot(cloak[0] + x, cloak[1], shadeRgb(PAL.cloakD, 0.9), 1, 3);
    }
  };
  pbCloak();
  const pbSmallA = () => {
    // ----- small things -----
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        plot(
          PAGE_A.scabbard[0] + x,
          PAGE_A.scabbard[1] + y,
          shadeRgb("#2a1c14", 0.8 + 0.35 * (lit((x + 0.5) / 64) * 0.5 + 0.5))
        );
      }
    }
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const fromSpine = Math.abs(y - 15.5) / 16,
          fromMid = Math.abs(x - 31.5) / 32;
        plot(
          PAGE_A.blade[0] + x,
          PAGE_A.blade[1] + y,
          bladeCol(fromSpine, fromMid)
        );
      }
    }
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        plot(
          PAGE_A.gold[0] + x,
          PAGE_A.gold[1] + y,
          shadeRgb(PAL.gold, 0.75 + 0.45 * (lit((x + 0.5) / 32) * 0.5 + 0.5))
        );
      }
    }
  };
  pbSmallA();
  const pbSmallB = () => {
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        plot(
          PAGE_A.grip[0] + x,
          PAGE_A.grip[1] + y,
          shadeRgb(PAL.leather, (x + y) % 6 < 3 ? 1.2 : 0.7)
        );
      }
    }
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        plot(
          PAGE_A.pouch[0] + x,
          PAGE_A.pouch[1] + y,
          shadeRgb(PAL.leather, 0.8 + 0.3 * (lit((x + 0.5) / 32) * 0.5 + 0.5))
        );
      }
    }
  };
  pbSmallB();
  const pbSmallC = () => {
    plot(PAGE_A.pouch[0], PAGE_A.pouch[1] + 10, PAL.leatherL, 32, 2);
    plot(PAGE_A.pouch[0] + 13, PAGE_A.pouch[1] + 12, PAL.gold, 5, 4);
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        plot(
          PAGE_A.leather[0] + x,
          PAGE_A.leather[1] + y,
          shadeRgb(PAL.leather, 0.9)
        );
      }
    }
  };
  pbSmallC();
  ps1Texture(ctx, TEX_SIZE, TEX_SIZE, {
    colors: 128,
    mottle: 0.015,
    dither: 3,
    seed: 3,
  });
  return texFromCanvas(canvas, false);
}

// page B: the helm, its crest, the plume, and the glowing eyes in six moods
export function paintHead() {
  const { canvas, g: ctx } = canvas2d(TEX_SIZE, TEX_SIZE, "paintHead");
  const { px: plot, rnd } = painter(ctx, 23);
  const helmReg = PAGE_B.helm;
  const [, , helmW, helmH] = helmReg;
  const phDome = () => {
    // rows: the dome (0..36), a gold brow band (37..41), the brow (42..62), the eye slit (63..72), the visor (73..115), a gold rim (115..128)
    for (let y = 0; y < helmH; y += 1) {
      for (let x = 0; x < helmW; x += 1) {
        const u = (x + 0.5) / helmW,
          v = y / helmH;
        const shade = steelK(u, 0) * (0.9 + 0.12 * Math.sin(v * 3.14));
        plot(
          helmReg[0] + x,
          helmReg[1] + y,
          shadeRgb(mixc(PAL.steel, "#4a5668", 1 - v), shade)
        );
      }
    }
  };
  phDome();
  const phColumns = () => {
    // the gold bands, the eye slit and the visor's vents, a column at a time
    const bands = (x: number, shade: number) => {
      for (let y = 37; y < 42; y += 1) {
        plot(
          helmReg[0] + x,
          helmReg[1] + y,
          shadeRgb(PAL.gold, shade * edgeK(y, 37, 41, 1.25, 0.7))
        );
      }
      for (let y = 115; y < 128; y += 1) {
        plot(
          helmReg[0] + x,
          helmReg[1] + y,
          shadeRgb(PAL.gold, shade * bandK(y, 115, 125, 1.3, 0.65))
        );
      }
    };
    const slit = (x: number, front: number) => {
      // the eye slit, with a lit bevel above and a shadow below
      const top = 63 + Math.round(front * 6),
        bot = 72 - Math.round(front * 4);
      plot(helmReg[0] + x, helmReg[1] + top - 1, shadeRgb(PAL.steelL, 1.1));
      for (let y = top; y < bot; y += 1) {
        plot(helmReg[0] + x, helmReg[1] + y, "#07080c");
      }
      plot(helmReg[0] + x, helmReg[1] + bot, shadeRgb(PAL.steel, 0.4));
    };
    const vents = (x: number) => {
      for (let y = 84; y < 110; y += 5) {
        if ((x + Math.floor(y / 5)) % 4 === 0) {
          plot(helmReg[0] + x, helmReg[1] + y, "#0c0e14", 1, 2);
          plot(helmReg[0] + x, helmReg[1] + y + 2, shadeRgb(PAL.steelL, 0.8));
        }
      }
    };
    for (let x = 0; x < helmW; x += 1) {
      const u = (x + 0.5) / helmW,
        shade = 0.75 + 0.42 * (lit(u) * 0.5 + 0.5),
        front = Math.abs(u - 0.5);
      bands(x, shade);
      if (front < 0.21) {
        slit(x, front);
      }
      if (front > 0.035 && front < 0.15) {
        vents(x);
      }
    }
  };
  phColumns();
  const phProw = () => {
    for (let y = 42; y < helmH; y += 1) {
      if (y < 62 || y > 73) {
        plot(
          helmReg[0] + helmW / 2 - 1,
          helmReg[1] + y,
          shadeRgb(PAL.gold, 1.1),
          2,
          1
        );
      } // gold down the prow
    }
  };
  phProw();
  const phRivets = () => {
    for (let x = 6; x < helmW; x += 12) {
      plot(helmReg[0] + x, helmReg[1] + 120, PAL.goldD, 2, 2);
      plot(helmReg[0] + x, helmReg[1] + 120, PAL.goldL);
      plot(helmReg[0] + x + 6, helmReg[1] + 39, PAL.goldD, 2, 2);
    }
  };
  phRivets();
  const phScratch = () => {
    for (let i = 0; i < 24; i += 1) {
      const x = helmReg[0] + rnd() * helmW,
        y = helmReg[1] + rnd() * 110;
      for (let k = 0; k < 4; k += 1) {
        plot(x + k, y + k * 0.4, shadeRgb(PAL.steelL, 0.95));
      }
    }
  };
  phScratch();
  const phCrest = () => {
    // crest: gold with a darker edge; plume: red horsehair, deep at the root, brighter streaks, frayed tips
    const { crest } = PAGE_B;
    for (let y = 0; y < crest[3]; y += 1) {
      for (let x = 0; x < crest[2]; x += 1) {
        plot(
          crest[0] + x,
          crest[1] + y,
          shadeRgb(
            PAL.gold,
            (y < 3 ? 1.3 : 0.85 + 0.25 * Math.sin(x * 0.3)) * (y > 28 ? 0.6 : 1)
          )
        );
      }
    }
  };
  phCrest();
  const phPlume = () => {
    const { plume } = PAGE_B;
    for (let y = 0; y < plume[3]; y += 1) {
      for (let x = 0; x < plume[2]; x += 1) {
        const strand = Math.sin(x * 1.9) * 0.5 + Math.sin(x * 0.7 + 1) * 0.5,
          shade = 0.7 + 0.35 * strand + 0.15 * (y / plume[3]);
        plot(plume[0] + x, plume[1] + y, shadeRgb(PAL.plume, shade));
      }
    }
    for (let x = 0; x < plume[2]; x += 2) {
      const fray = 26 + Math.round(rnd() * 5);
      ctx.clearRect(plume[0] + x, plume[1] + fray, 2, plume[3] - fray);
    }
  };
  phPlume();
  const phEyes = () => {
    // the eyes: a glow in each half of a cell (left eye, right eye), six moods
    const { eyes } = PAGE_B;
    ctx.clearRect(eyes[0], eyes[1], 128, 96);
    const glow = (
      cx: number,
      cy: number,
      shape: (dx: number, dy: number) => number
    ) => {
      for (let dy = -6; dy <= 6; dy += 1) {
        for (let dx = -12; dx <= 12; dx += 1) {
          const dist = shape(dx, dy);
          if (dist > 1) {
            continue;
          }
          plot(cx + dx, cy + dy, glowCol(dist));
        }
      }
    };
    const moodShape = {
      neutral: () => (dx: number, dy: number) =>
        (dx / 9) ** 2 + (dy / 4.5) ** 2,
      blink: () => (dx: number, dy: number) => (dx / 9) ** 2 + (dy / 1.2) ** 2,
      determined: (inner: number) => (dx: number, dy: number) =>
        dy < -2 + inner * dx * 0.35 ? 2 : (dx / 9) ** 2 + (dy / 4.5) ** 2,
      surprised: () => (dx: number, dy: number) =>
        (dx / 7) ** 2 + (dy / 6) ** 2,
      joy: () => (dx: number, dy: number) => {
        const r = Math.hypot(dx * 0.7, dy);
        return joyMask(dy, r);
      },
      effort: (inner: number) => (dx: number, dy: number) =>
        Math.abs(Math.abs(dy) - (inner * dx + 6) * 0.45) < 1 && Math.abs(dx) < 8
          ? 0.5
          : 2,
    };
    (
      ["neutral", "blink", "determined", "surprised", "joy", "effort"] as const
    ).forEach((mood, i) => {
      const cellX = eyes[0] + (i % 2) * 64,
        cellY = eyes[1] + Math.floor(i / 2) * 32;
      for (const side of [-1, 1]) {
        const cx = cellX + 32 + side * 16,
          cy = cellY + 16,
          inner = -side; // the inner end points toward the ridge
        glow(cx, cy, moodShape[mood](inner));
      }
    });
    return { E: eyes };
  };
  const { E: eyes } = phEyes();
  const eyesImage = ctx.getImageData(eyes[0], eyes[1], 128, 96);
  ps1Texture(ctx, TEX_SIZE, 160, {
    colors: 96,
    mottle: 0.012,
    dither: 3,
    seed: 9,
  });
  ps1Texture(ctx, 128, 32, {
    colors: 24,
    mottle: 0,
    dither: 3,
    seed: 11,
    x0: 0,
    y0: 160,
  });
  ctx.putImageData(eyesImage, eyes[0], eyes[1]);
  return texFromCanvas(canvas, false);
}
