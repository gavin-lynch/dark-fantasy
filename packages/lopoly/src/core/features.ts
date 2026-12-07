// The typed feature union — public surface of the composer (D3). Both the
// GLSL assemble path and the TSL emitter gate chunks through these names.
export interface Features {
  /** hold-frame vertex jitter: object-space crackle on still geometry */
  wobble: boolean;
  /** vertex snapping to the low-res pixel grid: the wobble when things move */
  snap: boolean;
  /** the uv*w affine trick: textures swim across big polygons */
  affine: boolean;
  /** uv drift over time (water, rain) */
  scroll: boolean;
  /** per-vertex light: ambient + one directional (with a runtime unlit branch) */
  gouraud: boolean;
  /** one per-vertex point light with quadratic falloff (the lamp pools) */
  pointLight: boolean;
  /** per-vertex depth fog */
  fog: boolean;
  /** PS1 semi-transparency: the B/2+F/2 / B+F / B-F hardware modes (the
   * final alpha becomes uOut and fog can fall to black instead of colour) */
  blend: boolean;
  /** two-band fog: a near cue plus a long thin tail, so distant hills
   * fade in layers (the game's landscape depth) */
  fogTail: boolean;
  /** GTE lighting: back colour + three directional lights with a
   * per-material floor (the sun carries the shared uSunK) — replaces the
   * single-light gouraud path, and the point light, when on */
  gte3: boolean;
  /** affine light+fog model: light and fog interpolated affinely like
   * everything else (they swim with the texture), vertex colour as a
   * lighting mode, and the two-band fog — implies affine, replaces the
   * gouraud/pointLight/fog/blend shader paths with the game's own */
  affineLight: boolean;
  /** world-space vertex sway over time (water planes, flags, grass) */
  wave: boolean;
  /** per-face fade group via the `fade` attribute: as the shared uFade
   * array rises for a group, those faces stipple-dissolve — occluding
   * walls and roofs vanishing as the player walks behind them */
  fade: boolean;
  /** texture-window the uv into an atlas tile: the `tile` attribute
   * vec4 (offset, size) per face, so one CLUT page serves a whole level;
   * implies affine (it windows the affine uv) */
  tile: boolean;
  /** per-material alpha cutout uniform instead of three-psx's fixed 0.3
   * threshold (decal and sprite edges want their own) */
  alphaTest: boolean;
  /** a per-material uv offset added under the scroll term (decal
   * placement and torch-flicker, no geometry touched) */
  uvOff: boolean;
  /** draw through three's InstancedMesh: every modelMatrix read (position,
   * normal, every lighting path) becomes modelMatrix * instanceMatrix.
   * Inert unless three defines USE_INSTANCING, which it does exactly when
   * the material lands on an InstancedMesh. */
  instancing: boolean;
}

export const DEFAULT_FEATURES: Features = {
  wobble: true,
  snap: true,
  affine: true,
  scroll: true,
  gouraud: true,
  pointLight: true,
  fog: true,
  blend: false,
  fogTail: false,
  gte3: false,
  affineLight: false,
  wave: false,
  fade: false,
  tile: false,
  alphaTest: false,
  uvOff: false,
  instancing: false,
};

export interface BlitFeatures {
  bloom: boolean;
  grade: boolean;
  dither: boolean;
}

export const DEFAULT_BLIT: BlitFeatures = {
  bloom: true,
  grade: true,
  dither: true,
};

/**
 * The when/unless/also predicate a fragment is chosen by. The GLSL composer
 * and the TSL emitter both run the same selection, so a feature is assembled
 * once overall however differently the two backends emit it (D2).
 */
export interface Gate {
  /** the feature that includes this fragment (always, when absent) */
  when?: keyof Features | keyof BlitFeatures;
  /** excluded when this feature is on (the variant below takes its
   * place); an array means "excluded when any of these are on" */
  unless?:
    | keyof Features
    | keyof BlitFeatures
    | (keyof Features | keyof BlitFeatures)[];
  /** included only when this *second* feature is on too (a variant of
   * the `when` fragment) */
  also?: keyof Features | keyof BlitFeatures;
}

export function effectiveFeatures(features: Features): Features {
  // the game model subsumes the paths it rewrites: affine uv is the same
  // hardware truth (the GTE divided nothing), and its own fragments carry
  // the lighting, fog and output the separate chunks would have provided
  let eff: Features = features;
  if (features.affineLight === true) {
    eff = {
      ...features,
      affine: true,
      gouraud: false,
      gte3: false,
      pointLight: false,
      fog: false,
      fogTail: false,
      blend: false,
    };
  }
  if (features.tile === true) {
    // the window rewrites the `uv` variable, which only the affine path has
    eff = { ...eff, affine: true };
  }
  return eff;
}

export function gateOn(gate: Gate, eff: Features | BlitFeatures): boolean {
  const enabled = eff as Partial<
    Record<keyof Features | keyof BlitFeatures, boolean>
  >;
  return Boolean(
    (!gate.when || enabled[gate.when]) &&
      !(Array.isArray(gate.unless)
        ? gate.unless.some((k) => enabled[k])
        : gate.unless && enabled[gate.unless]) &&
      (!gate.also || enabled[gate.also])
  );
}
