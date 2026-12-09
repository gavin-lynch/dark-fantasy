// The knight's modelling kit: runtime's hero kit bound to the knight's page size.
import { heroKit } from "@df/runtime/hero/kit.ts";
import { TEX_SIZE } from "./knight-atlas.ts";

export type { Point, RingOptions } from "@df/runtime/hero/kit.ts";
export { loftRing, ring, ringXY } from "@df/runtime/hero/kit.ts";
export const { regionUV, loft, fin, box } = heroKit(TEX_SIZE);
