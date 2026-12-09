// The PS1's own 4x4 ordered-dither table: the CLUT cut's bias, the FADE
// chunk's screen door, and the blit shader's GLSL twin.
export const BAYER4: readonly number[] = [
  0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5,
];
