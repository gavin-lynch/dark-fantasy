// lopoly — lo-fi + low-poly: a PS1-style three.js renderer.
// Phase 0: the instance context and chunk-composed shaders, ported faithful
// from three-psx (MIT, codedgar); the dark-fantasy feature set lands on top
// in later steps. Design: docs/psx-engine-design.md (dark-fantasy repo).
export {
  PSXContext,
  applyDrawFlags,
  renameAuthoredSlots,
  type ContextFeatureName,
  type ContextFeatures,
  type PSXMaterial,
  type PSXMaterialOptions,
  type PSXOptions,
  type PSXSharedUniforms,
} from "./context/context.ts";
export { rng, ps1Texture, type Ps1TextureOptions } from "./authoring/clut.ts";
export {
  PSXFrame,
  RES,
  type FrameFeatureName,
  type FrameFeatures,
  type FrameOptions,
  type FrameView,
} from "./passes/graph.ts";
export {
  COLOR_DEPTHS,
  CRT,
  DITHER_MODES,
  LOOKS,
  RESOLUTION_PRESETS,
  SCALE_MODES,
  type CrtLook,
  type DitherMode,
  type FogShape,
  type Look,
  type ScaleMode,
} from "./presets/looks.ts";
export {
  DEFAULT_BLIT,
  DEFAULT_FEATURES,
  composeBlitFragment,
  composeBlitVertex,
  composeFragment,
  composeVertex,
  type BlitFeatures,
  type Features,
} from "./compose/glsl/compose.ts";
export type { Gate } from "./core/features.ts";
export { effectiveFeatures, gateOn } from "./core/features.ts";
