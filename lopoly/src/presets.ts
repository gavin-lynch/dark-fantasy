// The period data tables (ported from three-psx): what a PS1 could actually
// be asked to display, and the dither/scale vocabulary of the blit pass.

/** Real PS1 video-mode resolutions. */
export const RESOLUTION_PRESETS: Record<string, [number, number]> = {
  "256x240": [256, 240],
  "320x240": [320, 240],
  "368x240": [368, 240],
  "512x240": [512, 240],
  "640x480": [640, 480],
};

/** Bits per channel. 5 = the PS1's 15-bit framebuffer. */
export const COLOR_DEPTHS: Record<string, number> = {
  "15-bit (PS1)": 5,
  "12-bit": 4,
  "9-bit": 3,
  "24-bit (off)": 8,
};

export const DITHER_MODES = {
  Off: 0,
  "Bayer 2x2": 1,
  "Bayer 4x4": 2,
  "Bayer 8x8": 3,
  "Noise (IGN)": 4,
} as const;

export type DitherMode = (typeof DITHER_MODES)[keyof typeof DITHER_MODES];

/**
 * How the low-res frame reaches the canvas:
 * - 'fit': largest 4:3 rectangle, letterboxed (how a PS1 displayed)
 * - 'integer': exact pixel multiples, letterboxed
 * - 'stretch': fill the canvas
 */
export type ScaleMode = "fit" | "integer" | "stretch";
export const SCALE_MODES: ScaleMode[] = ["fit", "integer", "stretch"];

// ---------- look presets (docs/psx-engine-design.md D5) ----------

/** The CRT blit knobs (the game's key 6): a bright row swelling over each
 * scanline gap, colour smearing sideways more than brightness and a hair
 * right, glow off the lights, darker corners, a gently curved tube, whites
 * easing off at the knee. */
export interface CrtLook {
  lines: number;
  glow: number;
  vig: number;
  thr: number;
  sat: number;
  smear: number;
  curve: number;
  knee: number;
  white: number;
}

/** The CRT look as the demo video's final cut tuned it — hollowmere's
 * dressing, and the library's default. */
export const CRT: CrtLook = {
  lines: 0.46,
  glow: 0.34,
  vig: 0.22,
  thr: 0.7,
  sat: 1.14,
  smear: 0.93,
  curve: 0.0225,
  knee: 0.78,
  white: 0.93,
};

/** The fog's depth shape — a near band and an optional long thin tail.
 * The colour is weather (scene content); the shape is style (look data). */
export interface FogShape {
  near: number;
  far: number;
  tail: { a: number; near: number; far: number } | null;
}

/**
 * A named look: the whole engine-side picture in one data record.
 * Tuning a look means editing the LOOKS table below — not code, which is
 * how every construct in this repo works. Scene content (fog colour,
 * lights, geometry) stays with the scene; a look only ever says HOW the
 * picture is drawn, never WHAT is drawn.
 */
export interface Look {
  /** the CRT blit constants; null = the CRT pass off */
  crt: CrtLook | null;
  /** the internal picture size; null = the window's own resolution */
  lowRes: [number, number] | null;
  /** 15-bit colour + the hardware dither */
  quantize: boolean;
  /** vertex snapping to the low-res pixel grid: the wobble when things move */
  snap: boolean;
  /** affine texture sampling: the GTE's warped uv, textures swim */
  affine: boolean;
  /** hold-frame vertex jitter: object-space crackle on still geometry */
  wobble: { amp: [number, number, number]; holdFps: number };
  /** the fog's depth shape the consumer boots with */
  fog: FogShape;
}

/**
 * The named looks. `hollowmere` is the game's shipped picture — every
 * value here is exactly what the code hardcoded before the table existed
 * (the golden pairs prove the move changed no pixels).
 */
export const LOOKS: Record<string, Look> = {
  /** the hardware faithful: what a PS1 dev kit showed — 320x240, 15-bit
   * dither, snap, affine uv, plain linear fog, no CRT dressing */
  period: {
    crt: null,
    lowRes: [320, 240],
    quantize: true,
    snap: true,
    affine: true,
    wobble: { amp: [0, 0, 0], holdFps: 15 },
    fog: { near: 4, far: 30, tail: null },
  },
  /** the game's tuned picture: the hardware kit plus the CRT dressing of
   * the demo video's final cut, and the layered valley fog */
  hollowmere: {
    crt: CRT,
    lowRes: [320, 240],
    quantize: true,
    snap: true,
    affine: true,
    wobble: { amp: [0, 0, 0], holdFps: 15 },
    fog: { near: 26, far: 170, tail: { a: 0.55, near: 160, far: 1150 } },
  },
  /** nothing on: native resolution, perspective-correct uv, full colour,
   * single-band haze — the same valley without the period */
  "clean-hd": {
    crt: null,
    lowRes: null,
    quantize: false,
    snap: false,
    affine: false,
    wobble: { amp: [0, 0, 0], holdFps: 15 },
    fog: { near: 26, far: 170, tail: null },
  },
};
