// The frame graph on the classic backend: each pass program as GLSL text
// on a ShaderMaterial, kept verbatim from the game's original Frame (the
// golden harness compares it pixel for pixel). The builders mirror
// tsl/frame.ts's: each returns its material and its { value } state.
import * as THREE from "three";
import type { CrtLook } from "../../presets/looks.ts";
import {
  CRT_UNIFORMS,
  DITHER_MATRIX,
  GLOW_BLUR,
  glslFloat,
} from "../constants.ts";

export type GlPassState = Record<string, THREE.IUniform>;

const FULL_VS = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";

const QUANT_FS = /* glsl */ `
uniform sampler2D tScene; uniform sampler2D tHud; uniform float uHud; uniform vec2 uRes; uniform float uQuant; uniform float uUnder; uniform float uTime;
// the PS1 GPU's dither table (added to 8-bit colour before it is cut to 5 bits)
const float DM[16] = float[16](${DITHER_MATRIX.map(glslFloat).join(", ")});
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 suv = uv;
  if (uUnder > 0.5) suv.x += sin(uv.y * 26.0 + uTime * 2.3) * 0.0045 + sin(uv.y * 9.0 - uTime * 1.1) * 0.002;   // under water the picture sways
  vec3 c = texture2D(tScene, suv).rgb;
  if (uUnder > 0.5) c = c * vec3(0.5, 0.82, 0.95) + vec3(0.0, 0.035, 0.06);
  if (uQuant > 0.5) {
    ivec2 p = ivec2(gl_FragCoord.xy);
    int py = (int(uRes.y) - 1 - p.y) & 3;
    vec3 c8 = floor(c * 255.0 + 0.5) + DM[py * 4 + (p.x & 3)];
    c = clamp(floor(c8 / 8.0), 0.0, 31.0) / 31.0;
  }
  if (uHud > 0.5) { vec4 h = texture2D(tHud, uv); c = mix(c, h.rgb, h.a); }
  gl_FragColor = vec4(c, 1.0);
}`;

const BRIGHT_FS = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uRes; uniform float uThr;
void main() { vec3 c = texture2D(tSrc, gl_FragCoord.xy / uRes).rgb; gl_FragColor = vec4(max(c - uThr, 0.0) / (1.0 - uThr), 1.0); }`;

const BLUR_FS = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uRes; uniform vec2 uDir; uniform float uSig;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes; vec3 s = vec3(0.0); float ws = 0.0;
  for (int i = -${GLOW_BLUR.radius}; i <= ${GLOW_BLUR.radius}; i += 1) { float w = exp(-float(i * i) / (2.0 * uSig * uSig)); s += texture2D(tSrc, uv + uDir * float(i) / uRes).rgb * w; ws += w; }
  gl_FragColor = vec4(s / ws, 1.0);
}`;

const BLIT_FS = /* glsl */ `
uniform sampler2D tSrc; uniform sampler2D tGlow; uniform vec2 uSrc; uniform vec2 uGame; uniform vec2 uOut; uniform vec2 uOff; uniform float uCrt;
uniform float uLines; uniform float uGlow; uniform float uKnee; uniform float uWhite; uniform float uVig; uniform float uSat; uniform float uSmear; uniform float uCurve;
// "sharp bilinear": whole-pixel blocks, with a one-pixel blend only at block edges, so a
// non-integer scale still gives evenly sized pixels (q: 0..1 across the picture)
vec3 sharp(vec2 q) {
  vec2 texel = q * uSrc;
  vec2 sc = max(floor(uOut / uSrc), vec2(1.0));
  vec2 tf = floor(texel), s = fract(texel) - 0.5;
  vec2 rr = 0.5 - 0.5 / sc;
  vec2 f = (s - clamp(s, -rr, rr)) * sc + 0.5;
  return texture2D(tSrc, (tf + f) / uSrc).rgb;
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  vec2 q = (gl_FragCoord.xy - uOff) / uOut;
  if (uCrt < 0.5) { gl_FragColor = vec4(sharp(q), 1.0); return; }
  // the tube bulges, so the picture (scanlines and all) bows in toward its edges. Scaled so the middle of each
  // edge stays put (nothing the HUD draws by an edge is lost): only the corners roll off, softly
  vec2 uv = q * 2.0 - 1.0;
  float A = uOut.x / uOut.y, r2 = uv.x * uv.x * A * A + uv.y * uv.y;
  vec2 cv = uv * (1.0 + uCurve * 0.5 * r2) / vec2(1.0 + uCurve * 0.5 * A * A, 1.0 + uCurve * 0.5);
  vec2 soft = max(vec2(0.006, 0.008), 2.5 / uOut);
  float edge = (1.0 - smoothstep(1.0 - soft.x, 1.0, abs(cv.x))) * (1.0 - smoothstep(1.0 - soft.y, 1.0, abs(cv.y)));
  if (edge <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  q = cv * 0.5 + 0.5;
  vec3 c = sharp(q);
  // composite smear: the colour (not the brightness) runs sideways over about a pixel, landing a hair right,
  // and runs a little hot
  vec3 sm = vec3(0.0); float ws = 0.0;
  for (int i = -2; i <= 2; i += 1) { float w = exp(-float(i * i) / (2.0 * uSmear * uSmear)); sm += texture2D(tSrc, q + vec2((float(i) - 0.44) / uGame.x, 0.0)).rgb * w; ws += w; }
  sm /= ws;
  c = vec3(luma(c)) + (sm - vec3(luma(sm))) * uSat;
  c += uGlow * texture2D(tGlow, q).rgb;                          // the lights glow
  // a scanline for each of the game's rows, a bright row swelling over its gap; faded out where the rows are
  // too few pixels tall to hold one cleanly
  float lines = uLines * smoothstep(1.6, 3.0, uOut.y / uGame.y);
  float depth = lines * (1.0 - 0.55 * clamp(luma(c), 0.0, 1.0));
  c *= (1.0 - depth * (0.5 + 0.5 * cos(6.2831853 * fract(q.y * uGame.y)))) / (1.0 - lines * 0.30);
  c *= clamp(1.0 - uVig * (cv.x * cv.x * cv.y * cv.y * 0.6 + dot(cv, cv) * 0.25), 0.0, 1.0);   // darker corners
  float sh = uWhite - uKnee; c = mix(c, uKnee + sh * tanh((c - uKnee) / sh), step(uKnee, c));      // whites ease off, never clip
  gl_FragColor = vec4(c * edge, 1.0);
}`;

const glPass = (
  uniforms: GlPassState,
  fragmentShader: string
): { material: THREE.Material; state: GlPassState } => {
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FULL_VS,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  return { material, state: material.uniforms };
};

/** The quantise pass: the internal picture, swayed under water, dithered
 * and cut to 15 bits, with the HUD composited on top. */
export const glQuantPass = (size: THREE.Vector2, sceneTex: THREE.Texture) =>
  glPass(
    {
      tScene: { value: sceneTex },
      tHud: { value: null },
      uHud: { value: 0 },
      uRes: { value: size },
      uQuant: { value: 1 },
      uUnder: { value: 0 },
      uTime: { value: 0 },
    },
    QUANT_FS
  );

/** The bright pass: pixels over the threshold, rescaled to 0..1. */
export const glBrightPass = (
  glowSize: THREE.Vector2,
  src: THREE.Texture,
  thr: number
) =>
  glPass(
    { tSrc: { value: src }, uRes: { value: glowSize }, uThr: { value: thr } },
    BRIGHT_FS
  );

/** The blur pass: one material, its source and direction swapped between
 * the across and down draws (binds resolve at draw time on this backend). */
export const glBlurPass = (glowSize: THREE.Vector2) =>
  glPass(
    {
      tSrc: { value: null },
      uRes: { value: glowSize },
      uDir: { value: new THREE.Vector2(1, 0) },
      uSig: { value: GLOW_BLUR.across },
    },
    BLUR_FS
  );

/** The CRT blit: sharp-bilinear scale, curvature, smear, glow, scanlines,
 * vignette and the white knee, into the view's box. */
export const glBlitPass = (
  sceneTex: THREE.Texture,
  glowTex: THREE.Texture,
  size: THREE.Vector2,
  gameSize: THREE.Vector2,
  crt: CrtLook
) =>
  glPass(
    {
      tSrc: { value: sceneTex },
      tGlow: { value: glowTex },
      uSrc: { value: size },
      uGame: { value: gameSize },
      uOut: { value: new THREE.Vector2(1, 1) },
      uOff: { value: new THREE.Vector2() },
      uCrt: { value: 1 },
      ...Object.fromEntries(
        CRT_UNIFORMS.map(([name, key]) => [name, { value: crt[key] }])
      ),
    },
    BLIT_FS
  );
