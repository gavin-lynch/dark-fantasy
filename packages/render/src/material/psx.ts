// The psx door: the one file outside src/psx that enters it (check-deps
// walls the renderer). Its public names, re-exported for the rest of the
// render package and everything above it.
import "../color.ts";
export {
  CRT,
  LOOKS,
  PSXContext,
  PSXFrame,
  RES,
  pointSample,
  ps1Texture,
  renameAuthoredSlots,
  toAuthoredSlots,
} from "../psx/index.ts";
export type {
  ContextFeatureName,
  ContextFeatures,
  Look,
} from "../psx/index.ts";
