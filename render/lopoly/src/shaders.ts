// The GLSL, as chunks. Each fragment contributes declarations (`decl`) and a
// slice of main (`stmt`), and opts in on a feature name; compose() emits the
// fragments whose features are on, in list order. The default feature set
// assembles — modulo comments and whitespace — exactly the shaders shipped
// by three-psx (MIT, codedgar): the port starts faithful, and the
// dark-fantasy features (prelit, tiled atlases, fade, blend modes, the CRT)
// land as new fragments in later steps (docs/psx-engine-design.md, D3).
export interface Features {
  /** hold-frame vertex jitter: object-space crackle on still geometry */
  wobble: boolean;
  /** vertex snapping to the low-res pixel grid: the wobble when things move */
  snap: boolean;
  /** the uv*w affine trick: textures swim across big polygons */
  affine: boolean;
  /** uv drift over time (water, rain) */
  scroll: boolean;
  /** per-vertex light: ambient + one directional (with a runtime unlit branch) */
  gouraud: boolean;
  /** one per-vertex point light with quadratic falloff (the lamp pools) */
  pointLight: boolean;
  /** per-vertex depth fog */
  fog: boolean;
  /** PS1 semi-transparency: the B/2+F/2 / B+F / B-F hardware modes (the
   * final alpha becomes uOut and fog can fall to black instead of colour) */
  blend: boolean;
  /** two-band fog: a near cue plus a long thin tail, so distant hills
   * fade in layers (the game's landscape depth) */
  fogTail: boolean;
  /** the game's GTE lighting: back colour + three directional lights with
   * a per-material floor (the sun carries the shared uSunK) — replaces the
   * single-light gouraud path, and the point light, when on */
  gte3: boolean;
  /** the game's model proper: light and fog interpolated affinely like
   * everything else (they swim with the texture), vertex colour as a
   * lighting mode, and the two-band fog — implies affine, replaces the
   * gouraud/pointLight/fog/blend shader paths with the game's own */
  affineLight: boolean;
  /** world-space vertex sway over time (water planes, flags, grass) */
  wave: boolean;
  /** per-face fade group via the `fade` attribute: as the shared uFade
   * array rises for a group, those faces stipple-dissolve — the game's
   * occluding walls and roofs vanishing as the player walks behind them */
  fade: boolean;
  /** texture-window the uv into an atlas tile: the `tile` attribute
   * vec4 (offset, size) per face, so one CLUT page serves a whole level;
   * implies affine (it windows the affine uv) */
  tile: boolean;
  /** per-material alpha cutout uniform instead of three-psx's fixed 0.3
   * threshold (the game's decal and sprite edges want their own) */
  alphaTest: boolean;
  /** a per-material uv offset added under the scroll term (the game's
   * decal placement and torch-flicker, no geometry touched) */
  uvOff: boolean;
  /** draw through three's InstancedMesh: every modelMatrix read (position,
   * normal, every lighting path) becomes modelMatrix * instanceMatrix —
   * the game's own order. Inert unless three defines USE_INSTANCING, which
   * it does exactly when the material lands on an InstancedMesh. */
  instancing: boolean;
}

export const DEFAULT_FEATURES: Features = {
  wobble: true,
  snap: true,
  affine: true,
  scroll: true,
  gouraud: true,
  pointLight: true,
  fog: true,
  blend: false,
  fogTail: false,
  gte3: false,
  affineLight: false,
  wave: false,
  fade: false,
  tile: false,
  alphaTest: false,
  uvOff: false,
  instancing: false,
};

export interface BlitFeatures {
  bloom: boolean;
  grade: boolean;
  dither: boolean;
}

export const DEFAULT_BLIT: BlitFeatures = {
  bloom: true,
  grade: true,
  dither: true,
};

interface Fragment extends Gate {
  /** top-of-shader text: uniforms, varyings, helper functions */
  decl?: string;
  /** one slice of the main body */
  stmt?: string;
  /** the fragment shader's main is assembled with slightly different shape */
}

// the whole uniform block stays shared: v0's features branch at runtime (as
// three-psx did), so declarations never change; compile-time omission comes
// with the dark-fantasy defines, when decls move into their fragments
const VS_UNIFORMS = `
uniform vec2 uResolution;
uniform float uJitter;
uniform vec3 uWobbleAmp;
uniform float uWobbleTime;
uniform vec3 uAmbient;
uniform vec3 uLightColor;
uniform vec3 uLightDir;
uniform vec3 uPointPos;
uniform vec3 uPointColor;
uniform float uPointRange;
uniform float uFogNear;
uniform float uFogFar;
uniform bool uUnlit;
uniform vec2 uScroll;
uniform vec2 uRepeat;
uniform float uTime;`;

const VERTEX: Fragment[] = [
  {
    // the alias trick: a self-referential #define expands every modelMatrix
    // use to the composite transform, positions and normals alike, in every
    // lighting path — one chunk instead of a variant per statement. The
    // preprocessor's disable rule leaves the inner modelMatrix alone (the
    // uniform three already declared), and without USE_INSTANCING — which
    // three defines only for InstancedMesh — nothing expands at all.
    when: "instancing",
    decl: `
#ifdef USE_INSTANCING
#define modelMatrix (modelMatrix * instanceMatrix)
#endif`,
  },
  { decl: "varying vec3 vAffineUv;" },
  { when: "gouraud", unless: "gte3", decl: "varying vec3 vLight;" },
  {
    when: "gte3",
    decl: `
uniform vec3 uGteDir[3];
uniform vec3 uGteCol[3];
uniform float uAmbFloor;
uniform float uSunK;
varying vec3 vLight;`,
  },
  { when: "fog", decl: "varying float vFog;" },
  {
    when: "wobble",
    decl: `
float hash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
}`,
  },
  { stmt: "vec3 pos = position;" },
  {
    when: "wobble",
    stmt: `
if (uWobbleAmp.x + uWobbleAmp.y + uWobbleAmp.z > 0.0) {
  vec3 seed = position * 37.0 + uWobbleTime;
  vec3 n = vec3(hash(seed.xyz), hash(seed.yzx), hash(seed.zxy)) - 0.5;
  pos += n * 2.0 * uWobbleAmp;
}`,
  },
  {
    unless: "wave",
    stmt: `
vec4 worldPos = modelMatrix * vec4(pos, 1.0);
vec4 clip = projectionMatrix * viewMatrix * worldPos;`,
  },
  {
    // the game's water: two sines in world space, so a plane swells like
    // a sea rather than flapping like a flag
    when: "wave",
    decl: "uniform float uWave;",
    stmt: `
vec4 worldPos = modelMatrix * vec4(pos, 1.0);
if (uWave > 0.0) {
  worldPos.y +=
    (sin(uTime * 1.3 + worldPos.x * 0.55 + worldPos.z * 0.35) +
      sin(uTime * 0.9 - worldPos.x * 0.23 + worldPos.z * 0.71) * 0.6) *
    uWave;
}
vec4 clip = projectionMatrix * viewMatrix * worldPos;`,
  },
  {
    when: "snap",
    unless: "affineLight",
    stmt: `
if (uJitter > 0.0) {
  vec2 grid = uResolution * 0.5;
  vec2 snapped = floor(clip.xy / clip.w * grid + 0.5) / grid * clip.w;
  clip.xy = mix(clip.xy, snapped, uJitter);
}`,
  },
  {
    // the game's snap: binary (uSnap is 0 or 1, never a mix), and guarded
    // against clip.w <= 0 — vertices behind the camera must not divide
    when: "snap",
    also: "affineLight",
    stmt: `
if (uJitter > 0.5 && clip.w > 0.0) {
  vec2 grid = uResolution * 0.5;
  clip.xy = floor(clip.xy / clip.w * grid + 0.5) / grid * clip.w;
}`,
  },
  { stmt: "gl_Position = clip;" },
  {
    when: "affine",
    unless: ["uvOff", "affineLight"],
    stmt: "vAffineUv = vec3((uv * uRepeat + uScroll * uTime) * clip.w, clip.w);",
  },
  {
    // the game's uv nudge, under the same multiply-add — the decal slides,
    // the flicker shoves the whole torchlit wall a texel, nothing moves
    when: "affine",
    also: "uvOff",
    unless: "affineLight",
    decl: "uniform vec2 uUvOff;",
    stmt: `
vAffineUv = vec3((uv * uRepeat + uScroll * uTime + uUvOff) * clip.w, clip.w);`,
  },
  {
    // the game's own uv arithmetic: no uRepeat (its geometry bakes uv scale
    // in the DCC tool), the nudge term always present, and the raw uv2
    // shipped alongside as the perspective-correct fallback for uAffine = 0
    when: "affine",
    also: "affineLight",
    decl: `
uniform vec2 uUvOff;
varying vec2 vUvP;`,
    stmt: `
vec2 uv2 = uv + uScroll * uTime + uUvOff;
vAffineUv = vec3(uv2 * clip.w, clip.w);
vUvP = uv2;`,
  },
  {
    when: "gouraud",
    unless: "gte3",
    stmt: `
if (uUnlit) {
  vLight = vec3(1.0);
} else {
  vec3 worldNormal = normalize(mat3(modelMatrix) * normal);
  float diff = max(dot(worldNormal, -uLightDir), 0.0);
  vLight = uAmbient + uLightColor * diff;`,
  },
  {
    when: "pointLight",
    unless: "gte3",
    stmt: `
  if (uPointRange > 0.0) {
    vec3 toLight = uPointPos - worldPos.xyz;
    float dist = length(toLight);
    float att = clamp(1.0 - dist / uPointRange, 0.0, 1.0);
    att *= att;
    float pdiff = max(dot(worldNormal, toLight / max(dist, 0.001)), 0.0);
    vLight += uPointColor * att * mix(0.35, 1.0, pdiff);
  }`,
  },
  { when: "gouraud", unless: "gte3", stmt: "}" },
  {
    // the GTE model proper: back colour plus three directionals (the sun
    // scaled by the shared uSunK), floored per material — and the
    // degenerate-normal guard the game needs when the snap crushes thin
    // triangles. Directions point toward the light, as on the hardware.
    when: "gte3",
    stmt: `
if (uUnlit) {
  vLight = vec3(1.0);
} else {
  vec3 gteNormal = mat3(modelMatrix) * normal;
  gteNormal = dot(gteNormal, gteNormal) > 1e-10
    ? normalize(gteNormal)
    : vec3(0.0, 1.0, 0.0);
  vLight = max(
    uAmbient +
      uGteCol[0] * max(dot(gteNormal, uGteDir[0]), 0.0) * uSunK +
      uGteCol[1] * max(dot(gteNormal, uGteDir[1]), 0.0) +
      uGteCol[2] * max(dot(gteNormal, uGteDir[2]), 0.0),
    vec3(uAmbFloor));
}`,
  },
  {
    // the game model: one integrated tail, as the hardware was — lit and
    // fog computed per vertex, then packed with w so the rasteriser's
    // perspective interpolation becomes the swim. The prelit branch needs
    // three's USE_COLOR (vertexColors on the material) to declare `color`.
    when: "affineLight",
    decl: `
uniform vec3 uGteDir[3];
uniform vec3 uGteCol[3];
uniform float uAmbFloor;
uniform float uSunK;
uniform float uPrelit;
uniform bool uNoFog;
uniform vec3 uFogTail;
varying vec4 vLitW;`,
  },
  {
    when: "affineLight",
    stmt: `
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
  vec3 gteNormal = mat3(modelMatrix) * normal;
  gteNormal = dot(gteNormal, gteNormal) > 1e-10
    ? normalize(gteNormal)
    : vec3(0.0, 1.0, 0.0);
  lit = max(
    uAmbient +
      uGteCol[0] * max(dot(gteNormal, uGteDir[0]), 0.0) * uSunK +
      uGteCol[1] * max(dot(gteNormal, uGteDir[1]), 0.0) +
      uGteCol[2] * max(dot(gteNormal, uGteDir[2]), 0.0),
    vec3(uAmbFloor));
}
float viewDepth = -(viewMatrix * worldPos).z;
float fog = uNoFog ? 0.0 : uFogTail.x * clamp((viewDepth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0)
  + (1.0 - uFogTail.x) * clamp((viewDepth - uFogTail.y) / (uFogTail.z - uFogTail.y), 0.0, 1.0);
vLitW = vec4(lit, fog) * clip.w;`,
  },
  {
    // the game's occlusion fade: the authoring tool bakes a group index
    // into each face's `fade` attribute; the shared uFade array carries one
    // level per group (walls and roofs that get in the player's way), and
    // `flat` keeps the group's index from interpolating across an edge
    when: "fade",
    decl: `
attribute float fade;
uniform float uFade[24];
flat out float vFade;`,
  },
  {
    when: "fade",
    stmt: "vFade = fade > 0.5 ? uFade[int(fade + 0.5)] : 0.0;",
  },
  {
    // the game's atlas window: each face carries its tile's rect — vec4
    // (offset, size) inside the one combined CLUT page — as a `tile`
    // attribute; flat because all four corners of a tile are the same rect
    when: "tile",
    decl: `
attribute vec4 tile;
flat out vec4 vTile;`,
  },
  { when: "tile", stmt: "vTile = tile;" },
  {
    when: "fog",
    unless: "fogTail",
    stmt: `
float depth = length((viewMatrix * worldPos).xyz);
vFog = clamp((depth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);`,
  },
  { when: "fogTail", decl: "uniform vec3 uFogTail;" },
  {
    // the game's fog is linear screen depth (-vp.z), not radial: hills at a
    // given map distance fade the same amount wherever they stand
    when: "fog",
    also: "fogTail",
    stmt: `
float depth = -(viewMatrix * worldPos).z;
vFog = uFogTail.x * clamp((depth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0)
  + (1.0 - uFogTail.x) * clamp((depth - uFogTail.y) / (uFogTail.z - uFogTail.y), 0.0, 1.0);`,
  },
];

const FS_UNIFORMS = `
uniform sampler2D uMap;
uniform vec3 uColor;
uniform vec3 uFogColor;
uniform bool uUseMap;
uniform float uOpacity;
uniform bool uNoFog;`;

const FRAGMENT: Fragment[] = [
  { decl: "varying vec3 vAffineUv;" },
  { when: "gouraud", unless: "gte3", decl: "varying vec3 vLight;" },
  { when: "gte3", decl: "varying vec3 vLight;" },
  { when: "fog", decl: "varying float vFog;" },
  {
    when: "blend",
    decl: "uniform float uOut;\nuniform float uFogToBlack;",
  },
  { when: "fade", decl: "flat in float vFade;" },
  {
    // the dissolve proper: a 4x4 ordered dither (the PS1's screen-door
    // semi-transparency for things that can't blend), decided before
    // anything is sampled so faded-out pixels cost no texture read
    when: "fade",
    stmt: `
if (vFade > 0.0) {
  ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  if (vFade * 16.0 > float(m[q.x + q.y * 4]) + 0.5) discard;
}`,
  },
  {
    when: "affine",
    unless: "affineLight",
    stmt: "vec2 uv = vAffineUv.xy / vAffineUv.z;",
  },
  {
    // the game's divide, at runtime: uAffine is a uniform (U.uAffine is
    // switched globally), so both sampling paths live in one shader
    when: "affine",
    also: "affineLight",
    decl: `
uniform float uAffine;
varying vec2 vUvP;`,
    stmt: "vec2 uv = uAffine > 0.5 ? vAffineUv.xy / vAffineUv.z : vUvP;",
  },
  {
    when: "tile",
    decl: "flat in vec4 vTile;",
  },
  {
    // the window: fractional uv repetition stays inside this face's tile,
    // so a 1x1 floor quad with repeat 12 tiles within one atlas rect
    when: "tile",
    stmt: "uv = vTile.xy + fract(uv) * vTile.zw;",
  },
  {
    stmt: "vec4 tex = uUseMap ? texture2D(uMap, uv) : vec4(1.0);",
  },
  {
    // the PS1's "colour 0 is see-through": three-psx shipped the fixed
    // threshold, which the parity contract pins for the default assembly
    unless: "alphaTest",
    stmt: "if (tex.a < 0.3) discard;",
  },
  {
    // the game cutout: one uniform threshold per material (decals and
    // sprites want their own edge, authored in the page)
    when: "alphaTest",
    decl: "uniform float uAlphaTest;",
    stmt: "if (tex.a < uAlphaTest) discard;",
  },
  {
    when: "gouraud",
    unless: "gte3",
    stmt: "vec3 color = tex.rgb * uColor * vLight;",
  },
  {
    when: "gte3",
    stmt: "vec3 color = tex.rgb * uColor * vLight;",
  },
  {
    // the game model's fragment side: undo the w the GTE never applied,
    // per pixel — the same divide the affine uv already does
    when: "affineLight",
    decl: `
uniform float uOut;
uniform float uFogToBlack;
varying vec4 vLitW;`,
  },
  {
    when: "affineLight",
    stmt: `
vec4 lf = vLitW / vAffineUv.z;
vec3 color = tex.rgb * uColor * lf.rgb;`,
  },
  {
    when: "fog",
    unless: "blend",
    stmt: "if (!uNoFog) color = mix(color, uFogColor, vFog);",
  },
  {
    // the semi-transparency modes blend against what is already in the
    // framebuffer, so fog must darken toward black, not tint toward haze
    when: "fog",
    also: "blend",
    stmt: `
if (!uNoFog)
  color = uFogToBlack > 0.5
    ? color * (1.0 - vFog)
    : mix(color, uFogColor, vFog);`,
  },
  {
    // the game's fog: runtime tint-or-blacken (the blend modes live in the
    // model itself), reading the affine fog back out of the packed varying
    when: "affineLight",
    stmt: `
color = uFogToBlack > 0.5
  ? color * (1.0 - lf.a)
  : mix(color, uFogColor, lf.a);`,
  },
  {
    unless: ["blend", "affineLight"],
    stmt: "gl_FragColor = vec4(color, uOpacity * tex.a);",
  },
  {
    when: "blend",
    stmt: "gl_FragColor = vec4(color, uOut);",
  },
  {
    // the game's output: the clamp to display range (the model carries 2x
    // lighting headroom), the NaN guard (thin triangles squeezed by the
    // snap) and the fixed blend alpha
    when: "affineLight",
    stmt: `
color = clamp(color, 0.0, 1.0);
if (color != color) color = vec3(0.0);
gl_FragColor = vec4(color, uOut);`,
  },
];

const BLIT_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BLIT_UNIFORMS = `
uniform sampler2D uScene;
uniform vec2 uResolution;
uniform float uDither;
uniform float uDitherScale;
uniform int uDitherMode;
uniform float uColorLevels;
uniform float uBloom;
uniform float uBloomThreshold;
uniform float uContrast;
uniform float uSaturation;`;

const BLIT: Fragment[] = [
  { decl: "varying vec2 vUv;" },
  {
    decl: `
float bayer2(vec2 a) {
  a = floor(a);
  return fract(a.x / 2.0 + a.y * a.y * 0.75);
}
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }`,
  },
  {
    when: "dither",
    decl: `
float ign(vec2 p) {
  return fract(52.9829189 * fract(0.06711056 * p.x + 0.00583715 * p.y));
}`,
  },
  { stmt: "vec3 color = texture2D(uScene, vUv).rgb;" },
  {
    when: "bloom",
    stmt: `
if (uBloom > 0.0) {
  vec2 px = 1.0 / uResolution;
  vec3 glow = vec3(0.0);
  const int N = 12;
  for (int i = 0; i < N; i++) {
    float a = 6.2832 * float(i) / float(N);
    float r = (mod(float(i), 2.0) == 0.0) ? 1.5 : 3.0;
    vec3 c = texture2D(uScene, vUv + vec2(cos(a), sin(a)) * r * px).rgb;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    glow += c * max(l - uBloomThreshold, 0.0) / max(1.0 - uBloomThreshold, 0.001);
  }
  color += glow / float(N) * uBloom * 2.0;
}`,
  },
  {
    when: "grade",
    stmt: `
color = (color - 0.5) * uContrast + 0.5;
float luma = dot(color, vec3(0.299, 0.587, 0.114));
color = mix(vec3(luma), color, uSaturation);
color = clamp(color, 0.0, 1.0);`,
  },
  {
    when: "dither",
    stmt: `
vec2 pixel = floor(vUv * uResolution / max(uDitherScale, 1.0));
float pattern = 0.5;
if (uDitherMode == 1) pattern = bayer2(pixel);
else if (uDitherMode == 2) pattern = bayer4(pixel);
else if (uDitherMode == 3) pattern = bayer8(pixel);
else if (uDitherMode == 4) pattern = ign(pixel);
color += (pattern - 0.5) * (uDither / uColorLevels);
color = floor(color * uColorLevels + 0.5) / uColorLevels;`,
  },
  { stmt: "gl_FragColor = vec4(color, 1.0);" },
];

/**
 * The gating rules of the chunk tables, shared by every backend: the
 * effective feature set a features request assembles to, and the
 * when/unless/also predicate a fragment is chosen by. The GLSL composer
 * (assemble below) and the TSL emitter (backends/tsl.ts) both run the
 * same selection, so a feature is assembled once overall however
 * differently the two backends emit it (docs/psx-engine-design.md D2).
 */
export interface Gate {
  /** the feature that includes this fragment (always, when absent) */
  when?: keyof Features | keyof BlitFeatures;
  /** excluded when this feature is on (the variant below takes its
   * place); an array means "excluded when any of these are on" */
  unless?:
    | keyof Features
    | keyof BlitFeatures
    | (keyof Features | keyof BlitFeatures)[];
  /** included only when this *second* feature is on too (a variant of
   * the `when` fragment) */
  also?: keyof Features | keyof BlitFeatures;
}

export function effectiveFeatures(features: Features): Features {
  // the game model subsumes the paths it rewrites: affine uv is the same
  // hardware truth (the GTE divided nothing), and its own fragments carry
  // the lighting, fog and output the separate chunks would have provided
  let eff: Features = features;
  if (features.affineLight === true) {
    eff = {
      ...features,
      affine: true,
      gouraud: false,
      gte3: false,
      pointLight: false,
      fog: false,
      fogTail: false,
      blend: false,
    };
  }
  if (features.tile === true) {
    // the window rewrites the `uv` variable, which only the affine path has
    eff = { ...eff, affine: true };
  }
  return eff;
}

export function gateOn(f: Gate, eff: Features | BlitFeatures): boolean {
  return (
    (!f.when || eff[f.when]) &&
    !(Array.isArray(f.unless)
      ? f.unless.some((k) => eff[k])
      : f.unless && eff[f.unless]) &&
    (!f.also || eff[f.also])
  );
}

function assemble(
  declsHead: string,
  fragments: Fragment[],
  features: Features | BlitFeatures
): string {
  const eff = effectiveFeatures(features as Features);
  const chosen = fragments.filter((f) => gateOn(f, eff));
  const head = [declsHead, ...chosen.map((f) => f.decl ?? "")]
    .filter((s) => s !== "")
    .join("\n");
  const body = chosen
    .flatMap((f) => (f.stmt ? [f.stmt] : []))
    .map((stmt) => `  ${stmt.trim().replace(/\n/g, "\n  ")}`)
    .join("\n");
  return `${head}\nvoid main() {\n${body}\n}`;
}

// program cache keyed by the feature set (the strings are pure, so one map
// serves every context)
const cache = new Map<string, string>();

export function composeVertex(features: Features = DEFAULT_FEATURES): string {
  const key = `v:${JSON.stringify(features)}`;
  const hit = cache.get(key);
  if (hit) {
    return hit;
  }
  const src = assemble(VS_UNIFORMS, VERTEX, features);
  cache.set(key, src);
  return src;
}

export function composeFragment(features: Features = DEFAULT_FEATURES): string {
  const key = `f:${JSON.stringify(features)}`;
  const hit = cache.get(key);
  if (hit) {
    return hit;
  }
  const src = assemble(FS_UNIFORMS, FRAGMENT, features);
  cache.set(key, src);
  return src;
}

export function composeBlitFragment(
  features: BlitFeatures = DEFAULT_BLIT
): string {
  const key = `b:${JSON.stringify(features)}`;
  const hit = cache.get(key);
  if (hit) {
    return hit;
  }
  const src = assemble(BLIT_UNIFORMS, BLIT, features);
  cache.set(key, src);
  return src;
}

export function composeBlitVertex(): string {
  return BLIT_VERTEX;
}
