// The three-psx blit as IR: the full-screen pass that blooms, grades and
// dithers the low-res frame. GLSL only (the TSL frame passes build their
// own graphs in passes/tsl/).
import type { Chunk } from "../ir/ir.ts";
import { fn, names, ops } from "../ir/ir.ts";

export const BLIT_HEAD = [
  "uScene",
  "uResolution",
  "uDither",
  "uDitherScale",
  "uDitherMode",
  "uColorLevels",
  "uBloom",
  "uBloomThreshold",
  "uContrast",
  "uSaturation",
];

export const BLIT_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export const BLIT: Chunk[] = [
  { id: "uv", decl: names("vUv") },
  {
    id: "bayer",
    decl: [
      fn(`
float bayer2(vec2 a) {
  a = floor(a);
  return fract(a.x / 2.0 + a.y * a.y * 0.75);
}`),
      fn("float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }"),
      fn("float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }"),
    ],
  },
  {
    id: "ign",
    when: "dither",
    decl: [
      fn(`
float ign(vec2 p) {
  return fract(52.9829189 * fract(0.06711056 * p.x + 0.00583715 * p.y));
}`),
    ],
  },
  { id: "scene", ops: ops("vec3 color = texture2D(uScene, vUv).rgb;") },
  {
    id: "bloom",
    when: "bloom",
    ops: ops(`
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
}`),
  },
  {
    id: "grade",
    when: "grade",
    ops: ops(`
color = (color - 0.5) * uContrast + 0.5;
float luma = dot(color, vec3(0.299, 0.587, 0.114));
color = mix(vec3(luma), color, uSaturation);
color = clamp(color, 0.0, 1.0);`),
  },
  {
    id: "dither",
    when: "dither",
    ops: ops(`
vec2 pixel = floor(vUv * uResolution / max(uDitherScale, 1.0));
float pattern = 0.5;
if (uDitherMode == 1) pattern = bayer2(pixel);
else if (uDitherMode == 2) pattern = bayer4(pixel);
else if (uDitherMode == 3) pattern = bayer8(pixel);
else if (uDitherMode == 4) pattern = ign(pixel);
color += (pattern - 0.5) * (uDither / uColorLevels);
color = floor(color * uColorLevels + 0.5) / uColorLevels;`),
  },
  { id: "out", ops: ops("gl_FragColor = vec4(color, 1.0);") },
];
