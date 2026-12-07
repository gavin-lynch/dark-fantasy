// The page every foe is painted on: one 128 px canvas of 4 x 4 cells of 32 px (bone, rust, cloth,
// stone, membrane, eyes...), registered for the bake and handed out as a texture.
import * as THREE from "three";
import { ps1Texture, rng } from "@df/render/material/psx.ts";
import { defineSprite, spriteTex } from "@df/render/texture/textures.ts";
import type { Rng, Vec2 } from "./types.ts";

const pick = (rand: Rng, options: readonly string[]) =>
  options[Math.trunc(rand() * options.length)];

// ---------- the page: 4 x 4 cells of 32 px ----------
export const CELL = {
  bone: [0, 0],
  skull: [1, 0],
  ribs: [2, 0],
  rust: [3, 0],
  rag: [0, 1],
  wood: [1, 1],
  fur: [2, 1],
  wing: [3, 1],
  plate: [0, 2],
  flesh: [1, 2],
  stone: [2, 2],
  horn: [3, 2],
  strap: [0, 3],
  shroud: [1, 3],
  glow: [2, 3],
  blade: [3, 3],
} satisfies Record<string, Vec2>;
export type CellName = keyof typeof CELL;
const shade = (hex: THREE.ColorRepresentation | undefined, factor: number) => {
  const color = new THREE.Color(hex).multiplyScalar(factor);
  return `rgb(${Math.trunc(Math.min(255, color.r * 255))},${Math.trunc(Math.min(255, color.g * 255))},${Math.trunc(
    Math.min(255, color.b * 255)
  )})`;
};
function paint(ctx: CanvasRenderingContext2D) {
  const rand = rng(4242);
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(x),
      Math.round(y),
      Math.max(1, Math.round(w)),
      Math.max(1, Math.round(h))
    );
  };
  const disc = (cx: number, cy: number, rad: number, color: string) => {
    for (let j = -rad; j <= rad; j += 1) {
      for (let i = -rad; i <= rad; i += 1) {
        if (i * i + j * j <= rad * rad) {
          rect(cx + i, cy + j, 1, 1, color);
        }
      }
    }
  };
  const cells: Record<CellName, () => void> = {
    bone() {
      // ivory, grooved
      rect(0, 0, 32, 32, "#e6dabc");
      for (let i = 0; i < 50; i += 1) {
        rect(
          rand() * 32,
          rand() * 32,
          1,
          2 + rand() * 4,
          pick(rand, ["#c8b894", "#f6eed8", "#b8a47e"])
        );
      }
      rect(0, 0, 32, 1, "#a8946c");
      rect(0, 31, 32, 1, "#a8946c");
      rect(0, 15, 32, 1, "#cbb890");
    },
    skull() {
      // brow, deep sockets, the nose hole, a row of teeth
      rect(0, 0, 32, 32, "#e6dabc");
      rect(0, 0, 32, 4, "#f6eed8");
      for (const x of [4, 18]) {
        rect(x, 8, 10, 9, "#1a1014");
        rect(x + 1, 9, 8, 7, "#2a1418");
        rect(x, 7, 10, 1, "#a8946c");
        rect(x, 17, 10, 1, "#f6eed8");
      }
      rect(14, 18, 4, 5, "#2a1418");
      rect(15, 23, 2, 1, "#2a1418");
      rect(5, 25, 22, 6, "#f6eed8");
      rect(5, 24, 22, 1, "#6a5a44");
      for (let x = 5; x < 27; x += 3) {
        rect(x, 25, 1, 6, "#7a6a50");
      }
      for (let i = 0; i < 20; i += 1) {
        rect(rand() * 32, rand() * 6, 1, 1, "#c8b894");
      }
    },
    ribs() {
      // cut out: bone bands round the cage, the sternum, the spine
      for (let k = 0; k < 5; k += 1) {
        const y = 2 + k * 6;
        for (let x = 0; x < 32; x += 1) {
          const bandY = y + Math.round((Math.abs(x - 16) / 16) * 2.5);
          rect(x, bandY, 1, 3, k % 2 ? "#e6dabc" : "#dccfae");
          rect(x, bandY + 2, 1, 1, "#a8946c");
        }
      }
      rect(14, 0, 4, 30, "#e6dabc");
      rect(15, 0, 1, 30, "#f6eed8");
      rect(0, 0, 2, 32, "#d4c6a4");
      rect(30, 0, 2, 32, "#d4c6a4");
    },
    rust() {
      // pitted iron with an orange bloom
      rect(0, 0, 32, 32, "#5e5460");
      for (let i = 0; i < 12; i += 1) {
        disc(
          rand() * 32,
          rand() * 32,
          1 + Math.trunc(rand() * 3),
          pick(rand, ["#a8602a", "#8a4a26", "#6a4a40", "#c07a3a"])
        );
      }
      for (let i = 0; i < 30; i += 1) {
        rect(rand() * 32, rand() * 32, 1, 1, "#9a94a8");
      }
      rect(0, 0, 32, 1, "#a8a0b0");
    },
    rag() {
      // dark red cloth, folds, torn at the bottom (cut out)
      rect(0, 0, 32, 32, "#9a2434");
      for (let x = 0; x < 32; x += 4) {
        rect(x, 0, 1, 32, "#5e1422");
      }
      for (let i = 0; i < 24; i += 1) {
        rect(rand() * 32, rand() * 32, 1, 2 + rand() * 3, "#c03a4a");
      }
      rect(0, 0, 32, 2, "#d8b048");
      for (let x = 0; x < 32; x += 1) {
        const hemY = 22 + Math.trunc(rand() * 10);
        ctx.clearRect(x, hemY, 1, 32 - hemY);
      }
    },
    wood() {
      // a buckler: planks, an iron rim and boss
      rect(0, 0, 32, 32, "#8a5a34");
      for (let x = 0; x < 32; x += 6) {
        rect(x, 0, 1, 32, "#4a3018");
      }
      for (let i = 0; i < 20; i += 1) {
        rect(rand() * 32, rand() * 32, 2 + rand() * 4, 1, "#a8703e");
      }
      for (let a = 0; a < 64; a += 1) {
        const t = (a / 64) * Math.PI * 2;
        rect(16 + Math.cos(t) * 14.5, 16 + Math.sin(t) * 14.5, 2, 2, "#4a4858");
      }
      disc(16, 16, 4, "#9a98a8");
      disc(15, 15, 1, "#e0e0f0");
    },
    fur() {
      // bat fur in tufts
      rect(0, 0, 32, 32, "#583656");
      for (let i = 0; i < 140; i += 1) {
        rect(
          rand() * 32,
          rand() * 32,
          1,
          2 + rand() * 3,
          pick(rand, ["#7e5480", "#3a2438", "#9a6a9a", "#6a4466"])
        );
      }
      for (const x0 of [0, 26]) {
        rect(x0, 0, 6, 32, "#9a7088");
        for (let i = 0; i < 30; i += 1) {
          rect(
            x0 + rand() * 6,
            rand() * 32,
            1,
            2 + rand() * 2,
            pick(rand, ["#b88aa0", "#8a6078"])
          );
        }
      } // the pale belly
      rect(0, 0, 32, 2, "#2a1a28");
    },
    wing() {
      // leathery membrane, finger bones, a scalloped edge (cut out)
      rect(0, 0, 32, 32, "#74408a");
      for (let i = 0; i < 16; i += 1) {
        disc(
          rand() * 32,
          6 + rand() * 20,
          2 + Math.trunc(rand() * 3),
          "#8a56a0"
        );
      }
      for (let k = 0; k < 4; k += 1) {
        let y = 3 + k * 7;
        for (let x = 0; x < 32; x += 1) {
          y += (rand() - 0.5) * 0.8 + 0.25;
          rect(x, y, 1, 1, "#3a1a4a");
        }
      }
      rect(0, 0, 32, 3, "#2a1a2a");
      rect(0, 1, 32, 1, "#5a3a5a");
      for (let x = 0; x < 32; x += 1) {
        const hemY =
          24 + Math.round(Math.abs(Math.sin((x / 32) * Math.PI * 3)) * 7);
        ctx.clearRect(x, hemY, 1, 32 - hemY);
      }
    },
    plate() {
      // blackened armour: a bright edge, rivets, rust runs
      rect(0, 0, 32, 32, "#4c4c5e");
      rect(0, 0, 32, 2, "#9a9ab4");
      rect(0, 30, 32, 2, "#26262e");
      rect(0, 15, 32, 1, "#3a3a48");
      for (let x = 3; x < 32; x += 7) {
        rect(x, 4, 2, 2, "#b8b8c8");
        rect(x, 26, 2, 2, "#b8b8c8");
      }
      for (let i = 0; i < 7; i += 1) {
        rect(rand() * 32, 6 + rand() * 8, 1, 4 + rand() * 12, "#8a4a2a");
      }
      for (let i = 0; i < 25; i += 1) {
        rect(rand() * 32, rand() * 32, 1, 1, "#6a6a80");
      }
    },
    flesh() {
      // grey-green dead skin, veins, a stitched seam
      rect(0, 0, 32, 32, "#7e8e74");
      for (let i = 0; i < 12; i += 1) {
        disc(
          rand() * 32,
          rand() * 32,
          2 + Math.trunc(rand() * 3),
          pick(rand, ["#6e7e64", "#8e9e82", "#6a7466"])
        );
      }
      for (let k = 0; k < 4; k += 1) {
        let x = rand() * 32;
        for (let y = 0; y < 32; y += 1) {
          x += (rand() - 0.5) * 1.6;
          rect(x, y, 1, 1, "#4e5a4a");
        }
      }
      rect(4, 16, 24, 1, "#2a2020");
      for (let x = 5; x < 28; x += 3) {
        rect(x, 15, 1, 3, "#2a2020");
      }
    },
    stone() {
      // the maul's head: grey, cracked, a glowing rune
      rect(0, 0, 32, 32, "#7a7684");
      for (let i = 0; i < 14; i += 1) {
        disc(
          rand() * 32,
          rand() * 32,
          2 + Math.trunc(rand() * 3),
          pick(rand, ["#6a6674", "#8a8694", "#726e7c"])
        );
      }
      for (let k = 0; k < 3; k += 1) {
        let x = rand() * 32,
          y = 0;
        while (y < 32) {
          rect(x, y, 1, 1, "#3a3640");
          x += (rand() - 0.5) * 3;
          y += 1;
        }
      }
      rect(0, 0, 32, 1, "#aaa6b4");
      rect(13, 10, 6, 1, "#ff8a3a");
      rect(15, 10, 2, 10, "#ff8a3a");
      rect(12, 19, 8, 1, "#ff8a3a");
    },
    horn() {
      for (let y = 0; y < 32; y += 1) {
        rect(0, y, 32, 1, shade("#e0d0a8", 0.45 + (y / 32) * 0.6));
      }
      for (let y = 2; y < 32; y += 4) {
        rect(0, y, 32, 1, "#6a5a3a");
      }
    },
    strap() {
      // leather, a stitched edge, a brass buckle
      rect(0, 0, 32, 32, "#5e3c26");
      rect(0, 0, 32, 1, "#7e5a3a");
      for (let x = 1; x < 32; x += 3) {
        rect(x, 2, 1, 1, "#c8a070");
        rect(x, 29, 1, 1, "#c8a070");
      }
      for (let i = 0; i < 20; i += 1) {
        rect(rand() * 32, rand() * 32, 3, 1, "#4a2e1c");
      }
      rect(12, 10, 8, 11, "#d8a840");
      rect(14, 12, 4, 7, "#5e3c26");
      rect(12, 10, 8, 1, "#ffe090");
    },
    shroud() {
      // a grave-shroud: deep teal, gold-edged, rotted to rags at the hem (cut out)
      rect(0, 0, 32, 32, "#245a5e");
      for (let x = 0; x < 32; x += 5) {
        rect(x, 0, 2, 32, "#1a4448");
      }
      for (let i = 0; i < 30; i += 1) {
        rect(
          rand() * 32,
          rand() * 32,
          1,
          3 + rand() * 4,
          pick(rand, ["#2e7070", "#3a8484", "#163a3e"])
        );
      }
      rect(0, 0, 32, 2, "#d8b048");
      rect(0, 2, 32, 1, "#8a6a2a");
      for (let x = 0; x < 32; x += 1) {
        const hemY = 18 + Math.trunc(rand() * 14);
        ctx.clearRect(x, hemY, 1, 32 - hemY);
      }
      for (let i = 0; i < 5; i += 1) {
        ctx.clearRect(
          Math.trunc(rand() * 30),
          Math.trunc(6 + rand() * 10),
          2,
          2
        );
      }
    },
    glow() {
      rect(0, 0, 32, 32, "#ffffff");
    },
    blade() {
      // a notched, rusty sword
      for (let y = 0; y < 32; y += 1) {
        const midDist = Math.abs(y - 15.5) / 16;
        rect(
          0,
          y,
          32,
          1,
          (() => {
            if (midDist > 0.8) {
              return "#d8dce8";
            }
            if (midDist < 0.15) {
              return "#6a6a7a";
            }
            return shade("#a4a8b8", 1.02 - midDist * 0.35);
          })()
        );
      }
      for (let i = 0; i < 6; i += 1) {
        disc(
          rand() * 32,
          4 + rand() * 24,
          1 + Math.trunc(rand() * 2),
          "#9a5a30"
        );
      }
      for (let i = 0; i < 5; i += 1) {
        const x = rand() * 30;
        rect(x, 0, 2, 2, "#3a3440");
        rect(x + 3, 30, 2, 2, "#3a3440");
      }
    },
  };
  let seed = 3;
  for (const [name, [cellX, cellY]] of Object.entries(CELL) as [
    CellName,
    Vec2,
  ][]) {
    ctx.save();
    ctx.translate(cellX * 32, cellY * 32);
    ctx.beginPath();
    ctx.rect(0, 0, 32, 32);
    ctx.clip();
    cells[name]();
    ctx.restore();
    if (name !== "glow") {
      const texSeed = seed;
      seed += 1;
      ps1Texture(ctx, 32, 32, {
        colors: 12,
        mottle: 0.05,
        seed: texSeed,
        dither: 8,
        x0: cellX * 32,
        y0: cellY * 32,
      });
    }
  }
}
// one 128 px page, registered for the bake (tools/bake-textures.ts): the
// page() below hands out the baked PNG once boot has loaded it, and paints
// the canvas the old way when the file is not served
defineSprite("enemies-page", 128, 128, paint, false);
let PAGE: THREE.Texture | null = null;
export const page = () => {
  if (!PAGE) {
    PAGE = spriteTex("enemies-page");
  }
  return PAGE;
};
