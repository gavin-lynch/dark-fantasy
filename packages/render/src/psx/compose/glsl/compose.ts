// The GLSL, assembled: the chunk tables of shaders/ printed for one feature
// set (ir/glsl.ts), declarations then main, in table order. Feature types
// and gating live in core/features.ts (D3 public surface).
import type { BlitFeatures, Features } from "../../core/features.ts";
import { DEFAULT_BLIT, DEFAULT_FEATURES } from "../../core/features.ts";
import { assemble } from "../../ir/glsl.ts";
import { BLIT, BLIT_HEAD, BLIT_VERTEX } from "../../shaders/blit.ts";
import { FRAGMENT, FS_HEAD, VERTEX, VS_HEAD } from "../../shaders/material.ts";

export type { BlitFeatures, Features, Gate } from "../../core/features.ts";
export {
  DEFAULT_BLIT,
  DEFAULT_FEATURES,
  effectiveFeatures,
  gateOn,
} from "../../core/features.ts";

// program cache keyed by the feature set (the strings are pure, so one map
// serves every context)
const cache = new Map<string, string>();

const cached = (key: string, make: () => string): string => {
  const hit = cache.get(key);
  if (hit) {
    return hit;
  }
  const src = make();
  cache.set(key, src);
  return src;
};

export function composeVertex(features: Features = DEFAULT_FEATURES): string {
  return cached(`v:${JSON.stringify(features)}`, () =>
    assemble(VS_HEAD, VERTEX, features, "vertex")
  );
}

export function composeFragment(features: Features = DEFAULT_FEATURES): string {
  return cached(`f:${JSON.stringify(features)}`, () =>
    assemble(FS_HEAD, FRAGMENT, features, "fragment")
  );
}

export function composeBlitFragment(
  features: BlitFeatures = DEFAULT_BLIT
): string {
  return cached(`b:${JSON.stringify(features)}`, () =>
    assemble(BLIT_HEAD, BLIT, features, "fragment")
  );
}

export function composeBlitVertex(): string {
  return BLIT_VERTEX;
}
