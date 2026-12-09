// The local ports each headless run serves the repo on: one per tool, so a bake, the golden suite and the
// smoke run can overlap on one machine without taking each other's server.
export const PORTS = {
  golden: 8182,
  bakeTextures: 8187,
  bakeGltf: 8188,
  bakeLevel: 8189,
  smoke: 8190,
  fingerprint: 8191,
} as const;
