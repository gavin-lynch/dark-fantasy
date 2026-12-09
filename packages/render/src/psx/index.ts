// lopoly — lo-fi + low-poly: a PS1-style three.js renderer.
// The host surface: the context, the frame, the looks and the CLUT
// authoring. The chunk composer behind them is ./compose/index.ts (shader
// assembly and feature gating, for tooling and tests). Design:
// docs/psx-engine-design.md (dark-fantasy repo).
export {
  PSXContext,
  renameAuthoredSlots,
  toAuthoredSlots,
  type ContextFeatureName,
  type ContextFeatures,
  type PSXMaterial,
  type PSXMaterialOptions,
  type PSXOptions,
  type PSXSharedUniforms,
} from "./context/context.ts";
export { rng, ps1Texture, type Ps1TextureOptions } from "./authoring/clut.ts";
export { pointSample } from "./core/texels.ts";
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
