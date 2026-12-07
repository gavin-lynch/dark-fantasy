// A person's page: the painter that draws face, hair, clothes and shoes on one
// 128 px canvas (shading painted in), each named villager's page and the umbrella canopies, all
// registered for the bake.
import * as THREE from "three";
import type { Rng } from "@df/core/math/random.ts";
import { canvasTex } from "@df/render/texture/canvas.ts";
import { mat } from "@df/render/material/material.ts";
import { defineSprite, spriteTex } from "@df/render/texture/textures.ts";
import { mixHex, shadeHex } from "@df/render/texture/paint.ts";
import { VILLAGERS } from "../../content/villagers.ts";
import { REGIONS, TEX } from "./atlas.ts";
import type { PersonLook } from "./looks.ts";
import { deriveLook } from "./looks.ts";

/** How a painted region is lit in the shading pass: brighter at the top, darker at the bottom, cloth grain. */
interface RegionShade {
  top: number;
  bot: number;
  noise: number;
}

// paint a person's texture: laid out in 64 units, drawn at 2x so faces and seams get real pixels.
// Bold, readable shapes (big eyes, striped ties, clear buttons) rather than fine noise.
export function paint(look: PersonLook, rand: Rng) {
  return canvasTex(TEX, TEX, (g) => paintPerson(g, look, rand));
}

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

function paintPerson(g: CanvasRenderingContext2D, look: PersonLook, rand: Rng) {
  g.scale(2, 2);
  const block = (x: number, y: number, color: string, w = 1, h = 1) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const pixel = (x: number, y: number, color: string, w = 1, h = 1) =>
    block(x / 2, y / 2, color, w / 2, h / 2); // one real pixel
  const MAJOR = new Set<number[]>(Object.values(REGIONS)),
    shadeRegs = new Map<number[], RegionShade>();
  // flat fill now; the cylinder light (front bright, back dark) is applied at the end, once per region
  const wrap = (
    reg: number[],
    col: string,
    { top = 0.08, bot = 0.1, noise = 0.05 } = {}
  ) => {
    block(reg[0], reg[1], col, reg[2], reg[3]);
    if (MAJOR.has(reg)) {
      shadeRegs.set(reg, { top, bot, noise });
    }
  };
  const mid = (reg: number[]) => reg[0] + reg[2] / 2;
  const tone = (c: string, k: number) => shadeHex(c, k);
  const dash = (x: number, y: number, w: number, color: string) => {
    for (let i = 0; i < w * 2; i += 2) {
      pixel(x * 2 + i, y * 2, color);
    }
  };

  const torsoCaseSuit = () => {
    const { inner } = look;
    if (inner === undefined) {
      throw new Error(`paintPerson: outfit "${look.kind}" has no inner colour`);
    }
    for (let y = 0; y < 11; y += 1) {
      const w = Math.max(0, 5 - Math.floor(y / 2));
      block(midX - w, topY + y, inner, w * 2, 1);
    }
    if (look.kind === "suit") {
      suitTie();
    } else {
      button(midX - 0.5, topY + 3);
      if (look.necklace) {
        for (let i = -2; i <= 2; i += 1) {
          pixel(midX * 2 + i * 2, (topY + 1.5) * 2 + Math.abs(i), "#e8d890");
        }
      }
    }
    suitLapelEdges();
    block(midX - 0.25, topY + 11, tone(topCol, 0.55), 0.5, 12); // front edge
    button(midX - 1.5, topY + 14);
    button(midX - 1.5, topY + 18);
    block(midX - 10, topY + 16, tone(topCol, 0.6), 4, 0.5);
    block(midX + 6, topY + 16, tone(topCol, 0.6), 4, 0.5); // pocket flaps
    block(midX + 5, topY + 7, tone(topCol, 0.6), 3, 0.5);
    if (look.pocketSq) {
      block(midX + 5.5, topY + 6, look.pocketSq, 2, 1); // breast pocket
    }
  };
  const torsoCaseHoodie = () => {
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
  };
  const torsoCaseTrench = () => {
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
  };
  const torsoCasePuffer = () => {
    for (let y = 3; y < 24; y += 4) {
      block(REGIONS.torso[0], topY + y, tone(topCol, 0.62), 32, 0.5);
      block(REGIONS.torso[0], topY + y - 1.5, tone(topCol, 1.18), 32, 0.5);
    }
    for (let y = 0; y < 24; y += 0.5) {
      block(
        midX - 0.25,
        topY + y,
        (y * 2) % 2 ? "#d0d0d8" : "#5a5a62",
        0.5,
        0.5
      ); // zip teeth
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
  };
  const torsoCaseSailor = () => {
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
  };
  const torsoCaseGakuran = () => {
    for (let y = 2; y < 22; y += 4) {
      block(midX - 0.75, topY + y, "#c8a040", 1.5, 1.5);
      pixel(midX * 2 - 1, (topY + y) * 2, "#fff0a0");
    }
    block(midX - 0.25, topY + 1, tone(topCol, 0.55), 0.5, 22);
  };
  const torsoCaseCyber = () => {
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
  };
  const torsoCaseTee = () => {
    block(midX - 3, topY, tone(look.skin, 0.95), 6, 1.5);
    block(midX - 3.5, topY + 1.5, tone(topCol, 0.7), 7, 0.5);
    if (look.print) {
      block(midX - 4, topY + 5, look.print, 8, 6);
      block(midX - 3, topY + 6, tone(topCol, 1), 6, 1);
      block(midX - 2, topY + 8, tone(topCol, 1), 4, 2);
      block(midX - 4, topY + 12, look.print, 8, 0.5);
    }
  };
  const torsoCaseWorker = () => {
    block(REGIONS.torso[0], topY + 9, "#eceff4", 32, 2);
    block(REGIONS.torso[0], topY + 16, "#eceff4", 32, 2);
    block(midX - 0.25, topY, "#3a3a3a", 0.5, 24);
    block(midX + 3, topY + 4, tone(topCol, 0.75), 4, 3);
    block(midX + 3, topY + 4, tone(topCol, 0.55), 4, 0.5);
  };
  const torsoCaseHero = () => {
    // zip-up jacket with a light chest band, a satchel strap across the chest, scarf ends and a badge
    block(REGIONS.torso[0], topY + 7, tone(topCol, 1.3), 32, 1.5);
    block(REGIONS.torso[0], topY + 8.5, tone(topCol, 0.75), 32, 0.5);
    for (let y = 0; y < 23; y += 0.5) {
      block(
        midX - 0.25,
        topY + y,
        (y * 2) % 2 ? "#e0e0e8" : "#7a7a84",
        0.5,
        0.5
      );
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
  };
  const torsoCaseFisher = () => {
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
  };
  const torsoCaseBaker = () => {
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
  };
  const torsoCaseDigger = () => {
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
  };
  const torsoCaseWizard = () => {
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
  };
  const torsoCaseGuard = () => {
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
  };
  const torsoCaseCook = () => {
    for (const y of [5, 10, 15]) {
      button(midX - 4, topY + y, "#8a8a8a");
      button(midX + 3, topY + y, "#8a8a8a");
    }
    block(midX - 5, topY, "#d8d8d4", 3, 18);
    block(REGIONS.torso[0], topY + 17, "#1a2a6a", 32, 7);
    block(REGIONS.torso[0], topY + 17, "#2a3a8a", 32, 0.5); // apron
  };
  const torsoByKind: Record<string, () => void> = {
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
  // one eye and its brow (s: -1 left, 1 right)
  const paintEye = (side: number) => {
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
  };
  const paintMask = () => {
    pixel(faceX - 9, 15, "#eef0f3", 19, 9);
    pixel(faceX - 8, 18, "#cdd1d8", 17, 1);
    pixel(faceX - 8, 21, "#cdd1d8", 17, 1);
    pixel(faceX - 9, 23, "#d8dce2", 19, 1);
    pixel(faceX - 15, 15, "#c8ccd2", 6, 1);
    pixel(faceX + 10, 15, "#c8ccd2", 6, 1); // ear loops
  };
  const paintMouth = () => {
    const lip = look.lipstick ? "#c02838" : mixHex(skin, "#b04848", 0.35);
    pixel(faceX - 3, 20, tone(mixHex(skin, "#5a2020", 0.5), 0.9), 7, 1);
    pixel(faceX - 2, 21, lip, 5, 1); // mouth, lower lip
    pixel(faceX - 4, 20, tone(skin, 0.85));
    pixel(faceX + 4, 20, tone(skin, 0.85));
    pixel(faceX - 8, 16, mixHex(skin, "#ff7a7a", 0.15), 3, 2);
    pixel(faceX + 6, 16, mixHex(skin, "#ff7a7a", 0.15), 3, 2); // cheeks
    if (look.beard || look.moustache) {
      paintBeard();
    }
    if (look.stubble) {
      paintStubble();
    }
  };
  // a beard (round the chin and up the jaw) or a moustache
  const paintBeard = () => {
    const beardCol = look.beardCol || look.hair;
    if (look.beard) {
      paintBeardFill(beardCol);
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
  };
  const paintBeardFill = (beardCol: string) => {
    for (let y = 17; y < 25; y += 1) {
      for (let x = faceX - 9; x <= faceX + 9; x += 1) {
        if (beardGap(x, y)) {
          continue;
        }
        pixel(x, y, tone(beardCol, (x + y) % 3 ? 1 : 0.8));
      }
    }
  };
  const beardGap = (x: number, y: number) =>
    (y >= 20 && y <= 21 && Math.abs(x - faceX) < 4) ||
    Math.abs(x - faceX) > 9 - Math.max(0, y - 22) * 2;
  const paintStubble = () => {
    for (let i = 0; i < 40; i += 1) {
      const x = faceX - 8 + Math.trunc(rand() * 17),
        y = 19 + Math.trunc(rand() * 6);
      if (!(y >= 20 && y <= 21 && Math.abs(x - faceX) < 4)) {
        pixel(x, y, tone(skin, 0.72));
      }
    }
  };
  const paintHairCap = () => {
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
  };
  const hatKettle = () => {
    for (let x = 0; x < 16; x += 2) {
      block(REGIONS.hat[0] + x, REGIONS.hat[1] + 2, tone(look.hat, 1.25), 1, 9);
    }
    block(REGIONS.hat[0], REGIONS.hat[1] + 11, tone(look.hat, 0.6), 16, 1);
    for (let x = 1; x < 16; x += 3) {
      block(REGIONS.hat[0] + x, REGIONS.hat[1] + 12.5, "#d8dce8", 0.5, 0.5);
    }
    block(REGIONS.hat[0], REGIONS.hat[1] + 14, tone(look.hat, 1.3), 16, 1);
  };
  const hatWizard = () => {
    for (let i = 0; i < 14; i += 1) {
      const x = REGIONS.hat[0] + ((i * 7) % 15),
        y = REGIONS.hat[1] + ((i * 5) % 11);
      block(x, y, "#e8ecff", 1, 0.5);
      block(x + 0.25, y - 0.25, "#e8ecff", 0.5, 1);
    }
    block(REGIONS.hat[0], REGIONS.hat[1] + 13, "#e0b040", 16, 1.5);
    block(REGIONS.hat[0], REGIONS.hat[1] + 13, "#ffe090", 16, 0.5);
  };
  const hatKnit = () => {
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
  };
  const hatHelmet = () => {
    block(REGIONS.hat[0] + 3.5, REGIONS.hat[1] + 8, "#1e2432", 9, 6);
    block(REGIONS.hat[0] + 4.5, REGIONS.hat[1] + 9, "#7aa8e0", 3, 1);
    block(REGIONS.hat[0], REGIONS.hat[1] + 3, "#f0f0f0", 16, 1);
    block(REGIONS.hat[0], REGIONS.hat[1] + 4, look.trim || "#d02a2a", 16, 0.5);
  };
  const paintHatDetail = () => {
    if (look.kettle) {
      hatKettle();
    } else if (look.wizardHat) {
      hatWizard();
    } else if (look.knit) {
      hatKnit();
    } else if (look.helmet) {
      hatHelmet();
    } else if (look.hatLogo) {
      block(mid(REGIONS.hat) - 2, REGIONS.hat[1] + 9, look.hatLogo, 4, 3);
    }
  };
  const suitTie = () => {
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
  };
  const suitLapelEdges = () => {
    for (let y = 0; y < 11; y += 1) {
      const w = Math.max(0, 5 - Math.floor(y / 2));
      block(midX - w - 1, topY + y, tone(topCol, 1.25), 0.5, 1);
      block(midX + w + 0.5, topY + y, tone(topCol, 1.25), 0.5, 1);
      block(midX - w - 1.5, topY + y, tone(topCol, 0.62), 0.5, 1);
      block(midX + w + 1, topY + y, tone(topCol, 0.62), 0.5, 1);
    }
  };
  const hipsGown = () => {
    wrap(REGIONS.hips, look.bottom);
    for (let x = 0; x < 32; x += 2) {
      block(REGIONS.hips[0] + x, hipsY + 1, tone(look.bottom, 1.15), 1, 11);
      block(
        REGIONS.hips[0] + x + 1,
        hipsY + 1,
        tone(look.bottom, 0.8),
        0.5,
        11
      );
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
  };
  const hipsGuard = () => {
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
  };
  const hipsCoat = () => {
    wrap(REGIONS.hips, topCol);
    block(midX - 4, hipsY, tone(topCol, 1.12), 4, 12);
    block(midX - 4.5, hipsY, tone(topCol, 0.55), 0.5, 12);
    block(REGIONS.hips[0], hipsY, tone(topCol, 0.5), 0.5, 12);
    block(REGIONS.hips[0] + 31.5, hipsY, tone(topCol, 0.5), 0.5, 12);
  };
  const hipsSkirt = () => {
    wrap(REGIONS.hips, look.bottom);
    for (let x = 0; x < 32; x += 2) {
      block(REGIONS.hips[0] + x, hipsY + 2, tone(look.bottom, 1.15), 1, 10);
      block(
        REGIONS.hips[0] + x + 1,
        hipsY + 2,
        tone(look.bottom, 0.78),
        0.5,
        10
      );
    }
    if (look.kind === "sailor") {
      block(REGIONS.hips[0], hipsY, "#1a2040", 32, 2);
    } else {
      block(REGIONS.hips[0], hipsY, tone(look.bottom, 0.7), 32, 1);
    }
  };
  const hipsTrousers = () => {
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
  };
  const forearmDetail = () => {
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
  };
  const mailSleeves = () => {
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
  };
  const headBase = () => {
    // ----- head: skin, face, hair (real-pixel coordinates; the face is centred on x = 32) -----
    wrap(REGIONS.head, look.skin, { top: 0.04, bot: 0.12, noise: 0.025 });
    const faceX = 32,
      { skin } = look,
      skD = tone(skin, 0.8),
      brow = tone(look.hair, 0.55),
      lid = "#1a1214";
    return { X: faceX, sk: skin, skD, brow, lid };
  };
  const { X: faceX, sk: skin, skD, brow, lid } = headBase();
  const headFace = () => {
    pixel(faceX - 1, 12, tone(skin, 1.08), 1, 4); // nose bridge highlight
    pixel(faceX + 1, 14, skD, 2, 3);
    pixel(faceX - 2, 16, tone(skin, 0.86), 1, 1); // nose side shadow
    pixel(faceX - 2, 17, tone(skin, 0.62));
    pixel(faceX + 2, 17, tone(skin, 0.62));
    pixel(faceX - 1, 17, tone(skin, 0.9), 3, 1); // nostrils
    for (const side of [-1, 1]) {
      paintEye(side);
    }
  };
  headFace();
  const headMouth = () => {
    if (look.mask) {
      paintMask();
    } else {
      paintMouth();
    }
  };
  headMouth();
  const headEars = () => {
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
  };
  headEars();
  const hairPaint = () => {
    // hair painted onto the head: crown, sides and back, with a sheen band and strands
    paintHairCap();
    if (look.band) {
      pixel(0, 6, "#f2f2f0", 64, 3);
      pixel(faceX - 2, 6, "#c02020", 4, 3);
    }
  };
  hairPaint();
  const hairShell = () => {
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
  };
  hairShell();
  const hat = () => {
    wrap(REGIONS.hat, look.hat || "#1a1a1a", { top: 0.2, bot: 0.1 });
    paintHatDetail();
  };
  hat();
  const collar = () => {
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
  };
  collar();
  const torso = () => {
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
  };
  const { tx: midX, ty: topY, T: topCol, button } = torso();
  const torsoPaint = () => {
    torsoByKind[look.kind]?.();
  };
  torsoPaint();
  const hipsBase = () => {
    // ----- hips: belt and trousers, pleated skirt, or the coat's tails -----
    const [, hipsY] = REGIONS.hips;
    return { hy: hipsY };
  };
  const { hy: hipsY } = hipsBase();
  const hips = () => {
    if (look.hips === "gown") {
      hipsGown();
    } else if (look.kind === "guard") {
      hipsGuard();
    } else if (look.hips === "coat") {
      hipsCoat();
    } else if (look.hips === "skirt") {
      hipsSkirt();
    } else {
      hipsTrousers();
    }
    if (look.kind === "digger") {
      block(midX - 7, hipsY, "#3e2a1c", 14, 11);
      for (let i = 0; i < 10; i += 1) {
        block(
          midX - 6 + rand() * 12,
          hipsY + 4 + rand() * 7,
          "#6a4a30",
          1,
          0.5
        );
      }
    }
    if (look.kind === "fisher") {
      block(REGIONS.hips[0], hipsY, tone(topCol, 0.75), 32, 0.5);
    }
    if (look.kind === "cook") {
      block(REGIONS.hips[0], hipsY, "#1a2a6a", 32, 12);
      block(REGIONS.hips[0] + 4, hipsY, "#ececec", 0.5, 6);
    }
  };
  hips();
  const arms = () => {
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
  };
  const { fx0: foreX, fy: foreY } = arms();
  const forearm = () => {
    if (!look.short) {
      forearmDetail();
    }
  };
  forearm();
  const hands = () => {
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
      mailSleeves();
    }
    if (look.mail) {
      block(foreX, foreY + 11, "#4a3020", 16, 7);
      block(foreX, foreY + 11, "#6a4a30", 16, 0.5);
    }
  };
  hands();
  const armsKind = () => {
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
  };
  armsKind();
  const legs = () => {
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
  };
  legs();
  const bagPatch = () => {
    // ----- bag -----
    const bag = look.bag || "#2a2a2a";
    wrap(REGIONS.bag, bag, { top: 0.2, bot: 0.2 });
    block(REGIONS.bag[0] + 2, REGIONS.bag[1] + 2, tone(bag, 0.6), 12, 0.5);
    block(REGIONS.bag[0] + 7, REGIONS.bag[1] + 2, "#c8c8d0", 2, 1.5);
    if (look.bagLogo) {
      block(REGIONS.bag[0] + 5, REGIONS.bag[1] + 7, look.bagLogo, 6, 4);
    }
  };
  bagPatch();
  const shading = () => {
    // shading pass at full resolution: front lit, back in shadow, a little cloth grain
    g.setTransform(1, 0, 0, 1, 0, 0);
    const image = g.getImageData(0, 0, TEX, TEX),
      { data } = image;
    for (const [reg, params] of shadeRegs) {
      const x0 = reg[0] * 2,
        y0 = reg[1] * 2,
        w = reg[2] * 2,
        h = reg[3] * 2;
      for (let y = 0; y < h; y += 1) {
        const rowLight =
          1 + params.top * (1 - y / (h - 1)) - params.bot * (y / (h - 1));
        for (let x = 0; x < w; x += 1) {
          const light =
            (0.78 + 0.22 * Math.cos(((x + 0.5) / w - 0.5) * 2 * Math.PI)) *
            rowLight *
            (1 + (rand() - 0.5) * 2 * params.noise);
          const i = ((y0 + y) * TEX + x0 + x) * 4;
          data[i] = Math.min(255, data[i] * light);
          data[i + 1] = Math.min(255, data[i + 1] * light);
          data[i + 2] = Math.min(255, data[i + 2] * light);
        }
      }
    }
    g.putImageData(image, 0, 0);
  };
  shading();
}

// pages registered for the bake: the site's own look pipeline run from
// the table, so the file carries exactly the pixels the site would paint
for (const site of VILLAGERS) {
  defineSprite(
    `person-${site.name}`,
    TEX,
    TEX,
    (g) => {
      const derived = deriveLook(site.seed, site.o);
      paintPerson(g, derived.look, derived.r);
    },
    true
  );
}

// umbrella canopy paints: a 16×8 strip of ribs with a crown band and a
// fold line. Registered sprites (roadmap 3d): the bake writes PNGs, and
// these sites ask the register by name — spriteTex hands out the file's
// texture once boot has served it, and paints otherwise. Asked lazily,
// inside the first umbrellas an adult raises, so the manifest load always
// wins the race; the colour index still draws the same r() call.
const paintUmbrella = (g: CanvasRenderingContext2D, color: string) => {
  g.fillStyle = color;
  g.fillRect(0, 0, 16, 8);
  for (let x = 0; x < 16; x += 2) {
    g.fillStyle = shadeHex(color, 0.7);
    g.fillRect(x, 0, 1, 8);
  }
  g.fillStyle = shadeHex(color, 1.4);
  g.fillRect(0, 0, 16, 2);
  g.fillStyle = shadeHex(color, 0.5);
  g.fillRect(0, 7, 16, 1);
};
const paintUmbrellaClear = (g: CanvasRenderingContext2D) => {
  g.fillStyle = "#c8d4f0";
  g.fillRect(0, 0, 16, 8);
  g.fillStyle = "#ffffff";
  for (let x = 0; x < 16; x += 2) {
    g.fillRect(x, 0, 1, 8);
  }
  g.fillRect(0, 7, 16, 1);
};
export const UMB_COLORS = [
  "#1a1a20",
  "#2a2a6a",
  "#c02a3a",
  "#e05aa0",
  "#2a6a4a",
  "#e0c040",
  "#3a3a3a",
];
defineSprite("umbrella-clear", 16, 8, (g) => paintUmbrellaClear(g), true);
for (const color of UMB_COLORS) {
  defineSprite(
    `umbrella-${color.slice(1)}`,
    16,
    8,
    (g) => paintUmbrella(g, color),
    true
  );
}
export const umbTex = (colorIdx: number) =>
  spriteTex(`umbrella-${UMB_COLORS[colorIdx].slice(1)}`);
let clearUmbMat: ReturnType<typeof mat> | null = null;
export const clearUmb = () => {
  if (clearUmbMat === null) {
    clearUmbMat = mat({
      color: "#dce6ff",
      map: spriteTex("umbrella-clear"),
      opacity: 0.5,
      side: THREE.DoubleSide,
    });
  }
  return clearUmbMat;
};
