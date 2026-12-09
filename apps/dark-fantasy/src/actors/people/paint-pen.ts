// The pen a person's page is painted with: the canvas at 2x (64 units over
// 128 px), a block in units and a pixel in real pixels, a region filled flat
// and noted for the shading pass, and what the painting sets as it goes (the
// face's tones, the torso's middle, top, colour and button, the hips' and the
// forearm's rows). The shading pass lights each noted region at the end.
import type { Rng } from "@df/core/math/random.ts";
import { shadeHex } from "@df/render/texture/paint.ts";
import { REGIONS, TEX } from "./atlas.ts";
import type { PersonLook } from "./looks.ts";

export /** How a painted region is lit in the shading pass: brighter at the top, darker at the bottom, cloth grain. */
interface RegionShade {
  top: number;
  bot: number;
  noise: number;
}

export const mid = (reg: number[]) => reg[0] + reg[2] / 2;
export const tone = (c: string, k: number) => shadeHex(c, k);

export class PersonPen {
  readonly g: CanvasRenderingContext2D;
  readonly look: PersonLook;
  readonly rand: Rng;
  readonly MAJOR = new Set<number[]>(Object.values(REGIONS));
  readonly shadeRegs = new Map<number[], RegionShade>();
  faceX = 0;
  skin = "";
  skD = "";
  brow = "";
  lid = "";
  midX = 0;
  topY = 0;
  topCol = "";
  button: (x: number, y: number, color?: string) => void = () => {
    throw new Error(`${this.look.kind}: a button before the torso`);
  };
  hipsY = 0;
  foreX = 0;
  foreY = 0;

  constructor(g: CanvasRenderingContext2D, look: PersonLook, rand: Rng) {
    this.g = g;
    this.look = look;
    this.rand = rand;
    g.scale(2, 2);
  }

  block = (x: number, y: number, color: string, w = 1, h = 1) => {
    this.g.fillStyle = color;
    this.g.fillRect(x, y, w, h);
  };
  /** one real pixel */
  pixel = (x: number, y: number, color: string, w = 1, h = 1) =>
    this.block(x / 2, y / 2, color, w / 2, h / 2);
  // flat fill now; the cylinder light (front bright, back dark) is applied at the end, once per region
  wrap = (
    reg: number[],
    col: string,
    { top = 0.08, bot = 0.1, noise = 0.05 } = {}
  ) => {
    this.block(reg[0], reg[1], col, reg[2], reg[3]);
    if (this.MAJOR.has(reg)) {
      this.shadeRegs.set(reg, { top, bot, noise });
    }
  };
  dash = (x: number, y: number, w: number, color: string) => {
    for (let i = 0; i < w * 2; i += 2) {
      this.pixel(x * 2 + i, y * 2, color);
    }
  };
}

export function shadePerson(pen: PersonPen) {
  const { g, rand, shadeRegs } = pen;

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
}
