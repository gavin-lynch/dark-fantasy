// The classic backend's material factory: a ShaderMaterial assembled from
// the feature chunks (docs D3), its per-material uniforms beside the
// context's shared ones (by reference). tsl's twin is compose/tsl/material.ts.
import * as THREE from "three";
import {
  composeFragment,
  composeVertex,
  DEFAULT_FEATURES,
} from "../compose/glsl/compose.ts";
import type { Features } from "../core/features.ts";
import { deriveFeatures } from "../core/shared.ts";
import type { PSXMaterialOptions, PSXSharedUniforms } from "../core/shared.ts";
import { applyDrawFlags } from "./gltf.ts";
import { contextUniforms } from "./state.ts";

export function glMaterial(
  shared: PSXSharedUniforms,
  opts: PSXMaterialOptions
): THREE.ShaderMaterial {
  const {
    map = null,
    color = 0xff_ff_ff,
    unlit = false,
    noFog = false,
    opacity = 1.0,
    scroll = [0, 0],
    wave = 0,
    doubleSide = false,
    blend = null,
    amb = 0,
    prelit = false,
    vertexColors = false,
    alphaTest,
    uvOff,
    sunK,
    affine,
    filter = true,
  } = opts;
  if (map && filter) {
    // the PS1 filtered nothing and did not decode colour: nearest texels,
    // no mipmaps, no sRGB (the blit pass does no re-encode either)
    map.magFilter = THREE.NearestFilter;
    map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.NoColorSpace;
    map.needsUpdate = true;
  }

  const active: Features = { ...DEFAULT_FEATURES, ...deriveFeatures(opts) };
  const mat = new THREE.ShaderMaterial({
    vertexShader: composeVertex(active),
    fragmentShader: composeFragment(active),
    transparent: opacity < 1 || blend !== null,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    // the prelit mode reads three's USE_COLOR vertex attribute
    vertexColors: prelit || vertexColors,
    uniforms: {
      uMap: { value: map },
      uUseMap: { value: !!map },
      uColor: { value: new THREE.Color(color) },
      uUnlit: { value: unlit },
      uNoFog: { value: noFog },
      uOpacity: { value: opacity },
      uScroll: { value: new THREE.Vector2(...scroll) },
      uWave: { value: wave },
      uRepeat: {
        value: map ? map.repeat.clone() : new THREE.Vector2(1, 1),
      },
      // the blend-mode pair: B/2+F/2 writes 0.5 into the fixed output
      // alpha; add/sub tint toward black instead of toward the haze
      uOut: { value: blend === "half" ? 0.5 : 1 },
      uFogToBlack: { value: blend === "add" || blend === "sub" ? 1 : 0 },
      uAmbFloor: { value: amb },
      uPrelit: { value: prelit ? 1 : 0 },
      uAlphaTest: { value: alphaTest ?? 0.5 },
      uUvOff: { value: new THREE.Vector2(...(uvOff ?? [0, 0])) },
      // the game's per-material sun (its own { value } handle, driven by
      // the day/night cycle) and the runtime affine switch
      uSunK: sunK ?? shared.sunK,
      uAffine: affine === false ? { value: 0 } : shared.affine,
      // shared by reference — context updates propagate to every material
      ...contextUniforms(shared),
    },
  });
  if (blend) {
    // the hardware drew these straight onto the framebuffer: no depth
    // writes (transparent things never occluded), and B-F as
    // dst - src — the PS1's own subtraction order
    mat.depthWrite = false;
    if (blend === "add") {
      mat.blending = THREE.AdditiveBlending;
    } else if (blend === "sub") {
      mat.blending = THREE.CustomBlending;
      mat.blendEquation = THREE.ReverseSubtractEquation;
      mat.blendSrc = THREE.OneFactor;
      mat.blendDst = THREE.OneFactor;
    }
  }
  applyDrawFlags(mat, opts);
  return mat;
}
