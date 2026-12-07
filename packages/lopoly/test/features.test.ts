// The chunks the game's features land in must be invisible until switched
// on — that is what keeps the parity contract (default = three-psx) while
// dark-fantasy's model accumulates. These tests pin the gating itself.
import { expect, test } from "bun:test";
import type { Features } from "../src/compose/glsl/compose.ts";
import {
  composeFragment,
  composeVertex,
  DEFAULT_FEATURES,
} from "../src/compose/glsl/compose.ts";

const norm = (s: string) => s.replace(/\s+/g, " ");
const withOn = (more: Partial<Features>): Features => ({
  ...DEFAULT_FEATURES,
  ...more,
});

test("blend stays out of the default fragment shader", () => {
  const src = composeFragment(DEFAULT_FEATURES);
  expect(src).not.toContain("uFogToBlack");
  expect(src).not.toContain("uOut");
});

test("blend adds the hardware alpha and the fog-to-black variant", () => {
  const src = norm(composeFragment(withOn({ blend: true })));
  expect(src).toContain("uniform float uOut;");
  expect(src).toContain("uniform float uFogToBlack;");
  expect(src).toContain("uFogToBlack > 0.5");
  expect(src).toContain("gl_FragColor = vec4(color, uOut);");
  // the plain-mode final alpha is gone, replaced — not appended to
  expect(src).not.toContain("uOpacity * tex.a");
});

test("fogTail stays out of the default vertex shader", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uFogTail");
});

test("fogTail swaps the single band for the two-band fade", () => {
  const src = norm(composeVertex(withOn({ fogTail: true })));
  expect(src).toContain("uniform vec3 uFogTail;");
  expect(src).toContain("(1.0 - uFogTail.x)");
  // the tail variant uses linear screen depth, and replaces the radial one
  expect(src).not.toContain("length((viewMatrix * worldPos).xyz)");
});

test("gte3 stays out of the default shaders", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uGteDir");
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uAmbFloor");
});

test("gte3 replaces the single light and the point light", () => {
  const src = norm(composeVertex(withOn({ gte3: true })));
  expect(src).toContain("uGteCol[0] * max(dot(gteNormal, uGteDir[0]), 0.0)");
  expect(src).toContain("vec3(uAmbFloor)");
  // the gouraud path it replaces is gone entirely — not appended to
  expect(src).not.toContain("uLightColor * diff");
  expect(src).not.toContain("uPointRange > 0.0");
  // and the varying it shares is declared exactly once
  expect(src.match(/varying vec3 vLight;/g)?.length).toBe(1);
});

test("the game model stays out of the default shaders", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("vLitW");
  expect(composeFragment(DEFAULT_FEATURES)).not.toContain("vLitW");
});

test("affineLight packs light and fog into one affine varying", () => {
  const vs = norm(composeVertex(withOn({ affineLight: true })));
  expect(vs).toContain("vLitW = vec4(lit, fog) * clip.w;");
  expect(vs).toContain("lit = color.rgb;"); // the prelit branch is in
  expect(vs).toContain("#ifdef USE_COLOR");
  // the perspective-correct varyings it replaces are gone
  expect(vs).not.toContain("varying vec3 vLight;");
  expect(vs).not.toContain("varying float vFog;");
  // and the subsumed chunks leave no trace in the body (the fixed uniform
  // header keeps their declarations — v0 branches at runtime)
  expect(vs).not.toContain("uPointPos - worldPos.xyz");
  expect(vs).not.toContain("length((viewMatrix * worldPos).xyz)");

  const fs = norm(composeFragment(withOn({ affineLight: true })));
  expect(fs).toContain("vec4 lf = vLitW / vAffineUv.z;");
  expect(fs).toContain("color * (1.0 - lf.a)");
  expect(fs).toContain("if (color != color) color = vec3(0.0);");
  expect(fs).toContain("gl_FragColor = vec4(color, uOut);");
  // exactly one output write survives
  expect(fs.match(/gl_FragColor =/g)?.length).toBe(1);
  // and no stray vLight/vFog reads
  expect(fs).not.toContain("vFog");
});

test("affineLight implies affine uv", () => {
  const vs = composeVertex(withOn({ affineLight: true, affine: false }));
  expect(vs).toContain("vAffineUv = vec3(");
});

test("wave sways world position when on, silent when off", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uWave");
  const vs = norm(composeVertex(withOn({ wave: true })));
  expect(vs).toContain("uniform float uWave;");
  expect(vs).toContain("worldPos.y +=");
  // the plain world/clip pair it replaces is gone
  expect(vs).not.toContain(
    "vec4 worldPos = modelMatrix * vec4(pos, 1.0); vec4 clip"
  );
});

test("fade dissolves stippled groups when on, absent when off", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uFade");
  expect(composeFragment(DEFAULT_FEATURES)).not.toContain("vFade");

  const vs = norm(composeVertex(withOn({ fade: true })));
  expect(vs).toContain("attribute float fade;");
  expect(vs).toContain("uniform float uFade[24];");
  // flat: a face's group index must not bleed across shared edges
  expect(vs).toContain("flat out float vFade;");
  expect(vs).toContain("vFade = fade > 0.5 ? uFade[int(fade + 0.5)] : 0.0;");

  const fs = norm(composeFragment(withOn({ fade: true })));
  expect(fs).toContain("flat in float vFade;");
  expect(fs).toContain(
    "if (vFade * 16.0 > float(m[q.x + q.y * 4]) + 0.5) discard;"
  );
  // the dissolve decides before the texture read — that is the point
  expect(fs.indexOf("vFade * 16.0")).toBeLessThan(fs.indexOf("texture2D"));
});

test("tile windows uv into the atlas rect when on, absent when off", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("vTile");
  expect(composeFragment(DEFAULT_FEATURES)).not.toContain("fract(uv)");

  const vs = norm(composeVertex(withOn({ tile: true })));
  expect(vs).toContain("attribute vec4 tile;");
  expect(vs).toContain("flat out vec4 vTile;");
  expect(vs).toContain("vTile = tile;");

  const fs = norm(composeFragment(withOn({ tile: true })));
  expect(fs).toContain("flat in vec4 vTile;");
  expect(fs).toContain("uv = vTile.xy + fract(uv) * vTile.zw;");
  // the window happens after the affine divide, before the sample
  expect(fs.indexOf("vec2 uv =")).toBeLessThan(fs.indexOf("fract(uv)"));
  expect(fs.indexOf("fract(uv)")).toBeLessThan(fs.indexOf("texture2D"));
});

test("tile implies affine uv", () => {
  const vs = composeVertex(withOn({ tile: true, affine: false }));
  expect(vs).toContain("vAffineUv = vec3(");
});

test("alphaTest replaces the fixed cutout with a uniform threshold", () => {
  const def = composeFragment(DEFAULT_FEATURES);
  expect(def).toContain("if (tex.a < 0.3) discard;");
  expect(def).not.toContain("uAlphaTest");
  const fs = norm(composeFragment(withOn({ alphaTest: true })));
  expect(fs).toContain("uniform float uAlphaTest;");
  expect(fs).toContain("if (tex.a < uAlphaTest) discard;");
  // exactly one threshold survives — the variant replaces, not appends
  expect(fs).not.toContain("tex.a < 0.3");
  expect(fs.match(/tex\.a </g)?.length).toBe(1);
});

test("uvOff nudges the affine uv under the scroll term", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uUvOff");
  const vs = norm(composeVertex(withOn({ uvOff: true })));
  expect(vs).toContain("uniform vec2 uUvOff;");
  expect(vs).toContain(
    "vAffineUv = vec3((uv * uRepeat + uScroll * uTime + uUvOff) * clip.w, clip.w);"
  );
  // one assignment: the plain variant yielded, the offset one took its place
  expect(vs.match(/vAffineUv = vec3\(/g)?.length).toBe(1);
});

test("the game model does its own uv arithmetic", () => {
  const vs = norm(composeVertex(withOn({ affineLight: true })));
  expect(vs).toContain("vec2 uv2 = uv + uScroll * uTime + uUvOff;");
  expect(vs).toContain("vUvP = uv2;");
  // the game bakes uv scale into its geometry: no repeat term at all
  expect(vs).not.toContain("uv * uRepeat");
  // and the nudge uniform is declared once, even with the uvOff feature on
  expect(
    composeVertex(withOn({ affineLight: true, uvOff: true })).match(
      /uniform vec2 uUvOff;/g
    )?.length
  ).toBe(1);

  const fs = norm(composeFragment(withOn({ affineLight: true })));
  expect(fs).toContain(
    "vec2 uv = uAffine > 0.5 ? vAffineUv.xy / vAffineUv.z : vUvP;"
  );
  // the model carries 2x lighting headroom: the clamp is part of the look
  expect(fs).toContain("color = clamp(color, 0.0, 1.0);");
  expect(fs.indexOf("clamp(color")).toBeLessThan(fs.indexOf("color != color"));
});

test("the game snaps binary, with the behind-camera guard", () => {
  const vs = norm(composeVertex(withOn({ affineLight: true })));
  expect(vs).toContain("if (uJitter > 0.5 && clip.w > 0.0)");
  // the three-psx mix form is gone, replaced — not stacked
  expect(vs).not.toContain("clip.xy = mix(clip.xy, snapped, uJitter);");
  // and the default path keeps the mix, untouched
  expect(composeVertex(DEFAULT_FEATURES)).toContain(
    "clip.xy = mix(clip.xy, snapped, uJitter);"
  );
});

test("instancing aliases modelMatrix through the instance transform", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("instanceMatrix");
  const vs = composeVertex(withOn({ instancing: true }));
  expect(vs).toContain("#ifdef USE_INSTANCING");
  expect(vs).toContain("#define modelMatrix (modelMatrix * instanceMatrix)");
  // the alias must precede main, where every use expands
  expect(vs.indexOf("#define modelMatrix")).toBeLessThan(vs.indexOf("void"));
});
