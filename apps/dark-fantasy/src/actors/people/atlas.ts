// The layout of a person's page, shared by the painter and the geometry's uvs: regions in 64
// layout units, drawn at 2x on a 128 px canvas.
export const ATLAS_UNITS = 64; // atlas layout units; the canvas is drawn at 2x (128 px) for finer detail
export const TEX = 128;
// texture atlas regions in layout units: [x, y, w, h]
export const REGIONS = {
  head: [0, 0, 32, 16],
  torso: [0, 16, 32, 24],
  hips: [0, 40, 32, 12],
  hair: [0, 52, 32, 12],
  upper: [32, 0, 16, 14],
  fore: [32, 14, 16, 18],
  thigh: [48, 0, 16, 14],
  shin: [48, 14, 16, 18],
  bag: [32, 32, 16, 16],
  hat: [48, 32, 16, 16],
  collar: [32, 48, 32, 8],
};
