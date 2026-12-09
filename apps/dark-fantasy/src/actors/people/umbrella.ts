// The umbrellas' canopies.
import * as THREE from "three";
import { mat } from "@df/render/material/material.ts";
import { defineSprite, spriteTex } from "@df/render/texture/textures.ts";
import { shadeHex } from "@df/render/texture/paint.ts";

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
