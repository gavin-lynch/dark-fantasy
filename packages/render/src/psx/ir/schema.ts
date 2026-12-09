// The names a shader chunk can declare, with their types: the uniform
// schema both backends read. GLSL prints the declarations from it; the TSL
// material binds a node under the same name (arrays: one node per element
// for uGteDir/uGteCol, a uniform array for uFade), and treats "bool" as a
// 0/1 float tested against 0.5.

export interface UniformDef {
  type: string;
  /** array length */
  n?: number;
}
export interface VaryingDef {
  type: string;
  /** not interpolated: every pixel of a face reads its first vertex's value */
  flat?: boolean;
  /** the TSL varying's value before the vertex stage writes it */
  init: number[];
}

export const UNIFORMS: Record<string, UniformDef> = {
  // the material model's shared state (one object per context)
  uResolution: { type: "vec2" },
  uJitter: { type: "float" },
  uWobbleAmp: { type: "vec3" },
  uWobbleTime: { type: "float" },
  uAmbient: { type: "vec3" },
  uLightColor: { type: "vec3" },
  uLightDir: { type: "vec3" },
  uPointPos: { type: "vec3" },
  uPointColor: { type: "vec3" },
  uPointRange: { type: "float" },
  uFogNear: { type: "float" },
  uFogFar: { type: "float" },
  uFogColor: { type: "vec3" },
  uFogTail: { type: "vec3" },
  uTime: { type: "float" },
  uGteDir: { type: "vec3", n: 3 },
  uGteCol: { type: "vec3", n: 3 },
  uSunK: { type: "float" },
  uAffine: { type: "float" },
  uFade: { type: "float", n: 24 },
  // per material
  uUnlit: { type: "bool" },
  uNoFog: { type: "bool" },
  uUseMap: { type: "bool" },
  uMap: { type: "sampler2D" },
  uColor: { type: "vec3" },
  uOpacity: { type: "float" },
  uScroll: { type: "vec2" },
  uRepeat: { type: "vec2" },
  uUvOff: { type: "vec2" },
  uAmbFloor: { type: "float" },
  uPrelit: { type: "float" },
  uWave: { type: "float" },
  uAlphaTest: { type: "float" },
  uOut: { type: "float" },
  uFogToBlack: { type: "float" },
  // the three-psx blit
  uScene: { type: "sampler2D" },
  uDither: { type: "float" },
  uDitherScale: { type: "float" },
  uDitherMode: { type: "int" },
  uColorLevels: { type: "float" },
  uBloom: { type: "float" },
  uBloomThreshold: { type: "float" },
  uContrast: { type: "float" },
  uSaturation: { type: "float" },
};

export const VARYINGS: Record<string, VaryingDef> = {
  vAffineUv: { type: "vec3", init: [0, 0, 1] },
  vUvP: { type: "vec2", init: [0, 0] },
  vLitW: { type: "vec4", init: [0, 0, 0, 1] },
  vLight: { type: "vec3", init: [0, 0, 0] },
  vFog: { type: "float", init: [0] },
  vFade: { type: "float", flat: true, init: [0] },
  vTile: { type: "vec4", flat: true, init: [0, 0, 1, 1] },
  vUv: { type: "vec2", init: [0, 0] },
};

export const ATTRIBUTES: Record<string, string> = {
  fade: "float",
  tile: "vec4",
};
