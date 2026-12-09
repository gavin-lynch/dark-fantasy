// The settings a title's options page lists, and the browser storage that
// keeps a player's choices between visits.
import { features, setFeature } from "@df/render/material/context.ts";
import type { Frame } from "@df/render/material/frame.ts";

/** one setting: its row's name, whether it is on, how to flip it, and its toast if not `page ON/OFF` */
export interface Setting {
  page: string;
  on: () => boolean;
  flip: () => void;
  toast?: (on: boolean) => string;
}

/** localStorage under a title's prefix; a private window keeps just this visit */
export class Prefs {
  readonly prefix: string;
  constructor(prefix: string) {
    this.prefix = prefix;
  }
  get(key: string) {
    try {
      return localStorage.getItem(`${this.prefix}.${key}`);
    } catch {
      return null;
    }
  }
  set(key: string, value: string) {
    try {
      localStorage.setItem(`${this.prefix}.${key}`, value);
    } catch {
      /* private window: just this visit */
    }
  }
}

/** the PS1 switches: vertex snap, affine textures, 15-bit + dither, 320 x 240, CRT */
export function psxSettings(frame: Frame) {
  const snap: Setting = {
      page: "VERTEX SNAP",
      on: () => features().snap,
      flip: () => setFeature("snap", !features().snap),
    },
    affine: Setting = {
      page: "AFFINE TEXTURES",
      on: () => features().affine,
      flip: () => setFeature("affine", !features().affine),
    },
    quantize: Setting = {
      page: "15-BIT + DITHER",
      on: () => frame.features().quantize,
      flip: () => frame.setFeature("quantize", !frame.features().quantize),
    },
    lowRes: Setting = {
      page: "320 X 240",
      on: () => frame.features().lowRes,
      flip: () => frame.setFeature("lowRes", !frame.features().lowRes),
      toast: (on) => (on ? "320 X 240" : "FULL RES"),
    },
    crt: Setting = {
      page: "CRT",
      on: () => frame.features().crt,
      flip: () => frame.setFeature("crt", !frame.features().crt),
    };
  return { snap, affine, quantize, lowRes, crt };
}
