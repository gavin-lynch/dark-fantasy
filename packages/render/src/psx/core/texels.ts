// The PSX contract for texels: the PS1 filtered nothing and decoded no
// colour, so every sampled map and every internal target is nearest (or,
// for the soft passes, linear), unmipped and colour-space free.
import * as THREE from "three";

/** point sampling on any texture: nearest texels, no mips, no sRGB, and
 * the wrap when one is asked for */
export function pointSample<T extends THREE.Texture>(
  tex: T,
  wrap?: THREE.Wrapping
): T {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (wrap !== undefined) {
    tex.wrapS = wrap;
    tex.wrapT = wrap;
  }
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** an internal render target: one filter both ways, no mips, no colour
 * space, and a depth buffer only where a scene is drawn into it */
export const psxTarget = (
  width: number,
  height: number,
  filter: THREE.MagnificationTextureFilter,
  depthBuffer: boolean
) =>
  new THREE.WebGLRenderTarget(width, height, {
    minFilter: filter,
    magFilter: filter,
    depthBuffer,
    generateMipmaps: false,
    colorSpace: THREE.NoColorSpace,
  });
