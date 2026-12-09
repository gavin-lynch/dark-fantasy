// A person's lower half and arms on the page: hips (trousers, skirt, coat
// tails, gown, the guard's skirts), sleeves, forearms and hands, legs and
// shoes, and the bag.
import type { PersonPen } from "./paint-pen.ts";
import { mid, tone } from "./paint-pen.ts";
import { REGIONS } from "./atlas.ts";

export function hipsGown(pen: PersonPen) {
  const { block, hipsY, look, midX, pixel, rand, wrap } = pen;

  wrap(REGIONS.hips, look.bottom);
  for (let x = 0; x < 32; x += 2) {
    block(REGIONS.hips[0] + x, hipsY + 1, tone(look.bottom, 1.15), 1, 11);
    block(REGIONS.hips[0] + x + 1, hipsY + 1, tone(look.bottom, 0.8), 0.5, 11);
  }
  block(REGIONS.hips[0], hipsY, tone(look.bottom, 0.6), 32, 1);
  block(REGIONS.hips[0], hipsY + 11, tone(look.bottom, 0.6), 32, 1);
  if (look.kind === "wizard") {
    for (let i = 0; i < 20; i += 1) {
      const x = REGIONS.hips[0] + ((i * 13) % 31),
        y = hipsY + 1 + ((i * 5) % 9);
      block(x, y, "#e8ecff", 0.5, 0.5);
    }
    block(REGIONS.hips[0], hipsY + 10.5, "#e0b040", 32, 1.5);
    block(midX - 1.5, hipsY, "#e0b040", 3, 12);
  }
  if (look.kind === "baker") {
    block(midX - 6, hipsY, "#f2ead8", 12, 10);
    block(midX - 6, hipsY + 9.5, "#d8ccb4", 12, 0.5);
    block(REGIONS.hips[0], hipsY, "#f2ead8", 32, 0.75);
    for (let i = 0; i < 12; i += 1) {
      pixel(
        (midX - 5 + rand() * 10) * 2,
        (hipsY + 1 + rand() * 8) * 2,
        "#ffffff"
      );
    }
  }
}

export function hipsGuard(pen: PersonPen) {
  const { block, hipsY, midX, topCol, wrap } = pen;

  wrap(REGIONS.hips, "#8a8e9a");
  for (let y = 0; y < 12; y += 1) {
    for (let x = 0; x < 32; x += 1) {
      if ((x + y) % 2 === 0) {
        block(REGIONS.hips[0] + x, hipsY + y, "#5a5e6a", 0.5, 0.5);
      }
    }
  }
  for (const [x0, w] of [
    [midX - 6, 12],
    [REGIONS.hips[0], 5],
    [REGIONS.hips[0] + 27, 5],
  ]) {
    block(x0, hipsY, topCol, w, 12);
    block(x0, hipsY + 11.5, "#e0b040", w, 0.5);
  }
  block(midX - 6, hipsY, "#e0b040", 0.5, 12);
  block(midX + 5.5, hipsY, "#e0b040", 0.5, 12);
}

export function hipsCoat(pen: PersonPen) {
  const { block, hipsY, midX, topCol, wrap } = pen;

  wrap(REGIONS.hips, topCol);
  block(midX - 4, hipsY, tone(topCol, 1.12), 4, 12);
  block(midX - 4.5, hipsY, tone(topCol, 0.55), 0.5, 12);
  block(REGIONS.hips[0], hipsY, tone(topCol, 0.5), 0.5, 12);
  block(REGIONS.hips[0] + 31.5, hipsY, tone(topCol, 0.5), 0.5, 12);
}

export function hipsSkirt(pen: PersonPen) {
  const { block, hipsY, look, wrap } = pen;

  wrap(REGIONS.hips, look.bottom);
  for (let x = 0; x < 32; x += 2) {
    block(REGIONS.hips[0] + x, hipsY + 2, tone(look.bottom, 1.15), 1, 10);
    block(REGIONS.hips[0] + x + 1, hipsY + 2, tone(look.bottom, 0.78), 0.5, 10);
  }
  if (look.kind === "sailor") {
    block(REGIONS.hips[0], hipsY, "#1a2040", 32, 2);
  } else {
    block(REGIONS.hips[0], hipsY, tone(look.bottom, 0.7), 32, 1);
  }
}

export function hipsTrousers(pen: PersonPen) {
  const { block, hipsY, look, midX, wrap } = pen;

  wrap(REGIONS.hips, look.bottom);
  block(REGIONS.hips[0], hipsY, "#16141a", 32, 1.5);
  block(midX - 1.25, hipsY - 0.25, "#b8b8c0", 2.5, 2);
  block(midX - 0.75, hipsY + 0.25, "#16141a", 1.5, 1);
  block(midX - 0.25, hipsY + 2, tone(look.bottom, 0.6), 0.5, 9);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i += 1) {
      block(
        midX + side * (7 + i * 0.7),
        hipsY + 2 + i,
        tone(look.bottom, 0.65),
        0.5,
        0.5
      ); // pocket curves
    }
  }
}

export function forearmDetail(pen: PersonPen) {
  const { block, foreX, foreY, look, topCol } = pen;

  for (let i = 0; i < 3; i += 1) {
    block(
      foreX + 5 + i * 2,
      foreY + 0.5 + i * 0.5,
      tone(topCol, 0.72),
      1.5,
      0.5
    ); // elbow creases
  }
  block(foreX, foreY + 11, tone(topCol, 0.62), 16, 1);
  block(foreX + 6, foreY + 11.25, "#c8c8d0", 0.5, 0.5);
  if (
    look.kind === "suit" ||
    look.kind === "officeLady" ||
    look.kind === "gakuran"
  ) {
    block(foreX, foreY + 12, "#ececf0", 16, 1);
  }
  if (look.kind === "hoodie" || look.kind === "puffer") {
    for (let x = 0; x < 16; x += 1) {
      block(foreX + x, foreY + 11, tone(topCol, x % 2 ? 0.6 : 0.8), 1, 1.5);
    }
  }
  if (look.kind === "cyber") {
    block(foreX, foreY + 10, look.trim, 16, 0.5);
  }
}

export function mailSleeves(pen: PersonPen) {
  const { block } = pen;

  for (const reg of [REGIONS.upper, REGIONS.fore]) {
    const rows = reg === REGIONS.fore ? 12 : reg[3];
    block(reg[0], reg[1], "#8a8e9a", 16, rows);
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        if ((x + y) % 2 === 0) {
          block(reg[0] + x, reg[1] + y, "#5a5e6a", 0.5, 0.5);
        }
      }
    }
  }
}

export function hipsBase() {
  // ----- hips: belt and trousers, pleated skirt, or the coat's tails -----
  const [, hipsY] = REGIONS.hips;
  return { hy: hipsY };
}

export function hips(pen: PersonPen) {
  const { block, hipsY, look, midX, rand, topCol } = pen;

  if (look.hips === "gown") {
    hipsGown(pen);
  } else if (look.kind === "guard") {
    hipsGuard(pen);
  } else if (look.hips === "coat") {
    hipsCoat(pen);
  } else if (look.hips === "skirt") {
    hipsSkirt(pen);
  } else {
    hipsTrousers(pen);
  }
  if (look.kind === "digger") {
    block(midX - 7, hipsY, "#3e2a1c", 14, 11);
    for (let i = 0; i < 10; i += 1) {
      block(midX - 6 + rand() * 12, hipsY + 4 + rand() * 7, "#6a4a30", 1, 0.5);
    }
  }
  if (look.kind === "fisher") {
    block(REGIONS.hips[0], hipsY, tone(topCol, 0.75), 32, 0.5);
  }
  if (look.kind === "cook") {
    block(REGIONS.hips[0], hipsY, "#1a2a6a", 32, 12);
    block(REGIONS.hips[0] + 4, hipsY, "#ececec", 0.5, 6);
  }
}

export function arms(pen: PersonPen) {
  const { block, look, topCol, wrap } = pen;

  // ----- arms: sleeve, elbow folds, cuff, hand with fingers -----
  const sleeve = look.short ? look.skin : topCol;
  wrap(REGIONS.upper, sleeve);
  wrap(REGIONS.fore, sleeve);
  if (look.short) {
    block(REGIONS.upper[0], REGIONS.upper[1], topCol, 16, 5);
    block(
      REGIONS.upper[0],
      REGIONS.upper[1] + 4.5,
      tone(topCol, 0.65),
      16,
      0.5
    );
  }
  const [foreX, foreY] = REGIONS.fore;
  return { fx0: foreX, fy: foreY };
}

export function forearm(pen: PersonPen) {
  const { look } = pen;

  if (!look.short) {
    forearmDetail(pen);
  }
}

export function hands(pen: PersonPen) {
  const { block, foreX, foreY, look, pixel } = pen;

  if (look.watch) {
    block(foreX + 4, foreY + 10, "#1a1a1e", 8, 1);
    block(foreX + 7, foreY + 10, "#c8c8d0", 2, 1);
  }
  block(foreX, foreY + 13, look.skin, 16, 5);
  for (let x = 0; x < 32; x += 3) {
    pixel(foreX * 2 + x, (foreY + 15.5) * 2, tone(look.skin, 0.72), 1, 5); // fingers
  }
  pixel(foreX * 2, (foreY + 14.5) * 2, tone(look.skin, 1.08), 32, 1); // knuckles
  if (look.gloves) {
    block(foreX, foreY + 12, "#1a1a1a", 16, 6);
  }
  if (look.mail) {
    mailSleeves(pen);
  }
  if (look.mail) {
    block(foreX, foreY + 11, "#4a3020", 16, 7);
    block(foreX, foreY + 11, "#6a4a30", 16, 0.5);
  }
}

export function armsKind(pen: PersonPen) {
  const { block, foreX, foreY, look, topCol } = pen;

  if (look.kind === "baker") {
    block(foreX, foreY + 3, look.skin, 16, 10);
    block(foreX, foreY + 2, tone(topCol, 0.85), 16, 1.5);
  }
  if (look.kind === "wizard") {
    block(foreX, foreY + 9.5, "#e0b040", 16, 2);
    block(foreX, foreY + 9.5, "#ffe090", 16, 0.5);
  }
  if (look.kind === "worker") {
    block(REGIONS.upper[0], REGIONS.upper[1], topCol, 16, 3);
  }
}

export function legs(pen: PersonPen) {
  const { block, look, pixel, wrap } = pen;

  // ----- legs: trouser crease, knee folds, hem; socks or tights; shoes with soles and laces -----
  let legCol = look.bottom;
  if (look.legs === "tights") {
    legCol = look.tights;
  } else if (look.legs === "socks") {
    legCol = look.skin;
  }
  wrap(REGIONS.thigh, legCol);
  wrap(REGIONS.shin, legCol);
  const legMidX = mid(REGIONS.thigh);
  if (look.legs === "socks") {
    block(REGIONS.shin[0], REGIONS.shin[1] + 3, "#f0f0ec", 16, 10);
    block(REGIONS.shin[0], REGIONS.shin[1] + 3, "#d8d8d4", 16, 0.5);
  }
  if (!look.legs) {
    block(legMidX - 0.25, REGIONS.thigh[1] + 1, tone(legCol, 1.2), 0.5, 13);
    block(legMidX - 0.25, REGIONS.shin[1], tone(legCol, 1.2), 0.5, 12); // crease
    for (let i = 0; i < 3; i += 1) {
      block(
        legMidX - 3 + i * 2,
        REGIONS.shin[1] + 0.5 + (i % 2) * 0.5,
        tone(legCol, 0.72),
        1.5,
        0.5
      ); // knee folds
    }
    block(REGIONS.shin[0], REGIONS.shin[1] + 12, tone(legCol, 0.65), 16, 1); // hem
  }
  const shoeY = REGIONS.shin[1] + 13,
    { shoe } = look;
  block(REGIONS.shin[0], shoeY, shoe, 16, 5);
  block(REGIONS.shin[0], shoeY, tone(shoe, 1.35), 16, 0.5);
  block(REGIONS.shin[0] + 6, shoeY + 2.5, tone(shoe, 1.5), 4, 1); // toe cap shine
  if (look.sneaker) {
    block(REGIONS.shin[0], shoeY + 3.5, "#f4f4f0", 16, 1.5);
    block(REGIONS.shin[0], shoeY + 4.5, "#b8b8b4", 16, 0.5);
    for (let i = 0; i < 3; i += 1) {
      pixel(
        REGIONS.shin[0] * 2 + 13,
        (shoeY + 0.5) * 2 + i * 2,
        "#f0f0f0",
        6,
        1
      );
    } // laces
    block(REGIONS.shin[0] + 2, shoeY + 2, look.swoosh, 3, 0.5);
    block(REGIONS.shin[0] + 11, shoeY + 2, look.swoosh, 3, 0.5);
  } else {
    block(REGIONS.shin[0], shoeY + 4.5, "#0e0c0c", 16, 0.5);
  }
}

export function bagPatch(pen: PersonPen) {
  const { block, look, wrap } = pen;

  // ----- bag -----
  const bag = look.bag || "#2a2a2a";
  wrap(REGIONS.bag, bag, { top: 0.2, bot: 0.2 });
  block(REGIONS.bag[0] + 2, REGIONS.bag[1] + 2, tone(bag, 0.6), 12, 0.5);
  block(REGIONS.bag[0] + 7, REGIONS.bag[1] + 2, "#c8c8d0", 2, 1.5);
  if (look.bagLogo) {
    block(REGIONS.bag[0] + 5, REGIONS.bag[1] + 7, look.bagLogo, 6, 4);
  }
}
