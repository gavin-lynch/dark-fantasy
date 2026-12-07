// Canvas-painted textures, the way the hardware sampled them: nearest
// filtering, no mipmaps, no colour-space conversion, and the 2d context kept
// on userData.g for painters that redraw in place.
import "../color.ts";
import * as THREE from "three";

/** a canvas of this size and its 2d context; readback (the default) tells the browser the
 * painter reads its pixels back (getImageData, ps1Texture), so it keeps them on the CPU */
export function canvas2d(
  width: number,
  height: number,
  who: string,
  readback = true
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = readback
    ? canvas.getContext("2d", { willReadFrequently: true })
    : canvas.getContext("2d");
  if (!g) {
    throw new Error(`${who}: no 2d canvas context`);
  }
  return { canvas, g };
}

export function canvasTex(
  width: number,
  height: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  { repeat = true } = {}
) {
  const { canvas, g } = canvas2d(width, height, "canvasTex");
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
