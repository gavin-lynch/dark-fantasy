// A painted page: regions [x, y, w, h] in pixels of a size x size canvas. pageUV(size) maps a point of a
// region, u across and v down it (0..1), to the texture's uv, whose v runs up.
export type Region = readonly number[];

export function pageUV(size: number) {
  return (reg: Region, u: number, v: number) => [
    (reg[0] + u * reg[2]) / size,
    1 - (reg[1] + v * reg[3]) / size,
  ];
}
