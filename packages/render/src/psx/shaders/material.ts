// The material model, once: every vertex and fragment chunk of the PSX
// material as IR, for both backends. Each chunk opts in on a feature (the
// gate) and contributes declarations and a slice of main; GLSL prints the
// chosen chunks in list order (compose/glsl/compose.ts), TSL builds the
// same chunks into node graphs in the same order (compose/tsl/material.ts).
// The default feature set must still assemble exactly what three-psx ships
// (test/psx/parity.test.ts); everything else is dark-fantasy's own.
import type { Chunk } from "../ir/ir.ts";
import { alt, fn, gated, names, ops, raw } from "../ir/ir.ts";
import type { TslNode } from "../compose/tsl/nodes.ts";
import {
  If,
  array,
  float,
  screenCoordinate,
  select,
  vec2,
  vec3,
  viewportSize,
} from "../compose/tsl/nodes.ts";

// the PS1's screen-door matrix, the FADE chunk's own 16 values
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// the whole uniform head stays shared: v0's features branch at runtime (as
// three-psx did), so these declarations never change
export const VS_HEAD = [
  "uResolution",
  "uJitter",
  "uWobbleAmp",
  "uWobbleTime",
  "uAmbient",
  "uLightColor",
  "uLightDir",
  "uPointPos",
  "uPointColor",
  "uPointRange",
  "uFogNear",
  "uFogFar",
  "uUnlit",
  "uScroll",
  "uRepeat",
  "uTime",
];

// the GTE model proper: back colour plus three directionals (the sun scaled
// by the shared uSunK), floored per material, and the degenerate-normal
// guard the game needs when the snap crushes thin triangles. Directions
// point toward the light, as on the hardware.
const GTE = (into: string) => `
vec3 gteNormal = mat3(modelMatrix) * normal;
gteNormal = dot(gteNormal, gteNormal) > 1e-10
  ? normalize(gteNormal)
  : vec3(0.0, 1.0, 0.0);
${into} = max(
  uAmbient +
    uGteCol[0] * max(dot(gteNormal, uGteDir[0]), 0.0) * uSunK +
    uGteCol[1] * max(dot(gteNormal, uGteDir[1]), 0.0) +
    uGteCol[2] * max(dot(gteNormal, uGteDir[2]), 0.0),
  vec3(uAmbFloor));`;

export const VERTEX: Chunk[] = [
  {
    // the alias trick: a self-referential #define expands every modelMatrix
    // use to the composite transform, positions and normals alike, in every
    // lighting path. The preprocessor's disable rule leaves the inner
    // modelMatrix alone, and without USE_INSTANCING (three defines it only
    // for InstancedMesh) nothing expands at all. TSL reads the composite
    // through its modelMatrix builtin instead.
    id: "instancing",
    when: "instancing",
    decl: [
      raw(`
#ifdef USE_INSTANCING
#define modelMatrix (modelMatrix * instanceMatrix)
#endif`),
    ],
  },
  { id: "affine-varying", decl: names("vAffineUv") },
  {
    id: "gouraud-varying",
    when: "gouraud",
    unless: "gte3",
    decl: names("vLight"),
  },
  {
    id: "gte3-decl",
    when: "gte3",
    decl: names("uGteDir", "uGteCol", "uAmbFloor", "uSunK", "vLight"),
  },
  { id: "fog-varying", when: "fog", decl: names("vFog") },
  {
    id: "wobble-hash",
    when: "wobble",
    decl: [
      fn(`
float hash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
}`),
    ],
  },
  // the raw attribute: InstancedMesh's chain rewrites TSL's positionLocal,
  // and the wobble hash seeds from the raw position either way
  { id: "pos", ops: ops("vec3 pos = position;") },
  {
    // hold-frame vertex jitter: object-space crackle on still geometry (the
    // seed reads `position`, not the displaced `pos`)
    id: "wobble",
    when: "wobble",
    ops: ops(`
if (uWobbleAmp.x + uWobbleAmp.y + uWobbleAmp.z > 0.0) {
  vec3 seed = position * 37.0 + uWobbleTime;
  vec3 n = vec3(hash(seed.xyz), hash(seed.yzx), hash(seed.zxy)) - 0.5;
  pos += n * 2.0 * uWobbleAmp;
}`),
  },
  {
    id: "clip",
    unless: "wave",
    ops: ops(`
vec4 worldPos = modelMatrix * vec4(pos, 1.0);
vec4 clip = projectionMatrix * viewMatrix * worldPos;`),
  },
  {
    // the game's water: two sines in world space, so a plane swells like a
    // sea rather than flapping like a flag
    id: "wave",
    when: "wave",
    decl: names("uWave"),
    ops: ops(`
vec4 worldPos = modelMatrix * vec4(pos, 1.0);
if (uWave > 0.0) {
  worldPos.y +=
    (sin(uTime * 1.3 + worldPos.x * 0.55 + worldPos.z * 0.35) +
      sin(uTime * 0.9 - worldPos.x * 0.23 + worldPos.z * 0.71) * 0.6) *
    uWave;
}
vec4 clip = projectionMatrix * viewMatrix * worldPos;`),
  },
  {
    // the three-psx snap: a mix toward the snapped grid by uJitter, the
    // divide unguarded
    id: "snap",
    when: "snap",
    unless: "affineLight",
    ops: ops(`
if (uJitter > 0.0) {
  vec2 grid = uResolution * 0.5;
  vec2 snapped = floor(clip.xy / clip.w * grid + 0.5) / grid * clip.w;
  clip.xy = mix(clip.xy, snapped, uJitter);
}`),
  },
  {
    // the game's snap: binary (uSnap is 0 or 1, never a mix), and guarded
    // against clip.w <= 0: vertices behind the camera must not divide
    id: "snap-game",
    when: "snap",
    also: "affineLight",
    ops: ops(`
if (uJitter > 0.5 && clip.w > 0.0) {
  vec2 grid = uResolution * 0.5;
  clip.xy = floor(clip.xy / clip.w * grid + 0.5) / grid * clip.w;
}`),
  },
  { id: "position", ops: ops("gl_Position = clip;") },
  {
    // the three-psx uv: the texture repeat rides the shader, the scroll is
    // a multiply-add, and the affine stream carries uv·w
    id: "affine",
    when: "affine",
    unless: ["uvOff", "affineLight"],
    ops: ops(
      "vAffineUv = vec3((uv * uRepeat + uScroll * uTime) * clip.w, clip.w);"
    ),
  },
  {
    // the game's uv nudge, under the same multiply-add: the decal slides,
    // the flicker shoves the whole torchlit wall a texel, nothing moves
    id: "affine-nudge",
    when: "affine",
    also: "uvOff",
    unless: "affineLight",
    decl: names("uUvOff"),
    ops: ops(
      "vAffineUv = vec3((uv * uRepeat + uScroll * uTime + uUvOff) * clip.w, clip.w);"
    ),
  },
  {
    // the game's own uv arithmetic: no uRepeat (its geometry bakes uv scale
    // in the DCC tool), the nudge term always present, and the raw uv2
    // shipped alongside as the perspective-correct fallback for uAffine = 0
    id: "affine-game",
    when: "affine",
    also: "affineLight",
    decl: names("uUvOff", "vUvP"),
    ops: ops(`
vec2 uv2 = uv + uScroll * uTime + uUvOff;
vAffineUv = vec3(uv2 * clip.w, clip.w);
vUvP = uv2;`),
  },
  {
    // the three-psx lighting: one directional, and the point light as a
    // guarded branch inside the lit path
    id: "gouraud",
    when: "gouraud",
    unless: "gte3",
    ops: ops(
      `
if (uUnlit) {
  vLight = vec3(1.0);
} else {
  vec3 worldNormal = normalize(mat3(modelMatrix) * normal);
  float diff = max(dot(worldNormal, -uLightDir), 0.0);
  vLight = hold(uAmbient + uLightColor * diff, litDir);
  $pointLight;
}`,
      {
        pointLight: [
          gated(
            { when: "pointLight" },
            ops(`
if (uPointRange > 0.0) {
  vec3 toLight = uPointPos - worldPos.xyz;
  float dist = length(toLight);
  float att = clamp(1.0 - dist / uPointRange, 0.0, 1.0);
  att *= att;
  float pdiff = max(dot(worldNormal, toLight / max(dist, 0.001)), 0.0);
  vLight += uPointColor * att * mix(0.35, 1.0, pdiff);
}`)
          ),
        ],
      }
    ),
  },
  {
    // the classic-path GTE trio: the game model's lighting maths, landing in
    // the plain perspective-correct vLight (no w packed, no swim)
    id: "gte3",
    when: "gte3",
    tsl: { rebind: { gteNormal: "safeNormal" } },
    ops: ops(`
if (uUnlit) {
  vLight = vec3(1.0);
} else {
${GTE("vLight")}
}`),
  },
  {
    // the game model: one integrated tail, as the hardware was. Lit and fog
    // are computed per vertex, then packed with w so the rasteriser's
    // perspective interpolation becomes the swim. The prelit branch needs
    // three's USE_COLOR (vertexColors on the material) to declare `color`.
    id: "affine-light-decl",
    when: "affineLight",
    decl: names(
      "uGteDir",
      "uGteCol",
      "uAmbFloor",
      "uSunK",
      "uPrelit",
      "uNoFog",
      "uFogTail",
      "vLitW"
    ),
  },
  {
    id: "affine-light",
    when: "affineLight",
    tsl: { bind: ["fog"], rebind: { gteNormal: "safeNormal" } },
    ops: ops(`
vec3 lit;
if (uUnlit) {
  lit = vec3(1.0);
} else if (uPrelit > 0.5) {
#ifdef USE_COLOR
  lit = color.rgb;
#else
  lit = vec3(1.0);
#endif
} else {
${GTE("lit")}
}
float viewDepth = -(viewMatrix * worldPos).z;
float fog = uNoFog ? 0.0 : uFogTail.x * hold(clamp((viewDepth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0), near)
  + (1.0 - uFogTail.x) * hold(clamp((viewDepth - uFogTail.y) / (uFogTail.z - uFogTail.y), 0.0, 1.0), tail);
vLitW = vec4(lit, fog) * clip.w;`),
  },
  {
    // the game's occlusion fade: the authoring tool bakes a group index into
    // each face's `fade` attribute; the shared uFade array carries one level
    // per group (walls and roofs that get in the player's way), and `flat`
    // keeps the group's index from interpolating across an edge
    id: "fade",
    when: "fade",
    decl: names("fade", "uFade", "vFade"),
    ops: ops("vFade = fade > 0.5 ? uFade[int(fade + 0.5)] : 0.0;"),
  },
  {
    // the game's atlas window: each face carries its tile's rect, vec4
    // (offset, size) inside the one combined CLUT page, as a `tile`
    // attribute; flat because all four corners of a tile are the same rect
    id: "tile",
    when: "tile",
    decl: names("tile", "vTile"),
    ops: ops("vTile = tile;"),
  },
  {
    // the three-psx fog: radial eye distance, one linear band
    id: "fog",
    when: "fog",
    unless: "fogTail",
    ops: ops(`
float depth = length((viewMatrix * worldPos).xyz);
vFog = clamp((depth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);`),
  },
  { id: "fog-tail-decl", when: "fogTail", decl: names("uFogTail") },
  {
    // the game's fog is linear screen depth (-vp.z), not radial: hills at a
    // given map distance fade the same amount wherever they stand
    id: "fog-tail",
    when: "fog",
    also: "fogTail",
    ops: ops(`
float depth = -(viewMatrix * worldPos).z;
vFog = uFogTail.x * hold(clamp((depth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0), near)
  + (1.0 - uFogTail.x) * hold(clamp((depth - uFogTail.y) / (uFogTail.z - uFogTail.y), 0.0, 1.0), tail);`),
  },
];

export const FS_HEAD = [
  "uMap",
  "uColor",
  "uFogColor",
  "uUseMap",
  "uOpacity",
  "uNoFog",
];

export const FRAGMENT: Chunk[] = [
  { id: "affine-varying", decl: names("vAffineUv") },
  {
    id: "gouraud-varying",
    when: "gouraud",
    unless: "gte3",
    decl: names("vLight"),
  },
  { id: "gte3-varying", when: "gte3", decl: names("vLight") },
  { id: "fog-varying", when: "fog", decl: names("vFog") },
  { id: "blend-decl", when: "blend", decl: names("uOut", "uFogToBlack") },
  { id: "fade-varying", when: "fade", decl: names("vFade") },
  {
    // the dissolve proper: a 4x4 ordered dither (the PS1's screen-door
    // semi-transparency for things that can't blend), decided before
    // anything is sampled so faded-out pixels cost no texture read. TSL's
    // screenCoordinate is y-down and the table is indexed y-up (gl_FragCoord),
    // so the graph flips it back; it has no int arrays, so the matrix is
    // floats read through element().
    id: "fade",
    when: "fade",
    ops: [
      alt(
        `
if (vFade > 0.0) {
  ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
  int m[16] = int[16](${BAYER.join(", ")});
  if (vFade * 16.0 > float(m[q.x + q.y * 4]) + 0.5) discard;
}`,
        (scope) => {
          const vFade = scope.get("vFade") as TslNode;
          const fragYUp = vec2(
            screenCoordinate.x,
            viewportSize.y.sub(screenCoordinate.y)
          );
          const cellXY = fragYUp.mod(4.0);
          const cell = cellXY.x.toInt().add(cellXY.y.toInt().mul(4));
          const matrix = array(BAYER.map((v) => float(v)));
          If(vFade.greaterThan(0.0), () => {
            vFade
              .mul(16.0)
              .greaterThan(matrix.element(cell).add(0.5))
              .discard();
          });
        }
      ),
    ],
  },
  {
    id: "affine",
    when: "affine",
    unless: "affineLight",
    tsl: { names: { uv: "psxUv" } },
    ops: ops("vec2 uv = vAffineUv.xy / vAffineUv.z;"),
  },
  {
    // the game's divide, at runtime: uAffine is a uniform switched globally,
    // so both sampling paths live in one shader
    id: "affine-game",
    when: "affine",
    also: "affineLight",
    decl: names("uAffine", "vUvP"),
    tsl: { names: { uv: "psxUv" } },
    ops: ops("vec2 uv = uAffine > 0.5 ? vAffineUv.xy / vAffineUv.z : vUvP;"),
  },
  { id: "tile-varying", when: "tile", decl: names("vTile") },
  {
    // the window: fractional uv repetition stays inside this face's tile, so
    // a 1x1 floor quad with repeat 12 tiles within one atlas rect
    id: "tile",
    when: "tile",
    tsl: { rebind: { uv: "psxUvTiled" } },
    ops: ops("uv = vTile.xy + fract(uv) * vTile.zw;"),
  },
  {
    // uUseMap is fixed when a TSL material is made (no material swaps
    // between mapped and flat), so the graph keeps one side
    id: "sample",
    tsl: { bind: ["tex"] },
    ops: ops("vec4 tex = uUseMap ? texture2D(uMap, uv) : vec4(1.0);"),
  },
  {
    // the PS1's "colour 0 is see-through": three-psx's fixed threshold, which
    // the parity contract pins for the default assembly
    id: "cutout",
    unless: "alphaTest",
    ops: ops("if (tex.a < 0.3) discard;"),
  },
  {
    // the game cutout: one uniform threshold per material (decals and
    // sprites want their own edge, authored in the page)
    id: "alpha-test",
    when: "alphaTest",
    decl: names("uAlphaTest"),
    ops: ops("if (tex.a < uAlphaTest) discard;"),
  },
  {
    id: "colour",
    when: "gouraud",
    unless: "gte3",
    ops: ops("vec3 color = tex.rgb * uColor * vLight;"),
  },
  {
    id: "colour-gte3",
    when: "gte3",
    ops: ops("vec3 color = tex.rgb * uColor * vLight;"),
  },
  {
    // the game model's fragment side: undo the w the GTE never applied, per
    // pixel, the same divide the affine uv already does
    id: "affine-light-decl",
    when: "affineLight",
    decl: names("uOut", "uFogToBlack", "vLitW"),
  },
  {
    id: "affine-light",
    when: "affineLight",
    tsl: { bind: ["lf"] },
    ops: ops(`
vec4 lf = vLitW / vAffineUv.z;
vec3 color = tex.rgb * uColor * lf.rgb;`),
  },
  {
    id: "fog",
    when: "fog",
    unless: "blend",
    ops: ops("if (!uNoFog) color = mix(color, uFogColor, vFog);"),
  },
  {
    // the semi-transparency modes blend against what is already in the
    // framebuffer, so fog must darken toward black, not tint toward haze
    id: "fog-blend",
    when: "fog",
    also: "blend",
    ops: ops(`
if (!uNoFog)
  color = uFogToBlack > 0.5
    ? color * (1.0 - vFog)
    : mix(color, uFogColor, vFog);`),
  },
  {
    // the game's fog: runtime tint-or-blacken (the blend modes live in the
    // model itself), reading the affine fog back out of the packed varying
    id: "affine-light-fog",
    when: "affineLight",
    ops: ops(`
color = uFogToBlack > 0.5
  ? color * (1.0 - lf.a)
  : mix(color, uFogColor, lf.a);`),
  },
  {
    id: "out",
    unless: ["blend", "affineLight"],
    ops: ops("gl_FragColor = vec4(color, uOpacity * tex.a);"),
  },
  {
    // the blend output: the fixed alpha (0.5 for 'half', 1 for add/sub)
    // replaces the texel multiply, the hardware's B/2+F/2 register
    id: "out-blend",
    when: "blend",
    ops: ops("gl_FragColor = vec4(color, uOut);"),
  },
  {
    // the game's output: the clamp to display range (the model carries 2x
    // lighting headroom), the NaN guard (thin triangles squeezed by the
    // snap) and the fixed blend alpha. A vec3 != compares to one bool in
    // GLSL but per component in TSL, so the guard is an equality select there.
    id: "out-game",
    when: "affineLight",
    tsl: { rebind: { color: "clamped" } },
    ops: ops(
      `
color = clamp(color, 0.0, 1.0);
$nanGuard;
gl_FragColor = vec4(color, uOut);`,
      {
        nanGuard: [
          alt("if (color != color) color = vec3(0.0);", (scope) => {
            const c = scope.get("color") as TslNode;
            scope.set("color", select(c.equal(c), c, vec3(0.0)));
          }),
        ],
      }
    ),
  },
];
