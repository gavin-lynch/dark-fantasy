import "../color.ts";
import { psxContext } from "./context.ts";

// Shared uniforms (the same objects in every material, so one change reaches
// all of them): a live view over the context's shared state.
export const uniforms = {
  get uRes() {
    return psxContext().shared.resolution;
  }, // the snap grid is the frame's own pixel grid
  get uSnap() {
    return psxContext().shared.jitter;
  },
  get uAffine() {
    return psxContext().shared.affine;
  },
  get uTime() {
    return psxContext().shared.time;
  },
  get uFogColor() {
    return psxContext().shared.fogColor;
  },
  get uFogNear() {
    return psxContext().shared.fogNear;
  },
  get uFogFar() {
    return psxContext().shared.fogFar;
  },
  get uFogTail() {
    return psxContext().shared.fogTail;
  }, // (share of the near fog, tail start, tail end): far hills fade in layers
  get uAmbient() {
    return psxContext().shared.ambient;
  }, // the GTE "back colour"
  get uLightDir() {
    return psxContext().shared.gteDirs;
  },
  get uLightCol() {
    return psxContext().shared.gteCols;
  },
  get uFade() {
    return psxContext().shared.fade;
  }, // per fade group: 0 solid .. 1 gone (walls and roofs that get in the way)
};
