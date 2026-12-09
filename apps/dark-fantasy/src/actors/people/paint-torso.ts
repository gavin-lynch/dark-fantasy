// A person's torso on the page: the collar, the cloth with its folds and hem,
// and each outfit's own front (the trades' tunics and aprons, the
// wizard's robe and the guard's tabard).
import type { PersonPen } from "./paint-pen.ts";
import { mid, tone } from "./paint-pen.ts";
import { REGIONS } from "./atlas.ts";
import type { OutfitKind } from "../../content/outfits.ts";

function torsoCaseFisher(pen: PersonPen) {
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

function torsoCaseBaker(pen: PersonPen) {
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

function torsoCaseDigger(pen: PersonPen) {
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

function torsoCaseWizard(pen: PersonPen) {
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

function torsoCaseGuard(pen: PersonPen) {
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

const torsoByKind: Partial<Record<OutfitKind, (pen: PersonPen) => void>> = {
  fisher: torsoCaseFisher,
  baker: torsoCaseBaker,
  digger: torsoCaseDigger,
  wizard: torsoCaseWizard,
  guard: torsoCaseGuard,
};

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
}

export function torso(pen: PersonPen) {
  const { block, look, rand, wrap } = pen;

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
  return { tx: midX, ty: topY, T: topCol };
}

export function torsoPaint(pen: PersonPen) {
  const { look } = pen;

  torsoByKind[look.kind]?.(pen);
}
