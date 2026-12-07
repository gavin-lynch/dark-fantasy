// Canvas-painted textures, the way the hardware sampled them: nearest
// filtering, no mipmaps, no colour-space conversion, and the 2d context kept
// on userData.g for painters that redraw in place.
import "../color.ts";
import * as THREE from "three";

export function canvasTex(
  width: number,
  height: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  { repeat = true } = {}
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) {
    throw new Error("canvasTex: no 2d canvas context");
  }
  draw(g, width, height);
  return texFromCanvas(canvas, repeat);
}
export function texFromCanvas(canvas: HTMLCanvasElement, repeat = false) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  const wrap = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.wrapS = wrap;
  texture.wrapT = wrap;
  texture.colorSpace = THREE.NoColorSpace;
  texture.userData.g = canvas.getContext("2d");
  return texture;
}
