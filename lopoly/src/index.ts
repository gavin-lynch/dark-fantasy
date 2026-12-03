// lopoly — lo-fi + low-poly: a PS1-style three.js renderer.
// Phase 0: the instance context and chunk-composed shaders, ported faithful
// from three-psx (MIT, codedgar); the dark-fantasy feature set lands on top
// in later steps. Design: docs/psx-engine-design.md (dark-fantasy repo).
export {
  PSXContext,
  applyDrawFlags,
  type PSXMaterialOptions,
  type PSXOptions,
  type PSXSharedUniforms,
} from "./context.ts";
export { rng, ps1Texture, type Ps1TextureOptions } from "./clut.ts";
export { createPSXGui, type PSXGuiOptions } from "./gui.ts";
export {
  PSXFrame,
  CRT,
  RES,
  type FrameOptions,
  type FrameView,
} from "./frame.ts";
export {
  COLOR_DEPTHS,
  DITHER_MODES,
  RESOLUTION_PRESETS,
  SCALE_MODES,
  type DitherMode,
  type ScaleMode,
} from "./presets.ts";
export {
  DEFAULT_BLIT,
  DEFAULT_FEATURES,
  composeBlitFragment,
  composeBlitVertex,
  composeFragment,
  composeVertex,
  type BlitFeatures,
  type Features,
} from "./shaders.ts";
