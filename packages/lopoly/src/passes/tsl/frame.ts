// The frame graph on the TSL backend (docs/psx-engine-design.md D2/D4,
// roadmap item 10): the pass programs of frame.ts emitted as node graphs
// instead of GLSL text. Same rule as the material emitter — the
// operation order mirrors the GLSL statement for statement, because the
// bar is golden pair ten: the final frame identical GL vs TSL on the
// same GPU (the blit's last-ulp tie pixels — 22 of 215680 at delta 1 —
// ride under a documented tolerance: nearIdentical in the harness).
// All four passes must be node materials: WebGPURenderer never draws a
// legacy ShaderMaterial (silent black — the blit proved it).
//
// Three fallback laws this module lives by, all proven by the pair-ten
// bisect (recorded in docs/roadmap.md's maintenance notes):
//  - Sampler binds SNAPSHOT the texture's contents at first bind: a
//    canvas-pass-first bind of a render target reads empty, so the V
//    blur is primed on an offscreen RT pass before the blit samples it,
//    and the glow ring (bright→A, H blur→B, V blur→C) never writes a
//    texture after it was already sampled.
//  - screenCoordinate already carries the WebGPU y-DOWN convention
//    (emitted as viewportSize.y − gl_FragCoord.y on the GL builder,
//    natively down on WGSL) so fragYUp restores gl_FragCoord semantics
//    once, identically on both builders. The attachments themselves:
//    the fallback binds GL-native bottom-up and samples raw with
//    isRenderTargetTexture=false (pair ten); native WebGPU stores
//    TOP-DOWN, and samp's flip v-flips every texture read back to the
//    oracle's semantics (pair eleven — the rtScene mirror probe came
//    back byte-identical under a row flip).
//  - Mid-frame state writes never reach a built bind group: every glow
//    material is drawn exactly once with its bindings fixed at build.
import * as THREE from "three/webgpu";
import {
  Fn,
  If,
  array,
  cos,
  exp,
  float,
  mix,
  positionGeometry,
  screenCoordinate,
  smoothstep,
  step,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
  viewportSize,
} from "../../compose/tsl/nodes.ts";
import type { TslNode } from "../../compose/tsl/nodes.ts";

/** A { value } box, so the frame's uniform writes (`state.uQuant.value
 * = …`) work unchanged on both backends: classic hands out
 * ShaderMaterial.uniforms, TSL hands out the uniform/texture NODES
 * themselves (both expose a settable `.value` that propagates — the
 * TextureNode forwards through its referenceNode, and the sample
 * children read through it). */
export type TslPassState = Record<string, { value: unknown }>;

/** A state slot is a live uniform/texture node; the frame types
 * boxes structurally, the emitter knows them as nodes. */
const asNode = (v: { value: unknown }): TslNode => v as unknown as TslNode;

/** The quantise pass's dither table, the GLSL `const float DM[16]`. */
const DITHER_MATRIX = [-4, 0, -3, 1, 2, -2, 3, -1, -3, 1, -4, 0, 3, -1, 2, -2];

/** A 1x1 transparent stand-in for a sampler until its texture lands —
 * the gates never sample it, but WebGPU bind groups want a real
 * texture bound wherever a sampler node lives. */
const dummyTex = (): THREE.Texture => {
  const t = new THREE.DataTexture(
    new Uint8Array([0, 0, 0, 0]),
    1,
    1,
    THREE.RGBAFormat
  );
  t.needsUpdate = true;
  return t;
};

/** The y-UP fragment coordinate, flipped from TSL's WebGPU-convention
 * screenCoordinate against the current target's height (pair eight's
 * finding: the flip is identical on both builders). For the target
 * passes the height IS the pass's uRes; for the canvas blit it is
 * viewportSize. */
/** A sampler node whose uv matrix wrapper is off: `.sample(uv)` CLONES
 * the node (TextureNode.sample) and the clone constructor re-enables
 * the identity mat3·vec3 transform, so the opt-out must be applied to
 * the returned sample node — leaving the bare uv, exactly like the
 * GLSL's `texture2D(t, uv)`. */
const texNode = (tex: THREE.Texture): { value: unknown } =>
  texture(tex) as unknown as { value: unknown };

/** sample() with the clone's matrix wrapper switched off */
const sampleRaw = (node: TslNode, uv: TslNode): TslNode => {
  const sampled = node.sample(uv) as unknown as {
    setUpdateMatrix: (v: boolean) => unknown;
  };
  sampled.setUpdateMatrix(false);
  return sampled as unknown as TslNode;
};

/** a sampler with the pair-eleven native correction: the WebGPU backend
 * stores render targets and uploaded images TOP-DOWN (the rtScene probe
 * reads byte-identical to the GL buffer under a row flip), while the
 * programs compute GL bottom-up coordinates — one v-flip at every
 * sample site restores the oracle's semantics for the whole chain
 * (buffers, HUD and glow included). The fallback never flips: its raw
 * samples are the proven pair-ten program. */
const samp = (flip: boolean, node: TslNode, uv: TslNode): TslNode =>
  sampleRaw(node, flip ? vec2(uv.x, float(1.0).sub(uv.y)) : uv);

const fragYUp = (height: TslNode): TslNode =>
  vec2(screenCoordinate.x, height.sub(screenCoordinate.y));

/** The GLSL's `tanh` (the whites knee): three ships no tanh node, so the
 * builtin enters as a tiny custom node — generate() runs per builder and
 * emits `tanh( x )` in whatever language is being built (the same
 * builtin ANGLE lowered for the oracle on the WebGL2 fallback pair ten
 * runs; WGSL's own on native). The earlier per-language glslFn/wgslFn
 * pair could not work: FunctionNode parses its source with the BUILDER's
 * parser regardless of the declared language (native crashed:
 * "Function is not a WGSL code"), and r180's Fn body never receives the
 * builder to choose with. */
class TanhNode extends THREE.Node {
  private readonly arg: TslNode;

  constructor(arg: TslNode) {
    super("vec3");
    this.arg = arg;
  }

  generate(builder: unknown, output: string): string {
    const b = builder as {
      format: (snippet: string, type: string, out: string) => string;
    };
    const x = (
      this.arg as unknown as { build: (b: unknown, t: string) => string }
    ).build(builder, "vec3");
    return b.format(`tanh( ${x} )`, "vec3", output);
  }
}

const tanh3 = (x: TslNode): TslNode => new TanhNode(x) as unknown as TslNode;

/** The full-triangle passthrough vertex (FULL_VS): the clip position
 * IS the attribute — a full override of gl_Position (the vertexNode
 * pattern). Shared by all four passes. */
const fullTriVertex = (): TslNode =>
  vec4(positionGeometry.xy, float(0.0), float(1.0)) as unknown as TslNode;

/** One pass: a MeshBasicNodeMaterial with the full-tri vertex and the
 * fragment graph, plus its { value } state for the frame's writes. */
const pass = (
  state: TslPassState,
  fragment: () => TslNode
): { material: THREE.Material; state: TslPassState } => {
  const material = new THREE.MeshBasicNodeMaterial();
  material.vertexNode = fullTriVertex() as never;
  material.colorNode = Fn(fragment)() as never;
  return { material, state };
};

/** The quantise pass: the internal picture, dithered and cut to 15
 * bits, the underwater sway and the HUD composite — the QUANT_FS
 * graph, in the GLSL's operation order. */
export const tslQuantPass = (
  size: THREE.Vector2,
  sceneTex: THREE.Texture,
  flip: boolean
): { material: THREE.Material; state: TslPassState } => {
  const state: TslPassState = {
    tScene: texNode(sceneTex),
    tHud: texture(dummyTex()),
    uHud: uniform(0, "float"),
    uRes: uniform(size),
    uQuant: uniform(1, "float"),
    uUnder: uniform(0, "float"),
    uTime: uniform(0, "float"),
  };
  return pass(state, () => {
    const uRes = asNode(state.uRes);
    const frag = fragYUp(uRes.y);
    const qUv = frag.div(uRes).toVar("uv");
    const suv = qUv.toVar("suv");
    If(asNode(state.uUnder).greaterThan(0.5), () => {
      // the sway, in the GLSL's order: sin(uv.y·26 + t·2.3)·0.0045
      // first, then + sin(uv.y·9 − t·1.1)·0.002, both on uv.y
      suv.x.assign(
        suv.x.add(
          asNode(state.uTime)
            .mul(2.3)
            .add(qUv.y.mul(26.0))
            .sin()
            .mul(0.0045)
            .add(
              qUv.y.mul(9.0).sub(asNode(state.uTime).mul(1.1)).sin().mul(0.002)
            )
        )
      );
    });
    const color = samp(flip, asNode(state.tScene), suv).xyz.toVar("c");
    If(asNode(state.uUnder).greaterThan(0.5), () => {
      color.assign(
        color.mul(vec3(0.5, 0.82, 0.95)).add(vec3(0.0, 0.035, 0.06))
      );
    });
    If(asNode(state.uQuant).greaterThan(0.5), () => {
      const dmx = array(DITHER_MATRIX.map((v) => float(v)));
      // ivec2(gl_FragCoord.xy): int(x) truncates toward zero, and
      // fragment coords are positive; the & 3 masks are exactly mod-4
      // here (TSL ships no bitwise node, and both operands —
      // uRes.y - 1 - p.y and p.x — sit in [0, uRes), never negative)
      const px = frag.x.floor().toInt();
      const py = frag.y.floor().toInt();
      const cell = uRes.y
        .toInt()
        .sub(1)
        .sub(py)
        .mod(4)
        .mul(4)
        .add(px.mod(4))
        .toVar("dmi");
      color.assign(
        color
          .mul(255.0)
          .add(0.5)
          .floor()
          .add(dmx.element(cell))
          .div(8.0)
          .floor()
          .clamp(0.0, 31.0)
          .div(31.0)
      );
    });
    If(asNode(state.uHud).greaterThan(0.5), () => {
      // the HUD canvas is NOT flipped on native: three's WebGPU texture
      // upload already applies flipY (copyExternalImageToTexture from the
      // 2d canvas lands in the same bottom-up order as a GL upload), so
      // the authored coordinate samples it exactly like the GLSL does —
      // pair-eleven evidence: flipping this site alone breaks rtOut in
      // the HUD's rectangle, unflipped it is byte-identical to the GL
      const hud = sampleRaw(asNode(state.tHud), qUv).toVar("hud");
      color.assign(mix(color, hud.xyz, hud.a));
    });
    return vec4(color, 1.0);
  });
};

/** The bright pass: pixels over the threshold, rescaled to 0..1 —
 * the BRIGHT_FS graph. */
export const tslBrightPass = (
  glowSize: THREE.Vector2,
  src: THREE.Texture,
  thr: number,
  flip: boolean
): { material: THREE.Material; state: TslPassState } => {
  const state: TslPassState = {
    tSrc: texNode(src),
    uRes: uniform(glowSize),
    uThr: uniform(thr, "float"),
  };
  return pass(state, () => {
    const uRes = asNode(state.uRes);
    const uv = fragYUp(uRes.y).div(uRes);
    const color = samp(flip, asNode(state.tSrc), uv).xyz;
    return vec4(
      color
        .sub(asNode(state.uThr))
        .max(0.0)
        .div(float(1.0).sub(asNode(state.uThr))),
      1.0
    );
  });
};

/** The blur pass: a nine-tap gaussian across the (half-size) glow
 * buffer, direction and sigma runtime — the BLUR_FS graph, the loop
 * unrolled with the GLSL's per-tap order.
 *
 * The classic path swaps tSrc between the two blur draws (glowA ->
 * glowB); on the TSL side that swap is invisible to an already-built
 * bind group (the pair-ten bisect: the second blur kept sampling the
 * FIRST source, a feedback loop onto black) — so the two directions
 * are two materials built once, each sampling ONLY its own source:
 * binding the other glow target as an unused sampler would make the
 * framebuffer incomplete (sampling a texture the pass writes).
 * tSel is gone; uDir/uSig are static per material for the same reason.
 */
export const tslBlurPass = (
  glowSize: THREE.Vector2,
  tex: THREE.Texture,
  dirX: number,
  dirY: number,
  sig: number,
  flip: boolean
): { material: THREE.Material; state: TslPassState } => {
  const state: TslPassState = {
    tSrc: texNode(tex),
    uRes: uniform(glowSize),
    uDir: uniform(new THREE.Vector2(dirX, dirY)),
    uSig: uniform(sig, "float"),
  };
  return pass(state, () => {
    const uRes = asNode(state.uRes);
    const uv = fragYUp(uRes.y).div(uRes).toVar("buv");
    let sum = vec3(0.0) as TslNode;
    let weightSum = float(0.0) as TslNode;
    for (let i = -4; i <= 4; i += 1) {
      const distSq = float(i * i);
      const weight = exp(
        distSq
          .mul(-1.0)
          .div(float(2.0).mul(asNode(state.uSig)).mul(asNode(state.uSig)))
      );
      const tapUv = uv.add(asNode(state.uDir).mul(float(i)).div(uRes));
      sum = sum.add(samp(flip, asNode(state.tSrc), tapUv).xyz.mul(weight));
      weightSum = weightSum.add(weight);
    }
    return vec4(sum.div(weightSum), 1.0);
  });
};

/** The CRT blit: sharp-bilinear scale, curvature, smear saturation,
 * glow composite, scanlines, vignette and the white knee — the
 * BLIT_FS graph, sharp() and luma() as Fn helpers, the smear loop
 * unrolled, the uCrt switch a select (both arms build; the values are
 * the branch the flag takes). */
export const tslBlitPass = (
  sceneTex: THREE.Texture,
  glowTex: THREE.Texture,
  size: THREE.Vector2,
  gameSize: THREE.Vector2,
  crt: {
    lines: number;
    glow: number;
    knee: number;
    white: number;
    vig: number;
    sat: number;
    smear: number;
    curve: number;
  },
  tube = true,
  flip = false
): { material: THREE.Material; state: TslPassState } => {
  const state: TslPassState = {
    tGlow: texNode(glowTex),
    tSrc: texNode(sceneTex),
    uSrc: uniform(size),
    uGame: uniform(gameSize),
    uOut: uniform(new THREE.Vector2(1, 1)),
    uOff: uniform(new THREE.Vector2()),
    uCrt: uniform(1, "float"),
    uLines: uniform(crt.lines, "float"),
    uGlow: uniform(crt.glow, "float"),
    uKnee: uniform(crt.knee, "float"),
    uWhite: uniform(crt.white, "float"),
    uVig: uniform(crt.vig, "float"),
    uSat: uniform(crt.sat, "float"),
    uSmear: uniform(crt.smear, "float"),
    uCurve: uniform(crt.curve, "float"),
  };
  return pass(state, () => {
    const uSrc = asNode(state.uSrc);
    const uGame = asNode(state.uGame);
    const uOut = asNode(state.uOut);

    // the "sharp bilinear" helper: whole-pixel blocks, one-pixel blend
    // only at block edges (the GLSL's sharp(), verbatim order). The
    // canvas pass: the RT compensation is switched off at the textures,
    // so samplers take coordinates exactly as authored
    const sharp = Fn(([coord]: [TslNode]) => {
      const texel = coord.mul(uSrc).toVar("texel");
      const scale = uOut.div(uSrc).floor().max(vec2(1.0)).toVar("sc");
      const texelFloor = texel.floor().toVar("tf");
      const texelFrac = texel.fract().sub(0.5).toVar("sf");
      const blendRange = float(0.5).sub(float(0.5).div(scale)).toVar("rr");
      const offset = texelFrac
        .sub(texelFrac.clamp(blendRange.mul(-1.0), blendRange))
        .mul(scale)
        .add(0.5)
        .toVar("ff");
      return samp(flip, asNode(state.tSrc), texelFloor.add(offset).div(uSrc))
        .xyz;
    });

    // the luma helper (the GLSL's dot weights)
    const luma = Fn(([v]: [TslNode]) => v.dot(vec3(0.2126, 0.7152, 0.0722)));

    // the canvas pass: screenCoordinate arrives y-DOWN (the emitted
    // code is vec2(gl.x, viewportHeight - gl.y) — confirmed from the
    // captured program), so fragYUp restores gl_FragCoord semantics;
    // the samplers themselves take coordinates as authored (the RT uv
    // compensation is switched off at the textures)
    const frag = fragYUp(viewportSize.y as TslNode);
    const screenUv = frag.sub(asNode(state.uOff)).div(uOut).toVar("q");
    const plain = sharp(screenUv);

    // the tube path — all of it lives under the uCrt select
    const uv = screenUv.mul(2.0).sub(1.0).toVar("tuv");
    const aspect = uOut.x.div(uOut.y).toVar("A");
    const radiusSq = uv.x
      .mul(uv.x)
      .mul(aspect)
      .mul(aspect)
      .add(uv.y.mul(uv.y))
      .toVar("r2");
    const curved = uv
      .mul(float(1.0).add(asNode(state.uCurve).mul(0.5).mul(radiusSq)))
      .div(
        vec2(
          float(1.0).add(asNode(state.uCurve).mul(0.5).mul(aspect).mul(aspect)),
          float(1.0).add(asNode(state.uCurve).mul(0.5))
        )
      )
      .toVar("cv");
    const soft = vec2(0.006, 0.008).max(float(2.5).div(uOut));
    const edge = float(1.0)
      .sub(smoothstep(float(1.0).sub(soft.x), float(1.0), curved.x.abs()))
      .mul(
        float(1.0).sub(
          smoothstep(float(1.0).sub(soft.y), float(1.0), curved.y.abs())
        )
      )
      .toVar("edge");
    const curvedUv = curved.mul(0.5).add(0.5).toVar("qc");
    // bind the sharp result to `c` at its oracle position (statement
    // order follows the variable graph through the builder)
    let color = sharp(curvedUv).toVar("c");

    // the composite smear: colour runs sideways over about a pixel,
    // landing a hair right (the GLSL's (i - 0.44) offset), five taps
    // the oracle's runtime loop, shape for shape: i is an int loop var,
    // float(i * i) converts AFTER the int product, float(i) - 0.44 is a
    // runtime float subtraction — a static unroll hands the compiler a
    // folder full of constant expressions that fold through different
    // doors than the loop's runtime ops (the pair-ten ±1 residue)
    let smearSum = vec3(0.0) as TslNode;
    let smearWeights = float(0.0) as TslNode;
    for (let i = -2; i <= 2; i += 1) {
      const weight = exp(
        float(-(i * i)).div(
          float(2.0).mul(asNode(state.uSmear)).mul(asNode(state.uSmear))
        )
      );
      smearSum = smearSum.add(
        samp(
          flip,
          asNode(state.tSrc),
          curvedUv.add(vec2(float(i).sub(0.44).div(uGame.x), 0.0))
        ).xyz.mul(weight)
      );
      smearWeights = smearWeights.add(weight);
    }
    const smeared = smearSum.div(smearWeights).toVar("smn");
    color.assign(
      vec3(luma(color)).add(
        smeared.sub(vec3(luma(smeared))).mul(asNode(state.uSat))
      )
    );
    // the glow composite, at the canvas uv the oracle uses
    color = color.add(
      asNode(state.uGlow).mul(samp(flip, asNode(state.tGlow), curvedUv).xyz)
    );

    // scanlines per game row, swelling on bright rows, faded out where
    // the rows are too few pixels tall to hold one cleanly
    const lines = asNode(state.uLines).mul(
      smoothstep(1.6, 3.0, uOut.y.div(uGame.y))
    );
    const depth = lines.mul(
      float(1.0).sub(float(0.55).mul(luma(color).clamp(0.0, 1.0)))
    );
    // the GLSL's association: c *= (A)/(B) — the quotient first, then
    // one multiply ((c*A)/B rounds differently)
    const slFactor = float(1.0)
      .sub(
        depth.mul(
          float(0.5).add(
            float(0.5).mul(
              cos(float(6.283_185_3).mul(curvedUv.y.mul(uGame.y).fract()))
            )
          )
        )
      )
      .div(float(1.0).sub(lines.mul(0.3)))
      .toVar("slFactor");
    color = color.mul(slFactor);

    // darker corners
    color = color.mul(
      float(1.0)
        .sub(
          asNode(state.uVig).mul(
            curved.x
              .mul(curved.x)
              .mul(curved.y)
              .mul(curved.y)
              .mul(0.6)
              .add(curved.dot(curved).mul(0.25))
          )
        )
        .clamp(0.0, 1.0)
    );

    // whites ease off, never clip (the tanh knee)
    const kneeSpan = asNode(state.uWhite).sub(asNode(state.uKnee));
    const eased = asNode(state.uKnee).add(
      kneeSpan.mul(tanh3(color.sub(asNode(state.uKnee)).div(kneeSpan)))
    );
    color = mix(color, eased, step(asNode(state.uKnee), color));

    // the material is built in the shape the look runs: the uCrt switch
    // as a construct-time branch (the oracle's early return is a
    // straight-line path at uCrt >= 0.5 — an if/else here would put the
    // tube math in a block scope ANGLE schedules differently, and ±1
    // ulps leak at tie pixels)
    if (!tube) {
      return vec4(plain, 1.0);
    }
    return vec4(color.mul(edge), 1.0);
  });
};

/** The prime pass: samples the final glow texture once on an offscreen
 * RT pass, establishing the texture's sampler binding before the canvas
 * blit first reads it — on the WebGL fallback a canvas-pass-first bind
 * of a freshly rendered RT reads empty (the pair-ten bisect), an
 * RT-pass bind sees the content and every later bind reuses it. */
export const tslPrimePass = (
  tex: THREE.Texture
): { material: THREE.Material; state: TslPassState } => {
  const state: TslPassState = { tSrc: texture(tex) };
  return pass(state, () => sampleRaw(asNode(state.tSrc), vec2(0.5, 0.5)));
};
