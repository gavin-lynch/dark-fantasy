// The layout of the knight's two 256 px pages, shared by the model's uvs and the painter.
export const TEX_SIZE = 256;
// page A (armour and cloth) and page B (helm, crest, plume, glowing eyes) regions [x, y, w, h]
export const PAGE_A = {
  torso: [0, 0, 128, 96],
  leg: [128, 0, 64, 96],
  arm: [192, 0, 64, 96],
  shaft: [128, 96, 64, 24],
  foot: [128, 120, 64, 40],
  gaunt: [192, 96, 64, 32],
  pauld: [192, 128, 64, 32],
  tasset: [192, 160, 64, 32],
  scarf: [0, 96, 64, 32],
  cloak: [0, 128, 64, 64],
  blade: [64, 96, 64, 32],
  scabbard: [64, 128, 64, 32],
  pouch: [64, 160, 32, 32],
  grip: [96, 160, 32, 32],
  gold: [64, 192, 32, 32],
  leather: [96, 192, 32, 32],
};
export const PAGE_B = {
  helm: [0, 0, 256, 128],
  plume: [128, 128, 128, 32],
  crest: [0, 160, 128, 32],
  eyes: [128, 160, 64, 32],
};
