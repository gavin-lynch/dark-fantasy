// @psx/tsl — the TSL backend (docs/psx-engine-design.md D2, roadmap item
// 8): the chunk table of shaders.ts emitted as three node graphs instead
// of GLSL text. The feature model is assembled once overall — the same
// `effectiveFeatures`/`gateOn` predicates choose the same fragments in
// the same order; only the emission differs. The arithmetic mirrors the
// GLSL chunks statement for statement and in operation order, because
// the acceptance bar is byte-identical pixels (the golden pair eight
// scene proves it for the game model; the spike in lopoly/spike/tsl
// proved the hardest chunks first).
//
// Scope of this module today (item 8): the game model — affineLight
// (affine uv·w + per-vertex GTE + two-band fog packed with w), the
// binary snap, FADE's flat dither, scroll/uvOff, alphaTest, the blend
// output values, the atlas tile window, prelit vertex colours, wobble,
// the wave sines, and the instancing alias. The three-psx path is item
// 9. A feature outside the ported set THROWS — a silent fallback to a
// half-emitted frame would render wrong pixels and a golden pair built
// on them would prove nothing.
import * as THREE from "three/webgpu";
import {
  Fn,
  If,
  array,
  attribute,
  buffer,
  cameraProjectionMatrix,
  cameraViewMatrix,
  dot,
  float,
  fract,
  instanceIndex,
  mat3,
  mix,
  modelWorldMatrix,
  positionGeometry,
  screenCoordinate,
  select,
  sin,
  texture,
  uniform,
  uniformArray,
  uv,
  vec2,
  vec3,
  vec4,
  varying,
  viewportSize,
} from "three/tsl";
import type { Features, Gate } from "../shaders.ts";
import { DEFAULT_FEATURES, effectiveFeatures, gateOn } from "../shaders.ts";
import type { PSXMaterialOptions } from "../context.ts";
import { deriveFeatures } from "../context.ts";
import type { PSXSharedUniforms } from "../context.ts";

/**
 * The chain surface the emitter walks on. three ships no TypeScript for
 * TSL and the repo typechecks untyped imports as inferred-any, so this
 * interface exists to NAME the shared shape of a node expression — every
 * member mirrors a documented TSL chain method.
 */
export interface TslNode {
  add: (x: TslNode | number) => TslNode;
  and: (x: TslNode | boolean) => TslNode;
  assign: (x: TslNode) => TslNode;
  clamp: (a: TslNode | number, b: TslNode | number) => TslNode;
  div: (x: TslNode | number) => TslNode;
  discard: () => TslNode;
  element: (i: TslNode | number) => TslNode;
  equal: (x: TslNode | number) => TslNode;
  floor: () => TslNode;
  fract: () => TslNode;
  greaterThan: (x: TslNode | number) => TslNode;
  lessThan: (x: TslNode | number) => TslNode;
  max: (x: TslNode | number) => TslNode;
  mod: (x: TslNode | number) => TslNode;
  mul: (x: TslNode | number) => TslNode;
  normalize: () => TslNode;
  setInterpolation: (t: string) => TslNode;
  sub: (x: TslNode | number) => TslNode;
  toInt: () => TslNode;
  toVar: (name?: string) => TslNode;
  readonly w: TslNode;
  readonly x: TslNode;
  readonly xy: TslNode;
  readonly xyz: TslNode;
  readonly zw: TslNode;
  readonly y: TslNode;
  readonly z: TslNode;
  readonly a: TslNode;
}

/** One emitted chunk: the same gating as a shaders.ts Fragment, but
 * contributing node work to the shared model instead of text. */
interface TslChunk extends Gate {
  vs?: (m: PsxModel) => void;
  fs?: (m: PsxModel) => void;
}

/** The model the chunks assemble in order: bound uniforms, the varyings,
 * and the stage vars a later chunk reads (clip, uv2, lit, fog, tex,
 * color) — the node-graph mirror of the GLSL main's local variables. */
export interface PsxModel {
  u: Record<string, TslNode>;
  v: Record<string, TslNode>;
  s: Record<string, TslNode>;
  o: PSXMaterialOptions;
  eff: Features;
}

// the PS1's screen-door matrix, the FADE chunk's own 16 values
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * The `#define modelMatrix (modelMatrix * instanceMatrix)` alias of the
 * GLSL's instancing chunk, as a node: when the feature is on, every
 * modelMatrix read becomes the COMPOSITE `(model · instance)` — same
 * associativity as the preprocessor expansion, which the auto node
 * chain (InstanceNode assigning `instanceMatrix · positionLocal`) does
 * NOT give. The instance matrix is read the way three's own
 * InstancedMeshNode reads small batches (count ≤ 1000): a mat4 storage
 * buffer indexed by instanceIndex — and through `Fn(builder)` because
 * the buffer lives on the InstancedMesh, which only the builder knows
 * at build time. Non-instanced materials keep the plain accessor.
 */
const modelMatrixNode = (m: PsxModel): TslNode => {
  if (!m.eff.instancing) {
    return modelWorldMatrix;
  }
  return Fn((builder: { object: THREE.Object3D }) => {
    const im = builder.object as THREE.InstancedMesh;
    const matrices = buffer(im.instanceMatrix.array, "mat4", im.count);
    return modelWorldMatrix.mul(matrices.element(instanceIndex));
  })();
};

/**
 * The game model's vertex chunks, in the GLSL table's order. Each reads
 * and writes the shared model; the assembly returns `clip` as the output
 * position (the GLSL's `gl_Position = clip;`).
 */
const VERTEX_CHUNKS: TslChunk[] = [
  {
    // vec3 pos = position; — the GLSL's own first line. Wobble
    // displaces this local; the clip chain reads it back. The read is
    // the RAW attribute, not the positionLocal varying: for an
    // InstancedMesh three's common chain rewrites positionLocal to
    // instanceMatrix·position (InstanceNode.setup), which would apply
    // the instance matrix TWICE under the composite-model-matrix chunk
    // below — and the GLSL seeds its wobble hash from the raw position
    // regardless of instancing, so raw is the faithful read either way
    vs: (m) => {
      m.s.pos = (positionGeometry as TslNode).toVar("pos");
    },
  },
  {
    // hold-frame vertex jitter: object-space crackle on still geometry,
    // the hash-seeded displacement in the GLSL's exact operation order
    // (and note the seed reads `position`, not the displaced `pos`)
    when: "wobble",
    vs: (m) => {
      const K = vec3(12.9898, 78.233, 45.164);
      const hash = Fn(([p]: [TslNode]) =>
        fract(sin(dot(p, K)).mul(43_758.5453))
      );
      If(
        m.u.uWobbleAmp.x
          .add(m.u.uWobbleAmp.y)
          .add(m.u.uWobbleAmp.z)
          .greaterThan(0.0),
        () => {
          const seed = positionGeometry
            .mul(37.0)
            .add(m.u.uWobbleTime)
            .toVar("seed");
          const n = vec3(hash(seed.xyz), hash(seed.yzx), hash(seed.zxy))
            .sub(0.5)
            .toVar("n");
          m.s.pos.assign(m.s.pos.add(n.mul(2.0).mul(m.u.uWobbleAmp)));
        }
      );
    },
  },
  {
    // vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    // vec4 clip = projectionMatrix * viewMatrix * worldPos;
    unless: "wave",
    vs: (m) => {
      m.s.worldPos = modelMatrixNode(m)
        .mul(vec4(m.s.pos, 1.0))
        .toVar("worldPos");
      m.s.clip = cameraProjectionMatrix
        .mul(cameraViewMatrix)
        .mul(m.s.worldPos)
        .toVar("clip");
    },
  },
  {
    // the game's water: two sines in WORLD space, so a plane swells
    // like a sea rather than flapping like a flag — the GLSL's exact
    // operation order: ((t·1.3 + x·0.55) + z·0.35) and
    // ((t·0.9 − x·0.23) + z·0.71)·0.6, summed, scaled by uWave
    when: "wave",
    vs: (m) => {
      m.s.worldPos = modelMatrixNode(m)
        .mul(vec4(m.s.pos, 1.0))
        .toVar("worldPos");
      If(m.u.uWave.greaterThan(0.0), () => {
        const a = m.u.uTime
          .mul(1.3)
          .add(m.s.worldPos.x.mul(0.55))
          .add(m.s.worldPos.z.mul(0.35));
        const b = m.u.uTime
          .mul(0.9)
          .sub(m.s.worldPos.x.mul(0.23))
          .add(m.s.worldPos.z.mul(0.71));
        m.s.worldPos.y.assign(
          m.s.worldPos.y.add(sin(a).add(sin(b).mul(0.6)).mul(m.u.uWave))
        );
      });
      m.s.clip = cameraProjectionMatrix
        .mul(cameraViewMatrix)
        .mul(m.s.worldPos)
        .toVar("clip");
    },
  },
  {
    // the game's snap: binary (uSnap is 0 or 1, never a mix), and guarded
    // against clip.w <= 0 — vertices behind the camera must not divide
    when: "snap",
    also: "affineLight",
    vs: (m) => {
      If(m.u.uJitter.greaterThan(0.5).and(m.s.clip.w.greaterThan(0.0)), () => {
        const grid = m.u.uResolution.mul(0.5).toVar("grid");
        m.s.clip.xy.assign(
          m.s.clip.xy
            .div(m.s.clip.w)
            .mul(grid)
            .add(0.5)
            .floor()
            .div(grid)
            .mul(m.s.clip.w)
        );
      });
    },
  },
  {
    // the game's own uv arithmetic: no uRepeat (its geometry bakes uv
    // scale in the DCC tool), the nudge term always present, and the raw
    // uv2 shipped alongside as the perspective-correct fallback
    when: "affine",
    also: "affineLight",
    vs: (m) => {
      const uv2 = uv()
        .add(m.u.uScroll.mul(m.u.uTime))
        .add(m.u.uUvOff)
        .toVar("uv2");
      m.v.vAffineUv.assign(vec3(uv2.mul(m.s.clip.w), m.s.clip.w));
      m.v.vUvP.assign(uv2);
    },
  },
  {
    // the GTE block proper: back colour plus three directionals (the sun
    // scaled by the shared uSunK), floored per material — and the
    // degenerate-normal guard the game needs when the snap crushes thin
    // triangles. Directions point toward the light, as on the hardware.
    // Then the two-band fog (linear screen depth), and lit+fog ride to
    // the fragment packed with w so the rasteriser's interpolation
    // becomes the swim.
    when: "affineLight",
    vs: (m) => {
      // raw normal attribute (not the normalLocal varying, which
      // InstanceNode also rewrites) times the RAW mat3 of the
      // (possibly composite) model matrix — the GLSL alias expands
      // `mat3(modelMatrix) * normal` the same way
      const gteNormal = mat3(modelMatrixNode(m))
        .mul(attribute("normal", "vec3") as TslNode)
        .toVar("gteNormal");
      const safe = select(
        gteNormal.dot(gteNormal).greaterThan(1e-10),
        gteNormal.normalize(),
        vec3(0.0, 1.0, 0.0)
      ).toVar("safeNormal");
      const litGte = m.u.uAmbient
        .add(safe.dot(m.u.uGteDir0).max(0.0).mul(m.u.uGteCol0).mul(m.u.uSunK))
        .add(safe.dot(m.u.uGteDir1).max(0.0).mul(m.u.uGteCol1))
        .add(safe.dot(m.u.uGteDir2).max(0.0).mul(m.u.uGteCol2))
        .max(vec3(m.u.uAmbFloor))
        .toVar("litGte");
      // uUnlit first, then prelit. The prelit branch reads the vertex
      // colour attribute — the GLSL #ifdef USE_COLOR form, since
      // material() sets vertexColors for prelit materials; non-prelit
      // materials compile the #else (vec3(1)), a value the uPrelit gate
      // never reaches. The NodeMaterial's own vertexColors flag stays
      // OFF: three's common chain multiplies vertexColor into the
      // colorNode result (NodeMaterial.js COLOR/VERTEX-COLORS), and our
      // colorNode already applies the colour AS LIGHT — the flag would
      // double-apply it.
      const prelitLight = m.o.prelit
        ? (attribute("color", "vec3") as TslNode)
        : vec3(1.0);
      const lit = select(
        m.u.uUnlit.greaterThan(0.5),
        vec3(1.0),
        select(m.u.uPrelit.greaterThan(0.5), prelitLight, litGte)
      ).toVar("lit");
      const viewDepth = cameraViewMatrix
        .mul(m.s.worldPos)
        .z.mul(-1.0)
        .toVar("viewDepth");
      const near = viewDepth
        .sub(m.u.uFogNear)
        .div(m.u.uFogFar.sub(m.u.uFogNear))
        .clamp(0.0, 1.0)
        .toVar("near");
      const tail = viewDepth
        .sub(m.u.uFogTail.y)
        .div(m.u.uFogTail.z.sub(m.u.uFogTail.y))
        .clamp(0.0, 1.0)
        .toVar("tail");
      const fog = select(
        m.u.uNoFog.greaterThan(0.5),
        float(0.0),
        m.u.uFogTail.x.mul(near).add(float(1.0).sub(m.u.uFogTail.x).mul(tail))
      );
      m.v.vLitW.assign(vec4(lit, fog).mul(m.s.clip.w));
    },
  },
  {
    // the occlusion fade: the group index read out of the shared array,
    // once per face (int(fade + 0.5): the attribute is never negative).
    // The element read goes through the node's OWN .element(i): uniform
    // arrays pack floats one-per-vec4 slot and only this accessor formats
    // the padded slot back to the element type (the spike's finding).
    when: "fade",
    vs: (m) => {
      const fadeAttr = attribute("fade", "float");
      m.v.vFade.assign(
        select(
          fadeAttr.greaterThan(0.5),
          m.u.uFadeArr.element(fadeAttr.add(0.5).floor().toInt()),
          float(0.0)
        )
      );
    },
  },
  {
    // the game's atlas window: each face carries its tile's rect — vec4
    // (offset, size) inside the one combined CLUT page — as a `tile`
    // attribute; flat because all four corners of a tile are the same
    // rect (and an interpolating rect would smear the window across the
    // shared edge between two faces)
    when: "tile",
    vs: (m) => {
      m.v.vTile.assign(attribute("tile", "vec4"));
    },
  },
];

/**
 * The game model's fragment chunks, in the GLSL table's order. The last
 * one writes m.s.outColor, which the assembly returns as the material's
 * colorNode.
 */
const FRAGMENT_CHUNKS: TslChunk[] = [
  {
    // the dissolve proper: a 4x4 ordered dither (the PS1's screen-door
    // semi-transparency), decided before anything is sampled so
    // faded-out pixels cost no texture read. TSL's screenCoordinate is
    // the WebGPU y-down convention; the table is indexed by the GLSL
    // chunks' y-up gl_FragCoord, so flip back (the spike's finding —
    // identical on both builders).
    when: "fade",
    fs: (m) => {
      const fragYUp = vec2(
        screenCoordinate.x,
        viewportSize.y.sub(screenCoordinate.y)
      );
      const q = fragYUp.mod(4.0);
      const cell = q.x.toInt().add(q.y.toInt().mul(4));
      const matrix = array(BAYER.map((v) => float(v)));
      If(m.v.vFade.greaterThan(0.0), () => {
        m.v.vFade
          .mul(16.0)
          .greaterThan(matrix.element(cell).add(0.5))
          .discard();
      });
    },
  },
  {
    // the divide, at runtime: uAffine is a uniform switched globally, so
    // both sampling paths live in one shader
    when: "affine",
    also: "affineLight",
    fs: (m) => {
      m.s.psxUv = select(
        m.u.uAffine.greaterThan(0.5),
        m.v.vAffineUv.xy.div(m.v.vAffineUv.z),
        m.v.vUvP
      ).toVar("psxUv");
    },
  },
  {
    // the window: fractional uv repetition stays inside this face's
    // tile, so a 1x1 floor quad with uv 0..12 tiles within one atlas
    // rect — the GLSL's `uv = vTile.xy + fract(uv) * vTile.zw;`, in
    // the same slot: after the divide, before the sample
    when: "tile",
    fs: (m) => {
      m.s.psxUv = m.v.vTile.xy
        .add(m.s.psxUv.fract().mul(m.v.vTile.zw))
        .toVar("psxUvTiled");
    },
  },
  {
    // the sample and the cutout: uUseMap is known at mint (this family
    // never swaps a material between mapped and flat), the alpha test
    // keeps the two GLSL variants
    fs: (m) => {
      m.s.tex = m.o.map ? texture(m.o.map, m.s.psxUv) : (vec4(1.0) as TslNode);
      if (m.eff.alphaTest) {
        m.s.tex.a.lessThan(m.u.uAlphaTest).discard();
      } else {
        // the PS1's "colour 0 is see-through": three-psx's fixed 0.3
        m.s.tex.a.lessThan(0.3).discard();
      }
    },
  },
  {
    // the game model's fragment side: undo the w the GTE never applied,
    // per pixel — the same divide the affine uv already does
    when: "affineLight",
    fs: (m) => {
      const lf = m.v.vLitW.div(m.v.vAffineUv.z);
      m.s.color = m.s.tex.xyz.mul(m.u.uColor).mul(lf.xyz).toVar("color");
      // the game's fog: runtime tint-or-blacken, reading the affine fog
      // back out of the packed varying. The FREE mix: the chain method
      // rotates its arguments (the spike's finding).
      m.s.color.assign(
        select(
          m.u.uFogToBlack.greaterThan(0.5),
          m.s.color.mul(float(1.0).sub(lf.a)),
          mix(m.s.color, m.u.uFogColor, lf.a)
        )
      );
      // the game's output: the clamp to display range (the model carries
      // 2x lighting headroom), the NaN guard (thin triangles squeezed by
      // the snap); the fixed blend alpha rides in opacityNode
      const clamped = m.s.color.clamp(0.0, 1.0).toVar("clamped");
      m.s.outColor = select(clamped.equal(clamped), clamped, vec3(0.0));
    },
  },
];

/**
 * The TSL equivalent of `PSXContext.material(o)`: the same option sugar,
 * the same feature derivation, the same gated assembly — emitted as node
 * graphs onto a MeshBasicNodeMaterial. Throws for any effective feature
 * outside the ported set (roadmap item 8's remaining families, and the
 * three-psx path of item 9).
 */
export function psxTslMaterial(
  shared: PSXSharedUniforms,
  o: PSXMaterialOptions = {}
): THREE.MeshBasicNodeMaterial {
  const eff = effectiveFeatures({
    ...DEFAULT_FEATURES,
    ...deriveFeatures(o),
  });
  if (!eff.affineLight) {
    throw new Error(
      "@psx/tsl: only the game model (affineLight) is ported — the three-psx path is roadmap item 9"
    );
  }
  const m: PsxModel = { u: {}, v: {}, s: {}, o, eff };

  // shared context state, bound live where three reads the value object
  // every frame (colors, vectors, arrays); plain numbers freeze at mint
  // — the item-11 API will bind them by reference like material() does
  // uTime is a UNIFORM here, not a float() constant: the oracle reads
  // it as one, and a baked constant lets the GLSL compiler fold the
  // wave sines into FMAs the uniform path never forms — 1-ulp argument
  // shifts, silhouette coverage flips. The value is current at mint and
  // the pages render static, so the binding stays true.
  m.u.uTime = uniform(shared.time.value, "float");
  m.u.uJitter = float(shared.jitter.value);
  // the hold-frame wobble state: the amp is a live Vector3 (the game
  // drives it per scene), the hold-time a frozen scalar at mint
  m.u.uWobbleAmp = uniform(shared.wobbleAmp.value);
  m.u.uWobbleTime = float(shared.wobbleTime.value);
  m.u.uResolution = uniform(shared.resolution.value);
  m.u.uAmbient = uniform(shared.ambient.value);
  m.u.uFogColor = uniform(shared.fogColor.value);
  m.u.uFogNear = float(shared.fogNear.value);
  m.u.uFogFar = float(shared.fogFar.value);
  m.u.uFogTail = uniform(shared.fogTail.value);
  m.u.uGteDir0 = uniform(shared.gteDirs.value[0]);
  m.u.uGteDir1 = uniform(shared.gteDirs.value[1]);
  m.u.uGteDir2 = uniform(shared.gteDirs.value[2]);
  m.u.uGteCol0 = uniform(shared.gteCols.value[0]);
  m.u.uGteCol1 = uniform(shared.gteCols.value[1]);
  m.u.uGteCol2 = uniform(shared.gteCols.value[2]);
  m.u.uFadeArr = uniformArray(shared.fade.value, "float");
  // the game's per-material sun (its own { value } handle) and the
  // runtime affine switch, at the material's own level — exactly
  // material()'s rule: the option wins, else the shared value
  m.u.uSunK = float((o.sunK ?? shared.sunK).value);
  m.u.uAffine = float(o.affine === false ? 0 : shared.affine.value);

  // per-material uniforms — the same values material() assembles
  const {
    map = null,
    color = 0xff_ff_ff,
    unlit = false,
    noFog = false,
    scroll = [0, 0],
    uvOff = [0, 0],
    amb = 0,
    prelit = false,
    blend = null,
    alphaTest,
    wave = 0,
  } = o;
  if (map) {
    // the PS1 filtered nothing and did not decode colour: nearest texels,
    // no mipmaps, no sRGB — material()'s contract, no sugar here
    map.magFilter = THREE.NearestFilter;
    map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.NoColorSpace;
    map.needsUpdate = true;
  }
  m.u.uColor = uniform(new THREE.Color(color));
  m.u.uScroll = uniform(new THREE.Vector2(scroll[0], scroll[1]));
  m.u.uUvOff = uniform(new THREE.Vector2(uvOff[0], uvOff[1]));
  m.u.uAmbFloor = float(amb);
  m.u.uUnlit = float(unlit ? 1 : 0);
  m.u.uPrelit = float(prelit ? 1 : 0);
  m.u.uNoFog = float(noFog ? 1 : 0);
  m.u.uAlphaTest = float(alphaTest ?? 0.5);
  // the water swell amplitude: a per-material UNIFORM, as material()
  // assembles it (uWave: { value: wave }) — same fold-structure rule
  // as uTime above (the wave sines FMA against it)
  m.u.uWave = uniform(wave, "float");
  // the blend-mode pair: B/2+F/2 writes 0.5 into the fixed output alpha;
  // add/sub tint toward black instead of toward the haze
  m.u.uOut = float(blend === "half" ? 0.5 : 1);
  m.u.uFogToBlack = float(blend === "add" || blend === "sub" ? 1 : 0);

  // the varyings, declared before the flow that fills them (assignment
  // reads as a statement inside the vertex stack). affineLight is proven
  // true above (the throw), and it forces affine, so those varyings are
  // unconditional; the fade index is FLAT — an interpolating group index
  // would be a torn index — and gated on the feature
  m.v.vAffineUv = varying(vec3(0.0, 0.0, 1.0)) as TslNode;
  m.v.vUvP = varying(vec2(0.0, 0.0)) as TslNode;
  m.v.vLitW = varying(vec4(0.0, 0.0, 0.0, 1.0)) as TslNode;
  if (eff.fade) {
    m.v.vFade = varying(float(0.0)).setInterpolation("flat") as TslNode;
  }
  // the atlas window is FLAT too: all four corners of a face carry the
  // same rect, and an interpolating rect would smear across the shared
  // edge between two neighbouring tiles
  if (eff.tile) {
    m.v.vTile = varying(vec4(0.0, 0.0, 1.0, 1.0)).setInterpolation(
      "flat"
    ) as TslNode;
  }

  const chosenV = VERTEX_CHUNKS.filter((f) => gateOn(f, eff));
  const chosenF = FRAGMENT_CHUNKS.filter((f) => gateOn(f, eff));

  const mat = new THREE.MeshBasicNodeMaterial();
  mat.transparent = blend !== null;
  mat.vertexNode = Fn(() => {
    for (const c of chosenV) {
      c.vs?.(m);
    }
    return m.s.clip;
  })();
  mat.colorNode = Fn(() => {
    for (const c of chosenF) {
      c.fs?.(m);
    }
    return m.s.outColor;
  })();
  mat.opacityNode = m.u.uOut;
  return mat;
}
