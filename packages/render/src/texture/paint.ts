// Colour helpers for canvas painters: a colour scaled brighter or darker, and two colours mixed,
// as the "#rrggbb" strings a 2d context's fillStyle takes.
import "../color.ts";
import * as THREE from "three";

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
