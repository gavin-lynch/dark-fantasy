// Colour helpers for canvas painters: a colour scaled brighter or darker, and two colours mixed,
// as the strings a 2d context's fillStyle takes ("rgb(...)" clamped per channel, or "#rrggbb").
import "../color.ts";
import * as THREE from "three";

export const shadeRgb = (
  hex: THREE.ColorRepresentation | undefined,
  factor = 1
) => {
  const color = new THREE.Color(hex).multiplyScalar(factor);
  return `rgb(${Math.trunc(Math.min(255, color.r * 255))},${Math.trunc(Math.min(255, color.g * 255))},${Math.trunc(
    Math.min(255, color.b * 255)
  )})`;
};

export const shadeHex = (
  hex: THREE.ColorRepresentation | undefined,
  factor: number
) => {
  const color = new THREE.Color(hex);
  color.multiplyScalar(factor);
  return `#${color.getHexString()}`;
};
export const mixHex = (
  a: THREE.ColorRepresentation | undefined,
  b: THREE.ColorRepresentation | undefined,
  t: number
) => {
  const color = new THREE.Color(a).lerp(new THREE.Color(b), t);
  return `#${color.getHexString()}`;
};
