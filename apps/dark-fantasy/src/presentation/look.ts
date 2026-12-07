// Hollowmere's picture: the period kit (320x240, 15-bit dither, snap, affine
// uv) wearing lopoly's tuned CRT dressing, with fog that fades the far lands
// in layers out to the horizon. ?look= can boot any of lopoly's library looks
// instead; unknown names fall back to this one.
import { LOOKS } from "@df/render/material/psx.ts";
import { CRT } from "@df/render/material/psx.ts";
import type { Look } from "@df/render/material/psx.ts";

export const HOLLOWMERE_LOOK: Look = {
  crt: CRT,
  lowRes: [320, 240],
  quantize: true,
  snap: true,
  affine: true,
  wobble: { amp: [0, 0, 0], holdFps: 15 },
  fog: { near: 26, far: 170, tail: { a: 0.55, near: 160, far: 1150 } },
};

/** the look this title boots with, by ?look= name */
export const pickLook = (name: string | null): Look =>
  (name === null ? undefined : LOOKS[name]) ?? HOLLOWMERE_LOOK;
