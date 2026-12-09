// The light: endless dusk, kept bright. A big silver moon to the north-west, over the keep's left
// shoulder; a strong blue sky light; a peach afterglow filling in from the south so faces turned
// from the moon still read clearly; warm lantern and fire light on top. (SUN is the moon.)
import * as THREE from "three";

export const SUN = new THREE.Vector3(-0.5, 0.62, -0.6).normalize();
export const LIGHT = {
  sun: new THREE.Color("#eef0ff"),
  sunK: 1.05,
  sky: new THREE.Color("#88a6e6"),
  skyK: 1.08,
  fillDir: new THREE.Vector3(0.45, 0.4, 0.8).normalize(),
  fill: new THREE.Color("#f4a88c"),
  fillK: 0.42,
  bounce: new THREE.Color("#7a6a7a"),
  bounceK: 0.2,
  // moonlight through a window: a cool blue that reaches 4 units in
  window: { col: { r: 0.55, g: 0.62, b: 0.95 }, k: 0.2, r: 4 },
};
// dawn, once the bells ring again: a low sun in the east, a clear blue sky light, a warm fill
export const DAWN_SUN = new THREE.Vector3(0.78, 0.3, 0.32).normalize();
export const DAWN = {
  sun: new THREE.Color("#ffd49a"),
  sunK: 1.05,
  sky: new THREE.Color("#a8c4f4"),
  skyK: 1.0,
  fill: new THREE.Color("#ffb48a"),
  fillK: 0.3,
};
