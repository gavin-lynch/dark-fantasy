// What the golden pages share, imported by the generated pages from the repo server: the checker texture, the
// fixed moment of the cube's orbit, and the error line each page POSTs home to the collector.
import * as THREE from "three";

// one fixed moment of the example's orbit, no clock, no rAF
export const T = 4.2;

/** an 8x8 checkerboard of a and b on a 64px canvas; `nearest` samples it texel-exact (no mips, no colour space) */
export function checker(
  a: string,
  b: string,
  { nearest = false } = {}
): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        g.fillStyle = (x + y) % 2 ? a : b;
        g.fillRect(x * 8, y * 8, 8, 8);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  if (nearest) {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.NoColorSpace;
  }
  return t;
}

/** a page's error line home: POSTs "key: msg" to the collector's /err */
export const reporter = (collect: number, key: string) => (msg: string) =>
  fetch(`http://localhost:${collect}/err?k=${key}`, {
    method: "POST",
    body: `${key}: ${msg}`,
  }).catch(() => undefined);
