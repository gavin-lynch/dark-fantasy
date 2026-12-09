// The frame passes' constants, shared by both backends (gl/frame.ts emits
// them into GLSL text, tsl/frame.ts into node graphs) so the two programs
// cannot drift apart.
import type { CrtLook } from "../presets/looks.ts";

/** The PS1 GPU's dither table: added to 8-bit colour before it is cut to
 * 5 bits, indexed row * 4 + column (rows counted from the top). */
export const DITHER_MATRIX: readonly number[] = [
  -4, 0, -3, 1, 2, -2, 3, -1, -3, 1, -4, 0, 3, -1, 2, -2,
];

/** The glow blur: a (2 * radius + 1)-tap gaussian over the half-size glow
 * buffer, once across at one sigma, then down at another. */
export const GLOW_BLUR = { radius: 4, across: 1.8, down: 1.35 } as const;

/** The look's CRT constants, keyed by the blit uniform each one drives
 * (thr drives the bright pass instead). */
export const CRT_UNIFORMS: readonly (readonly [string, keyof CrtLook])[] = [
  ["uLines", "lines"],
  ["uGlow", "glow"],
  ["uKnee", "knee"],
  ["uWhite", "white"],
  ["uVig", "vig"],
  ["uSat", "sat"],
  ["uSmear", "smear"],
  ["uCurve", "curve"],
];

/** a number as a GLSL float literal (GLSL ES has no int-to-float promotion) */
export const glslFloat = (value: number): string =>
  Number.isInteger(value) ? `${value}.0` : String(value);
