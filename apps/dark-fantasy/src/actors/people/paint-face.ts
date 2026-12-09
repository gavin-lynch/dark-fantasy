// A person's head on the page: skin, eyes and brows, nose, mouth or mask,
// beard or stubble, ears and glasses; the hair cap and shell, and the hats.
import type { PersonPen } from "./paint-pen.ts";
import { mid, tone } from "./paint-pen.ts";
import { mixHex } from "@df/render/texture/paint.ts";
import { REGIONS } from "./atlas.ts";
import type { PersonLook } from "./looks.ts";

// how far down the head the hair runs at column x (side: 0 front .. 1 back)
function hairRowEnd(
  look: Pick<PersonLook, "hairStyle" | "fringe">,
  x: number,
  side: number,
  back: number
) {
  let rowEnd: number;
  if (side < 0.24) {
    if (look.hairStyle === "buzz") {
      rowEnd = 5;
    } else if (look.fringe) {
      rowEnd = 8 + (x % 4 === 0 ? 1 : 0);
    } else {
      rowEnd = 6;
    }
  } else if (side < 0.4) {
    rowEnd = look.hairStyle === "buzz" ? 6 : 11;
  } else {
    rowEnd = Math.round(11 + ((side - 0.4) / 0.6) * (back - 11));
  }
  return look.hairStyle === "buzz" ? Math.min(rowEnd, 8) : rowEnd;
}

// one eye and its brow (s: -1 left, 1 right)
export function paintEye(pen: PersonPen, side: number) {
  const { brow, faceX, lid, look, pixel, skin } = pen;

  const eyeX = side < 0 ? faceX - 7 : faceX + 3; // eye: 4 px wide
  pixel(eyeX - (side < 0 ? 1 : 0), 9, brow, 5, 1);
  pixel(eyeX + (side < 0 ? 0 : 1), 8, brow, 3, 1); // brow, thicker at the inside
  pixel(eyeX - 1, 11, lid, 6, 1); // upper lid line
  pixel(eyeX, 12, "#f2eee8", 4, 2);
  pixel(eyeX + 1, 12, look.iris, 2, 2);
  pixel(eyeX + (side < 0 ? 2 : 1), 12, "#08060a", 1, 2); // white, iris, pupil
  pixel(eyeX + (side < 0 ? 1 : 2), 12, "#ffffff"); // catchlight
  pixel(eyeX, 14, tone(skin, 0.86), 4, 1); // under-eye
  if (look.lashes) {
    pixel(eyeX + (side < 0 ? -1 : 4), 10, lid);
  }
}

export function paintMask(pen: PersonPen) {
  const { faceX, pixel } = pen;

  pixel(faceX - 9, 15, "#eef0f3", 19, 9);
  pixel(faceX - 8, 18, "#cdd1d8", 17, 1);
  pixel(faceX - 8, 21, "#cdd1d8", 17, 1);
  pixel(faceX - 9, 23, "#d8dce2", 19, 1);
  pixel(faceX - 15, 15, "#c8ccd2", 6, 1);
  pixel(faceX + 10, 15, "#c8ccd2", 6, 1); // ear loops
}

export function paintMouth(pen: PersonPen) {
  const { faceX, look, pixel, skin } = pen;

  const lip = look.lipstick ? "#c02838" : mixHex(skin, "#b04848", 0.35);
  pixel(faceX - 3, 20, tone(mixHex(skin, "#5a2020", 0.5), 0.9), 7, 1);
  pixel(faceX - 2, 21, lip, 5, 1); // mouth, lower lip
  pixel(faceX - 4, 20, tone(skin, 0.85));
  pixel(faceX + 4, 20, tone(skin, 0.85));
  pixel(faceX - 8, 16, mixHex(skin, "#ff7a7a", 0.15), 3, 2);
  pixel(faceX + 6, 16, mixHex(skin, "#ff7a7a", 0.15), 3, 2); // cheeks
  if (look.beard || look.moustache) {
    paintBeard(pen);
  }
  if (look.stubble) {
    paintStubble(pen);
  }
}

// a beard (round the chin and up the jaw) or a moustache
export function paintBeard(pen: PersonPen) {
  const { faceX, look, pixel } = pen;

  const beardCol = look.beardCol || look.hair;
  if (look.beard) {
    paintBeardFill(pen, beardCol);
  }
  for (let x = faceX - 5; x <= faceX + 5; x += 1) {
    pixel(
      x,
      19 - (Math.abs(x - faceX) > 3 ? 0 : 0),
      tone(beardCol, x % 2 ? 0.9 : 1.1)
    );
  }
  pixel(faceX - 5, 20, tone(beardCol, 0.85));
  pixel(faceX + 5, 20, tone(beardCol, 0.85));
}

export function paintBeardFill(pen: PersonPen, beardCol: string) {
  const { faceX, pixel } = pen;

  for (let y = 17; y < 25; y += 1) {
    for (let x = faceX - 9; x <= faceX + 9; x += 1) {
      if (beardGap(pen, x, y)) {
        continue;
      }
      pixel(x, y, tone(beardCol, (x + y) % 3 ? 1 : 0.8));
    }
  }
}

export function beardGap(pen: PersonPen, x: number, y: number) {
  const { faceX } = pen;
  return (
    (y >= 20 && y <= 21 && Math.abs(x - faceX) < 4) ||
    Math.abs(x - faceX) > 9 - Math.max(0, y - 22) * 2
  );
}

export function paintStubble(pen: PersonPen) {
  const { faceX, pixel, rand, skin } = pen;

  for (let i = 0; i < 40; i += 1) {
    const x = faceX - 8 + Math.trunc(rand() * 17),
      y = 19 + Math.trunc(rand() * 6);
    if (!(y >= 20 && y <= 21 && Math.abs(x - faceX) < 4)) {
      pixel(x, y, tone(skin, 0.72));
    }
  }
}

export function paintHairCap(pen: PersonPen) {
  const { look, pixel } = pen;

  let back = 24;
  if (look.hairStyle === "buzz") {
    back = 8;
  } else if (look.hairStyle === "short") {
    back = 18;
  }
  for (let x = 0; x < 64; x += 1) {
    const side = Math.abs((x + 0.5) / 64 - 0.5) * 2; // 0 front .. 1 back
    const rowEnd = hairRowEnd(look, x, side, back);
    const strand = [1, 0.84, 0.94, 0.9][x % 4];
    for (let y = 0; y < rowEnd; y += 1) {
      let shadeK = 1;
      if (y === 3 || y === 4) {
        shadeK = 1.45;
      } else if (y >= rowEnd - 1) {
        shadeK = 0.75;
      }
      pixel(x, y, tone(look.hair, strand * shadeK));
    }
  }
}

export function hatKettle(pen: PersonPen) {
  const { block, look } = pen;

  for (let x = 0; x < 16; x += 2) {
    block(REGIONS.hat[0] + x, REGIONS.hat[1] + 2, tone(look.hat, 1.25), 1, 9);
  }
  block(REGIONS.hat[0], REGIONS.hat[1] + 11, tone(look.hat, 0.6), 16, 1);
  for (let x = 1; x < 16; x += 3) {
    block(REGIONS.hat[0] + x, REGIONS.hat[1] + 12.5, "#d8dce8", 0.5, 0.5);
  }
  block(REGIONS.hat[0], REGIONS.hat[1] + 14, tone(look.hat, 1.3), 16, 1);
}

export function hatWizard(pen: PersonPen) {
  const { block } = pen;

  for (let i = 0; i < 14; i += 1) {
    const x = REGIONS.hat[0] + ((i * 7) % 15),
      y = REGIONS.hat[1] + ((i * 5) % 11);
    block(x, y, "#e8ecff", 1, 0.5);
    block(x + 0.25, y - 0.25, "#e8ecff", 0.5, 1);
  }
  block(REGIONS.hat[0], REGIONS.hat[1] + 13, "#e0b040", 16, 1.5);
  block(REGIONS.hat[0], REGIONS.hat[1] + 13, "#ffe090", 16, 0.5);
}

export function hatKnit(pen: PersonPen) {
  const { block, look } = pen;

  for (let x = 0; x < 16; x += 1) {
    block(
      REGIONS.hat[0] + x,
      REGIONS.hat[1],
      tone(look.hat, x % 2 ? 0.78 : 1.08),
      0.5,
      16
    );
  }
  block(REGIONS.hat[0], REGIONS.hat[1] + 11, tone(look.hat, 1.2), 16, 4);
  block(REGIONS.hat[0], REGIONS.hat[1] + 11, tone(look.hat, 0.7), 16, 0.5);
}

export function hatHelmet(pen: PersonPen) {
  const { block, look } = pen;

  block(REGIONS.hat[0] + 3.5, REGIONS.hat[1] + 8, "#1e2432", 9, 6);
  block(REGIONS.hat[0] + 4.5, REGIONS.hat[1] + 9, "#7aa8e0", 3, 1);
  block(REGIONS.hat[0], REGIONS.hat[1] + 3, "#f0f0f0", 16, 1);
  block(REGIONS.hat[0], REGIONS.hat[1] + 4, look.trim || "#d02a2a", 16, 0.5);
}

export function paintHatDetail(pen: PersonPen) {
  const { block, look } = pen;

  if (look.kettle) {
    hatKettle(pen);
  } else if (look.wizardHat) {
    hatWizard(pen);
  } else if (look.knit) {
    hatKnit(pen);
  } else if (look.helmet) {
    hatHelmet(pen);
  } else if (look.hatLogo) {
    block(mid(REGIONS.hat) - 2, REGIONS.hat[1] + 9, look.hatLogo, 4, 3);
  }
}

export function headBase(pen: PersonPen) {
  const { look, wrap } = pen;

  // ----- head: skin, face, hair (real-pixel coordinates; the face is centred on x = 32) -----
  wrap(REGIONS.head, look.skin, { top: 0.04, bot: 0.12, noise: 0.025 });
  const faceX = 32,
    { skin } = look,
    skD = tone(skin, 0.8),
    brow = tone(look.hair, 0.55),
    lid = "#1a1214";
  return { X: faceX, sk: skin, skD, brow, lid };
}

export function headFace(pen: PersonPen) {
  const { faceX, pixel, skD, skin } = pen;

  pixel(faceX - 1, 12, tone(skin, 1.08), 1, 4); // nose bridge highlight
  pixel(faceX + 1, 14, skD, 2, 3);
  pixel(faceX - 2, 16, tone(skin, 0.86), 1, 1); // nose side shadow
  pixel(faceX - 2, 17, tone(skin, 0.62));
  pixel(faceX + 2, 17, tone(skin, 0.62));
  pixel(faceX - 1, 17, tone(skin, 0.9), 3, 1); // nostrils
  for (const side of [-1, 1]) {
    paintEye(pen, side);
  }
}

export function headMouth(pen: PersonPen) {
  const { look } = pen;

  if (look.mask) {
    paintMask(pen);
  } else {
    paintMouth(pen);
  }
}

export function headEars(pen: PersonPen) {
  const { faceX, g, look, pixel, skD, skin } = pen;

  pixel(faceX - 6, 23, tone(skin, 0.88), 13, 1); // under the chin
  for (const earX of [16, 47]) {
    pixel(earX - 1, 11, skD, 2, 7);
    pixel(earX - (earX < 32 ? 0 : 1), 13, tone(skin, 0.66), 1, 3);
  } // ears
  if (look.glasses) {
    g.strokeStyle = "#141418";
    g.lineWidth = 0.5;
    for (const lensX of [faceX - 8, faceX + 2]) {
      g.strokeRect((lensX + 0.5) / 2, 10.25 / 2 + 0.125, 2.75, 2);
    }
    pixel(faceX - 2, 11, "#141418", 4, 1);
  }
}

export function hairPaint(pen: PersonPen) {
  const { faceX, look, pixel } = pen;

  // hair painted onto the head: crown, sides and back, with a sheen band and strands
  paintHairCap(pen);
  if (look.band) {
    pixel(0, 6, "#f2f2f0", 64, 3);
    pixel(faceX - 2, 6, "#c02020", 4, 3);
  }
}

export function hairShell(pen: PersonPen) {
  const { block, look, pixel, wrap } = pen;

  // hair shell (bob, long, tail, bun), hood, hats
  wrap(REGIONS.hair, look.hair, { top: 0.15, bot: 0.25, noise: 0.03 });
  for (let x = 0; x < 64; x += 1) {
    const sheen = [1, 0.82, 0.95, 0.88][x % 4];
    pixel(x, 104, tone(look.hair, sheen * 1.4), 1, 3);
    for (let y = 107; y < 128; y += 1) {
      if ((x + y) % 7 === 0) {
        pixel(x, y, tone(look.hair, 0.7));
      }
    }
  }
  if (look.hood) {
    const hoodCol = look.hoodCol || look.top;
    wrap(REGIONS.hair, hoodCol, { top: 0.1, bot: 0.3 });
    block(REGIONS.hair[0], REGIONS.hair[1] + 10, tone(hoodCol, 0.6), 32, 2);
    block(REGIONS.hair[0], REGIONS.hair[1], tone(hoodCol, 1.15), 32, 1);
  }
}

export function hat(pen: PersonPen) {
  const { look, wrap } = pen;

  wrap(REGIONS.hat, look.hat || "#1a1a1a", { top: 0.2, bot: 0.1 });
  paintHatDetail(pen);
}
