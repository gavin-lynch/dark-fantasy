// The chunk composer: the GLSL assembly behind every material and blit, and
// the feature gating that decides which chunks compile in (docs D3). Host
// code draws through PSXContext; this surface is for tooling and tests.
export {
  DEFAULT_BLIT,
  DEFAULT_FEATURES,
  composeBlitFragment,
  composeBlitVertex,
  composeFragment,
  composeVertex,
  type BlitFeatures,
  type Features,
} from "./glsl/compose.ts";
export type { Gate } from "../core/features.ts";
export { effectiveFeatures, gateOn } from "../core/features.ts";
