// The chunks the game's features land in must be invisible until switched
// on — that is what keeps the parity contract (default = three-psx) while
// dark-fantasy's model accumulates. These tests pin the gating itself.
import { expect, test } from "bun:test";
import type { Features } from "../../src/psx/compose/glsl/compose.ts";
import {
  composeFragment,
  composeVertex,
  DEFAULT_FEATURES,
} from "../../src/psx/compose/glsl/compose.ts";

const norm = (src: string) => src.replace(/\s+/g, " ");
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
  const vert = norm(composeVertex(withOn({ affineLight: true })));
  expect(vert).toContain("vLitW = vec4(lit, fog) * clip.w;");
  expect(vert).toContain("lit = color.rgb;"); // the prelit branch is in
  expect(vert).toContain("#ifdef USE_COLOR");
  // the perspective-correct varyings it replaces are gone
  expect(vert).not.toContain("varying vec3 vLight;");
  expect(vert).not.toContain("varying float vFog;");
  // and the subsumed chunks leave no trace in the body (the fixed uniform
  // header keeps their declarations — v0 branches at runtime)
  expect(vert).not.toContain("uPointPos - worldPos.xyz");
  expect(vert).not.toContain("length((viewMatrix * worldPos).xyz)");

  const frag = norm(composeFragment(withOn({ affineLight: true })));
  expect(frag).toContain("vec4 lf = vLitW / vAffineUv.z;");
  expect(frag).toContain("color * (1.0 - lf.a)");
  expect(frag).toContain("if (color != color) color = vec3(0.0);");
  expect(frag).toContain("gl_FragColor = vec4(color, uOut);");
  // exactly one output write survives
  expect(frag.match(/gl_FragColor =/g)?.length).toBe(1);
  // and no stray vLight/vFog reads
  expect(frag).not.toContain("vFog");
});

test("affineLight implies affine uv", () => {
  const vert = composeVertex(withOn({ affineLight: true, affine: false }));
  expect(vert).toContain("vAffineUv = vec3(");
});

test("wave sways world position when on, silent when off", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uWave");
  const vert = norm(composeVertex(withOn({ wave: true })));
  expect(vert).toContain("uniform float uWave;");
  expect(vert).toContain("worldPos.y +=");
  // the plain world/clip pair it replaces is gone
  expect(vert).not.toContain(
    "vec4 worldPos = modelMatrix * vec4(pos, 1.0); vec4 clip"
  );
});

test("fade dissolves stippled groups when on, absent when off", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uFade");
  expect(composeFragment(DEFAULT_FEATURES)).not.toContain("vFade");

  const vert = norm(composeVertex(withOn({ fade: true })));
  expect(vert).toContain("attribute float fade;");
  expect(vert).toContain("uniform float uFade[24];");
  // flat: a face's group index must not bleed across shared edges
  expect(vert).toContain("flat out float vFade;");
  expect(vert).toContain("vFade = fade > 0.5 ? uFade[int(fade + 0.5)] : 0.0;");

  const frag = norm(composeFragment(withOn({ fade: true })));
  expect(frag).toContain("flat in float vFade;");
  expect(frag).toContain(
    "if (vFade * 16.0 > float(m[q.x + q.y * 4]) + 0.5) discard;"
  );
  // the dissolve decides before the texture read — that is the point
  expect(frag.indexOf("vFade * 16.0")).toBeLessThan(frag.indexOf("texture2D"));
});

test("tile windows uv into the atlas rect when on, absent when off", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("vTile");
  expect(composeFragment(DEFAULT_FEATURES)).not.toContain("fract(uv)");

  const vert = norm(composeVertex(withOn({ tile: true })));
  expect(vert).toContain("attribute vec4 tile;");
  expect(vert).toContain("flat out vec4 vTile;");
  expect(vert).toContain("vTile = tile;");

  const frag = norm(composeFragment(withOn({ tile: true })));
  expect(frag).toContain("flat in vec4 vTile;");
  expect(frag).toContain("uv = vTile.xy + fract(uv) * vTile.zw;");
  // the window happens after the affine divide, before the sample
  expect(frag.indexOf("vec2 uv =")).toBeLessThan(frag.indexOf("fract(uv)"));
  expect(frag.indexOf("fract(uv)")).toBeLessThan(frag.indexOf("texture2D"));
});

test("tile implies affine uv", () => {
  const vert = composeVertex(withOn({ tile: true, affine: false }));
  expect(vert).toContain("vAffineUv = vec3(");
});

test("alphaTest replaces the fixed cutout with a uniform threshold", () => {
  const def = composeFragment(DEFAULT_FEATURES);
  expect(def).toContain("if (tex.a < 0.3) discard;");
  expect(def).not.toContain("uAlphaTest");
  const frag = norm(composeFragment(withOn({ alphaTest: true })));
  expect(frag).toContain("uniform float uAlphaTest;");
  expect(frag).toContain("if (tex.a < uAlphaTest) discard;");
  // exactly one threshold survives — the variant replaces, not appends
  expect(frag).not.toContain("tex.a < 0.3");
  expect(frag.match(/tex\.a </g)?.length).toBe(1);
});

test("uvOff nudges the affine uv under the scroll term", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("uUvOff");
  const vert = norm(composeVertex(withOn({ uvOff: true })));
  expect(vert).toContain("uniform vec2 uUvOff;");
  expect(vert).toContain(
    "vAffineUv = vec3((uv * uRepeat + uScroll * uTime + uUvOff) * clip.w, clip.w);"
  );
  // one assignment: the plain variant yielded, the offset one took its place
  expect(vert.match(/vAffineUv = vec3\(/g)?.length).toBe(1);
});

test("the game model does its own uv arithmetic", () => {
  const vert = norm(composeVertex(withOn({ affineLight: true })));
  expect(vert).toContain("vec2 uv2 = uv + uScroll * uTime + uUvOff;");
  expect(vert).toContain("vUvP = uv2;");
  // the game bakes uv scale into its geometry: no repeat term at all
  expect(vert).not.toContain("uv * uRepeat");
  // and the nudge uniform is declared once, even with the uvOff feature on
  expect(
    composeVertex(withOn({ affineLight: true, uvOff: true })).match(
      /uniform vec2 uUvOff;/g
    )?.length
  ).toBe(1);

  const frag = norm(composeFragment(withOn({ affineLight: true })));
  expect(frag).toContain(
    "vec2 uv = uAffine > 0.5 ? vAffineUv.xy / vAffineUv.z : vUvP;"
  );
  // the model carries 2x lighting headroom: the clamp is part of the look
  expect(frag).toContain("color = clamp(color, 0.0, 1.0);");
  expect(frag.indexOf("clamp(color")).toBeLessThan(
    frag.indexOf("color != color")
  );
});

test("the game snaps binary, with the behind-camera guard", () => {
  const vert = norm(composeVertex(withOn({ affineLight: true })));
  expect(vert).toContain("if (uJitter > 0.5 && clip.w > 0.0)");
  // the three-psx mix form is gone, replaced — not stacked
  expect(vert).not.toContain("clip.xy = mix(clip.xy, snapped, uJitter);");
  // and the default path keeps the mix, untouched
  expect(composeVertex(DEFAULT_FEATURES)).toContain(
    "clip.xy = mix(clip.xy, snapped, uJitter);"
  );
});

test("instancing aliases modelMatrix through the instance transform", () => {
  expect(composeVertex(DEFAULT_FEATURES)).not.toContain("instanceMatrix");
  const vert = composeVertex(withOn({ instancing: true }));
  expect(vert).toContain("#ifdef USE_INSTANCING");
  expect(vert).toContain("#define modelMatrix (modelMatrix * instanceMatrix)");
  // the alias must precede main, where every use expands
  expect(vert.indexOf("#define modelMatrix")).toBeLessThan(
    vert.indexOf("void")
  );
});
