// A person's torso on the page: the collar, the cloth with its folds and hem, a
// button, and each outfit's own front (suits and ties, hoodies, trenches, the
// trades' aprons and the guard's tabard).
import type { PersonPen } from "./paint-pen.ts";
import { mid, tone } from "./paint-pen.ts";
import { REGIONS } from "./atlas.ts";

export function torsoCaseSuit(pen: PersonPen) {
  const { block, button, look, midX, pixel, topCol, topY } = pen;

  const { inner } = look;
  if (inner === undefined) {
    throw new Error(`paintPerson: outfit "${look.kind}" has no inner colour`);
  }
  for (let y = 0; y < 11; y += 1) {
    const w = Math.max(0, 5 - Math.floor(y / 2));
    block(midX - w, topY + y, inner, w * 2, 1);
  }
  if (look.kind === "suit") {
    suitTie(pen);
  } else {
    button(midX - 0.5, topY + 3);
    if (look.necklace) {
      for (let i = -2; i <= 2; i += 1) {
        pixel(midX * 2 + i * 2, (topY + 1.5) * 2 + Math.abs(i), "#e8d890");
      }
    }
  }
  suitLapelEdges(pen);
  block(midX - 0.25, topY + 11, tone(topCol, 0.55), 0.5, 12); // front edge
  button(midX - 1.5, topY + 14);
  button(midX - 1.5, topY + 18);
  block(midX - 10, topY + 16, tone(topCol, 0.6), 4, 0.5);
  block(midX + 6, topY + 16, tone(topCol, 0.6), 4, 0.5); // pocket flaps
  block(midX + 5, topY + 7, tone(topCol, 0.6), 3, 0.5);
  if (look.pocketSq) {
    block(midX + 5.5, topY + 6, look.pocketSq, 2, 1); // breast pocket
  }
}

export function torsoCaseHoodie(pen: PersonPen) {
  const { block, dash, look, midX, topCol, topY } = pen;

  block(midX - 5, topY + 13, tone(topCol, 0.86), 10, 7);
  dash(midX - 5, topY + 13, 10, tone(topCol, 1.25));
  block(midX - 5.5, topY + 13, tone(topCol, 0.62), 0.5, 7);
  block(midX + 5, topY + 13, tone(topCol, 0.62), 0.5, 7);
  for (const x of [midX - 2, midX + 1.5]) {
    block(x, topY + 1, "#ececec", 0.5, 6);
    block(x, topY + 7, "#9a9aa0", 0.5, 1);
  }
  for (let x = 0; x < 32; x += 1) {
    block(
      REGIONS.torso[0] + x,
      topY + 21,
      tone(topCol, x % 2 ? 0.7 : 0.85),
      1,
      2
    );
  }
  if (look.print) {
    block(midX - 4, topY + 5, look.print, 8, 1.5);
    block(midX - 3, topY + 7.5, look.print, 6, 1);
    block(midX - 4, topY + 9.5, tone(look.print, 0.7), 8, 0.5);
  }
}

export function torsoCaseTrench(pen: PersonPen) {
  const { block, button, midX, topCol, topY } = pen;

  block(midX - 4, topY, tone(topCol, 1.12), 4, 22);
  block(midX - 4.5, topY, tone(topCol, 0.6), 0.5, 22); // storm flap
  for (const y of [7, 11, 15]) {
    button(midX - 3, y + topY, "#2a1c12");
    button(midX + 2, y + topY, "#2a1c12");
  }
  block(REGIONS.torso[0], topY + 19, tone(topCol, 0.72), 32, 2);
  block(midX - 1, topY + 18.75, "#d8c070", 2, 2.5);
  block(midX - 0.5, topY + 19.25, tone(topCol, 0.72), 1, 1.5); // belt, buckle
  block(REGIONS.torso[0] + 6, topY, tone(topCol, 1.2), 4, 1);
  block(REGIONS.torso[0] + 22, topY, tone(topCol, 1.2), 4, 1); // epaulettes
}

export function torsoCasePuffer(pen: PersonPen) {
  const { block, look, midX, topCol, topY } = pen;

  for (let y = 3; y < 24; y += 4) {
    block(REGIONS.torso[0], topY + y, tone(topCol, 0.62), 32, 0.5);
    block(REGIONS.torso[0], topY + y - 1.5, tone(topCol, 1.18), 32, 0.5);
  }
  for (let y = 0; y < 24; y += 0.5) {
    block(midX - 0.25, topY + y, (y * 2) % 2 ? "#d0d0d8" : "#5a5a62", 0.5, 0.5); // zip teeth
  }
  block(
    midX + 4,
    topY + 5,
    look.kind === "rider" ? "#e8e8e8" : tone(topCol, 1.4),
    3,
    1.5
  );
  if (look.kind === "rider") {
    block(midX - 8, topY + 6, "#d02a2a", 3, 3);
    block(midX - 7.5, topY + 6.5, "#f0f0f0", 2, 0.5);
  }
}

export function torsoCaseSailor(pen: PersonPen) {
  const { block, midX, topCol, topY } = pen;

  block(REGIONS.torso[0], topY, "#1a2040", 32, 2);
  block(0, topY, "#1a2040", 7, 8);
  block(25, topY, "#1a2040", 7, 8);
  for (let y = 0; y < 8; y += 1) {
    block(midX - 6 + y * 0.7, topY + y, "#1a2040", 2, 1);
    block(midX + 4 - y * 0.7, topY + y, "#1a2040", 2, 1);
  }
  block(0, topY + 6.5, "#f0f0f6", 7, 0.5);
  block(25, topY + 6.5, "#f0f0f6", 7, 0.5);
  block(midX - 2.5, topY + 8, "#c81f30", 5, 2.5);
  block(midX - 1, topY + 10.5, "#c81f30", 2, 4);
  block(midX - 2, topY + 8, "#e84050", 2, 0.5);
  block(midX + 4, topY + 7, tone(topCol, 0.75), 3, 0.5);
}

export function torsoCaseGakuran(pen: PersonPen) {
  const { block, midX, pixel, topCol, topY } = pen;

  for (let y = 2; y < 22; y += 4) {
    block(midX - 0.75, topY + y, "#c8a040", 1.5, 1.5);
    pixel(midX * 2 - 1, (topY + y) * 2, "#fff0a0");
  }
  block(midX - 0.25, topY + 1, tone(topCol, 0.55), 0.5, 22);
}

export function torsoCaseCyber(pen: PersonPen) {
  const { block, look, midX, topCol, topY } = pen;

  block(midX - 6, topY, look.trim, 0.5, 24);
  block(midX + 5.5, topY, look.trim, 0.5, 24);
  block(REGIONS.torso[0], topY + 3, look.trim, 32, 0.5);
  block(midX - 0.25, topY + 2, "#9a9aa4", 0.5, 20);
  block(midX - 5, topY + 9, tone(look.trim, 0.55), 3, 3);
  block(midX - 4.5, topY + 9.5, look.trim, 2, 0.5);
  block(0, topY + 4, tone(look.trim, 0.7), 3, 0.5);
  block(29, topY + 4, tone(look.trim, 0.7), 3, 0.5);
  for (const y of [14, 17]) {
    block(midX + 2, topY + y, tone(topCol, 1.5), 3, 0.5);
  }
}

export function torsoCaseTee(pen: PersonPen) {
  const { block, look, midX, topCol, topY } = pen;

  block(midX - 3, topY, tone(look.skin, 0.95), 6, 1.5);
  block(midX - 3.5, topY + 1.5, tone(topCol, 0.7), 7, 0.5);
  if (look.print) {
    block(midX - 4, topY + 5, look.print, 8, 6);
    block(midX - 3, topY + 6, tone(topCol, 1), 6, 1);
    block(midX - 2, topY + 8, tone(topCol, 1), 4, 2);
    block(midX - 4, topY + 12, look.print, 8, 0.5);
  }
}

export function torsoCaseWorker(pen: PersonPen) {
  const { block, midX, topCol, topY } = pen;

  block(REGIONS.torso[0], topY + 9, "#eceff4", 32, 2);
  block(REGIONS.torso[0], topY + 16, "#eceff4", 32, 2);
  block(midX - 0.25, topY, "#3a3a3a", 0.5, 24);
  block(midX + 3, topY + 4, tone(topCol, 0.75), 4, 3);
  block(midX + 3, topY + 4, tone(topCol, 0.55), 4, 0.5);
}

export function torsoCaseHero(pen: PersonPen) {
  const { block, midX, pixel, topCol, topY } = pen;

  // zip-up jacket with a light chest band, a satchel strap across the chest, scarf ends and a badge
  block(REGIONS.torso[0], topY + 7, tone(topCol, 1.3), 32, 1.5);
  block(REGIONS.torso[0], topY + 8.5, tone(topCol, 0.75), 32, 0.5);
  for (let y = 0; y < 23; y += 0.5) {
    block(midX - 0.25, topY + y, (y * 2) % 2 ? "#e0e0e8" : "#7a7a84", 0.5, 0.5);
  }
  for (let i = 0; i < 22; i += 1) {
    block(midX - 9 + i * 0.85, topY + 1 + i, "#6a4022", 1.5, 1);
    block(midX - 9 + i * 0.85, topY + 1 + i, "#8a5a32", 0.5, 0.5);
  }
  block(midX - 1.5, topY + 10.5, "#e8c860", 2, 1.5);
  block(midX - 1, topY + 11, "#6a4022", 1, 0.5);
  block(midX - 6.5, topY, "#ef7a2a", 4, 8);
  block(midX - 6, topY + 8, "#c85a1a", 3, 2.5);
  block(midX - 6.5, topY + 2, "#ffa050", 4, 0.5);
  block(midX - 6.5, topY + 5, "#ffa050", 4, 0.5);
  block(midX + 4, topY + 4, "#f4d03a", 2.5, 2.5);
  pixel((midX + 4.5) * 2, (topY + 4.5) * 2, "#fff8c0");
  for (const x of [REGIONS.torso[0] + 2, REGIONS.torso[0] + 28]) {
    block(x, topY + 2, tone(topCol, 0.7), 2, 20);
  }
}

export function torsoCaseFisher(pen: PersonPen) {
  const { block, midX, topCol, topY } = pen;

  // a wool tunic: knit rows, a laced neck, a rope belt, a patch
  for (let y = 2; y < 24; y += 2.5) {
    block(REGIONS.torso[0], topY + y, tone(topCol, 0.88), 32, 0.5);
  }
  block(midX - 0.75, topY, "#2a1e14", 1.5, 6);
  for (let y = 1; y < 6; y += 1.5) {
    block(midX - 1.75, topY + y, "#c8a870", 3.5, 0.5);
  }
  block(REGIONS.torso[0], topY + 19, "#c8a870", 32, 1.2);
  block(REGIONS.torso[0], topY + 19, "#e0c890", 32, 0.4);
  block(midX + 3, topY + 19, "#c8a870", 1, 4);
  block(midX - 10, topY + 10, tone(topCol, 1.22), 4, 4);
  for (let i = 0; i < 4; i += 1) {
    block(midX - 10 + i, topY + 9.75, "#2a1e14", 0.5, 0.5);
    block(midX - 10 + i, topY + 13.75, "#2a1e14", 0.5, 0.5);
  }
}

export function torsoCaseBaker(pen: PersonPen) {
  const { block, midX, pixel, rand, topY } = pen;

  // a laced bodice over the chemise, a floury apron
  const bod = "#7a2230";
  block(REGIONS.torso[0], topY + 7, bod, 32, 17);
  block(REGIONS.torso[0], topY + 7, tone(bod, 1.35), 32, 0.5);
  block(midX - 2.5, topY + 8, tone(bod, 0.55), 0.5, 15);
  block(midX + 2, topY + 8, tone(bod, 0.55), 0.5, 15);
  for (let y = 9; y < 22; y += 2.5) {
    block(midX - 2, topY + y, "#f0dca0", 4, 0.5);
    block(midX - 2, topY + y + 1.25, "#f0dca0", 0.5, 0.5);
    block(midX + 1.5, topY + y + 1.25, "#f0dca0", 0.5, 0.5);
  }
  block(midX - 6, topY + 16, "#f2ead8", 12, 8);
  block(midX - 6, topY + 16, "#d8ccb4", 12, 0.5);
  for (let i = 0; i < 10; i += 1) {
    pixel(
      (midX - 5 + rand() * 10) * 2,
      (topY + 17 + rand() * 6) * 2,
      "#ffffff"
    );
  }
}

export function torsoCaseDigger(pen: PersonPen) {
  const { block, midX, rand, topCol, topY } = pen;

  // a patched tunic, a mud-caked leather apron
  const lea = "#3e2a1c";
  block(REGIONS.torso[0] + 3, topY + 9, tone(topCol, 1.25), 4, 4);
  block(REGIONS.torso[0] + 25, topY + 13, tone(topCol, 0.8), 4, 4);
  for (const [x0, y0] of [
    [REGIONS.torso[0] + 3, topY + 9],
    [REGIONS.torso[0] + 25, topY + 13],
  ]) {
    for (let i = 0; i < 4; i += 1) {
      block(x0 + i, y0 - 0.25, "#1e160e", 0.5, 0.5);
      block(x0 + i, y0 + 3.75, "#1e160e", 0.5, 0.5);
    }
  }
  block(midX - 6, topY, lea, 1, 7);
  block(midX + 5, topY, lea, 1, 7);
  block(midX - 7, topY + 7, lea, 14, 17);
  block(midX - 7, topY + 7, "#5a3e28", 14, 0.5);
  for (let i = 0; i < 14; i += 1) {
    block(midX - 6 + rand() * 12, topY + 14 + rand() * 9, "#6a4a30", 1, 0.5);
  }
  block(REGIONS.torso[0], topY + 18, "#2a1e14", 32, 1);
}

export function torsoCaseWizard(pen: PersonPen) {
  const { block, midX, topY } = pen;

  // a robe of night: silver stars, gold down the front, a rope belt
  for (let i = 0; i < 22; i += 1) {
    const x = REGIONS.torso[0] + ((i * 11) % 31),
      y = topY + ((i * 7) % 23);
    block(x, y, "#e8ecff", 0.5, 0.5);
    if (i % 3 === 0) {
      block(x - 0.5, y, "#b8c0ff", 1.5, 0.5);
      block(x, y - 0.5, "#b8c0ff", 0.5, 1.5);
    }
  }
  block(midX - 1.5, topY, "#e0b040", 3, 24);
  block(midX - 1.5, topY, "#ffe090", 0.5, 24);
  block(midX + 1, topY, "#8a6018", 0.5, 24);
  block(REGIONS.torso[0], topY + 18, "#c8a048", 32, 1.2);
  block(midX + 2, topY + 18, "#c8a048", 1, 5);
  block(midX + 1.5, topY + 22.5, "#e0c070", 2, 1);
}

export function torsoCaseGuard(pen: PersonPen) {
  const { block, midX, topY } = pen;

  // mail under a crimson tabard with the town's gold bell
  const mail = "#8a8e9a",
    gold = "#e0b040";
  for (const [x0, w] of [
    [REGIONS.torso[0], 8],
    [REGIONS.torso[0] + 24, 8],
  ]) {
    block(x0, topY, mail, w, 24);
    for (let y = 0; y < 24; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if ((x + y) % 2 === 0) {
          block(x0 + x, topY + y, "#5a5e6a", 0.5, 0.5);
        }
      }
    }
  }
  block(REGIONS.torso[0] + 8, topY, gold, 0.5, 24);
  block(REGIONS.torso[0] + 23.5, topY, gold, 0.5, 24);
  block(midX - 0.5, topY + 5.5, gold, 1, 1);
  for (const [y, halfWidth] of [
    [6.5, 1],
    [7.5, 1.5],
    [8.5, 1.5],
    [9.5, 2],
    [10.5, 2.5],
  ]) {
    block(midX - halfWidth, topY + y, "#e8eaf4", halfWidth * 2, 1);
    block(midX + halfWidth - 0.5, topY + y, "#a8acbc", 0.5, 1);
  }
  block(midX - 3.5, topY + 11.5, gold, 7, 1);
  block(midX - 0.5, topY + 12.5, "#c8c8d0", 1, 1); // the bell of Hollowmere
  block(REGIONS.torso[0], topY + 19, "#3a2618", 32, 1.5);
  block(midX - 1, topY + 18.75, gold, 2, 2);
  block(midX - 0.5, topY + 19.25, "#3a2618", 1, 1);
}

export function torsoCaseCook(pen: PersonPen) {
  const { block, button, midX, topY } = pen;

  for (const y of [5, 10, 15]) {
    button(midX - 4, topY + y, "#8a8a8a");
    button(midX + 3, topY + y, "#8a8a8a");
  }
  block(midX - 5, topY, "#d8d8d4", 3, 18);
  block(REGIONS.torso[0], topY + 17, "#1a2a6a", 32, 7);
  block(REGIONS.torso[0], topY + 17, "#2a3a8a", 32, 0.5); // apron
}

export const torsoByKind: Record<string, (pen: PersonPen) => void> = {
  suit: torsoCaseSuit,
  officeLady: torsoCaseSuit,
  hoodie: torsoCaseHoodie,
  trench: torsoCaseTrench,
  puffer: torsoCasePuffer,
  rider: torsoCasePuffer,
  sailor: torsoCaseSailor,
  gakuran: torsoCaseGakuran,
  cyber: torsoCaseCyber,
  tee: torsoCaseTee,
  worker: torsoCaseWorker,
  hero: torsoCaseHero,
  fisher: torsoCaseFisher,
  baker: torsoCaseBaker,
  digger: torsoCaseDigger,
  wizard: torsoCaseWizard,
  guard: torsoCaseGuard,
  cook: torsoCaseCook,
};

export function suitTie(pen: PersonPen) {
  const { block, look, midX, topY } = pen;

  for (let y = 1; y < 14; y += 1) {
    let w = 2;
    if (y > 11) {
      w = 1.5;
    }
    block(
      midX - w / 2,
      topY + y,
      y < 2 ? tone(look.tie, 0.75) : look.tie,
      w,
      1
    );
    if (y > 2 && y % 2 === 0) {
      block(midX - w / 2, topY + y, look.tie2, w, 0.5);
    }
  }
  block(midX - 0.5, topY + 13.5, tone(look.tie, 0.7), 1, 1);
}

export function suitLapelEdges(pen: PersonPen) {
  const { block, midX, topCol, topY } = pen;

  for (let y = 0; y < 11; y += 1) {
    const w = Math.max(0, 5 - Math.floor(y / 2));
    block(midX - w - 1, topY + y, tone(topCol, 1.25), 0.5, 1);
    block(midX + w + 0.5, topY + y, tone(topCol, 1.25), 0.5, 1);
    block(midX - w - 1.5, topY + y, tone(topCol, 0.62), 0.5, 1);
    block(midX + w + 1, topY + y, tone(topCol, 0.62), 0.5, 1);
  }
}

export function collar(pen: PersonPen) {
  const { block, look, wrap } = pen;

  // ----- collar (shirt collar, standing collar, or a hood lying on the back) -----
  wrap(REGIONS.collar, look.collarCol || look.top, { top: 0.15, bot: 0.15 });
  block(
    REGIONS.collar[0],
    REGIONS.collar[1] + 7,
    tone(look.collarCol || look.top, 0.6),
    32,
    1
  );
  if (look.kind === "gakuran") {
    block(REGIONS.collar[0], REGIONS.collar[1], "#f0f0f0", 32, 0.5);
  }
  if (look.kind === "cyber") {
    block(REGIONS.collar[0], REGIONS.collar[1] + 1, look.trim, 32, 0.5);
  }
  if (look.kind === "hoodie") {
    block(REGIONS.collar[0], REGIONS.collar[1], tone(look.top, 0.55), 32, 3);
  }
}

export function torso(pen: PersonPen) {
  const { block, look, pixel, rand, wrap } = pen;

  // ----- torso -----
  wrap(REGIONS.torso, look.top);
  const midX = mid(REGIONS.torso);
  const [, topY] = REGIONS.torso;
  const topCol = look.top;
  for (let i = 0; i < 5; i += 1) {
    const x = REGIONS.torso[0] + 2 + rand() * 28,
      y = topY + 4 + rand() * 16;
    block(x, y, tone(topCol, 0.78), 0.5, 1.5);
    block(x + 0.5, y + 1.5, tone(topCol, 0.85), 0.5, 1);
  } // folds
  block(REGIONS.torso[0], topY + 23, tone(topCol, 0.6), 32, 1); // hem
  const button = (x: number, y: number, color = "#141016") => {
    block(x, y, color, 1, 1);
    pixel(x * 2, y * 2, "#c8c8d0");
  };
  return { tx: midX, ty: topY, T: topCol, button };
}

export function torsoPaint(pen: PersonPen) {
  const { look } = pen;

  torsoByKind[look.kind]?.(pen);
}
