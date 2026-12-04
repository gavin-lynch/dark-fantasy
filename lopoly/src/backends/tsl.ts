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
// Scope of this module today: both material paths. The game model —
// affineLight (affine uv·w + per-vertex GTE + two-band fog packed with
// w), the binary snap, FADE's flat dither, scroll/uvOff, alphaTest, the
// blend output values, the atlas tile window, prelit vertex colours,
// wobble, the wave sines, and the instancing alias (item 8). The
// three-psx path — the plain gouraud directional and its point-light
// branch, the gte3 trio, radial and tail-band fog, the soft jitter
// snap, the uRepeat'd affine uv chain with its nudge variant, the
// blend modes and their draw states (item 9). What remains un-ported
// is the frame-pass graph (item 10).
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
  length,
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
  abs: () => TslNode;
  add: (x: TslNode | number) => TslNode;
  and: (x: TslNode | boolean) => TslNode;
  assign: (x: TslNode) => TslNode;
  clamp: (a: TslNode | number, b: TslNode | number) => TslNode;
  div: (x: TslNode | number) => TslNode;
  discard: () => TslNode;
  dot: (x: TslNode) => TslNode;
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
  sample: (uv: TslNode) => TslNode;
  select: (ifTrue: TslNode, ifFalse: TslNode) => TslNode;
  setInterpolation: (t: string) => TslNode;
  sin: () => TslNode;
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
    // the three-psx snap: a MIX toward the snapped grid by uJitter
    // (0..1, the demo's dither), the divide unguarded — the game's own
    // binary snap below is the affineLight variant (the demo's geometry
    // never crosses clip.w <= 0, the game's crushed decals can)
    when: "snap",
    unless: "affineLight",
    vs: (m) => {
      If(m.u.uJitter.greaterThan(0.0), () => {
        const grid = m.u.uResolution.mul(0.5).toVar("grid");
        const snapped = m.s.clip.xy
          .div(m.s.clip.w)
          .mul(grid)
          .add(0.5)
          .floor()
          .div(grid)
          .mul(m.s.clip.w)
          .toVar("snapped");
        m.s.clip.xy.assign(mix(m.s.clip.xy, snapped, m.u.uJitter));
      });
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
    // the three-psx uv: the texture repeat rides the shader (uRepeat,
    // snapshotted from the map), the scroll is a multiply-add, and the
    // affine stream carries uv·w — no perspective-correct twin (that
    // alternative lives only in the game model's runtime switch)
    when: "affine",
    unless: ["uvOff", "affineLight"],
    vs: (m) => {
      m.v.vAffineUv.assign(
        vec3(
          uv().mul(m.u.uRepeat).add(m.u.uScroll.mul(m.u.uTime)).mul(m.s.clip.w),
          m.s.clip.w
        )
      );
    },
  },
  {
    // the nudge variant of the classic chain: the decal slide and the
    // torchlit wall-shove, under the same multiply-add
    when: "affine",
    also: "uvOff",
    unless: "affineLight",
    vs: (m) => {
      m.v.vAffineUv.assign(
        vec3(
          uv()
            .mul(m.u.uRepeat)
            .add(m.u.uScroll.mul(m.u.uTime))
            .add(m.u.uUvOff)
            .mul(m.s.clip.w),
          m.s.clip.w
        )
      );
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
    // the three-psx lighting: one directional (the demo's setLight). The
    // normal goes through the (possibly composite) model matrix — the
    // alias rotates normals too — and the block is self-contained here,
    // so the GLSL table's separate pointLight slot lands as the guarded
    // inner branch in the same else body
    when: "gouraud",
    unless: "gte3",
    vs: (m) => {
      If(m.u.uUnlit.greaterThan(0.5), () => {
        m.v.vLight.assign(vec3(1.0));
      }).Else(() => {
        const worldNormal = mat3(modelMatrixNode(m))
          .mul(attribute("normal", "vec3") as TslNode)
          .normalize()
          .toVar("worldNormal");
        const diff = worldNormal
          .dot(m.u.uLightDir.mul(-1.0))
          .max(0.0)
          .toVar("diff");
        m.v.vLight.assign(
          m.u.uAmbient.add(m.u.uLightColor.mul(diff)).toVar("litDir")
        );
        if (m.eff.pointLight) {
          If(m.u.uPointRange.greaterThan(0.0), () => {
            const toLight = m.u.uPointPos
              .sub(m.s.worldPos.xyz)
              .toVar("toLight");
            const dist = length(toLight).toVar("dist");
            const att = float(1.0)
              .sub(dist.div(m.u.uPointRange))
              .clamp(0.0, 1.0)
              .toVar("att");
            att.assign(att.mul(att));
            const pdiff = worldNormal
              .dot(toLight.div(dist.max(0.001)))
              .max(0.0)
              .toVar("pdiff");
            m.v.vLight.assign(
              m.v.vLight.add(
                m.u.uPointColor
                  .mul(att)
                  .mul(mix(float(0.35), float(1.0), pdiff))
              )
            );
          });
        }
      });
    },
  },
  {
    // the classic-path GTE trio: the same three-directional math the
    // game model's affineLight pack computes (degenerate-normal guard,
    // sun on slot 0, per-material floor), landing in the PLAIN vLight
    // varying — perspective-correct, no w packed, no swim
    when: "gte3",
    vs: (m) => {
      If(m.u.uUnlit.greaterThan(0.5), () => {
        m.v.vLight.assign(vec3(1.0));
      }).Else(() => {
        const gteNormal = mat3(modelMatrixNode(m))
          .mul(attribute("normal", "vec3") as TslNode)
          .toVar("gteNormal");
        const safe = select(
          gteNormal.dot(gteNormal).greaterThan(1e-10),
          gteNormal.normalize(),
          vec3(0.0, 1.0, 0.0)
        ).toVar("safeNormal");
        m.v.vLight.assign(
          m.u.uAmbient
            .add(
              safe.dot(m.u.uGteDir0).max(0.0).mul(m.u.uGteCol0).mul(m.u.uSunK)
            )
            .add(safe.dot(m.u.uGteDir1).max(0.0).mul(m.u.uGteCol1))
            .add(safe.dot(m.u.uGteDir2).max(0.0).mul(m.u.uGteCol2))
            .max(vec3(m.u.uAmbFloor))
        );
      });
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
  {
    // the three-psx fog: RADIAL eye distance, the demo's flat linear
    // band (the game model's screen-depth twin lands with its family)
    when: "fog",
    unless: ["fogTail", "affineLight"],
    vs: (m) => {
      const depth = cameraViewMatrix
        .mul(m.s.worldPos)
        .xyz.length()
        .toVar("depth");
      m.v.vFog.assign(
        depth
          .sub(m.u.uFogNear)
          .div(m.u.uFogFar.sub(m.u.uFogNear))
          .clamp(0.0, 1.0)
      );
    },
  },
  {
    // the classic path with the game's tail: linear screen depth, the
    // same two-band blend the affineLight pack computes — but landing
    // in the plain perspective-correct vFog, no w in sight
    when: "fog",
    also: "fogTail",
    unless: "affineLight",
    vs: (m) => {
      const depth = cameraViewMatrix
        .mul(m.s.worldPos)
        .z.mul(-1.0)
        .toVar("depth");
      const near = depth
        .sub(m.u.uFogNear)
        .div(m.u.uFogFar.sub(m.u.uFogNear))
        .clamp(0.0, 1.0)
        .toVar("near");
      const tail = depth
        .sub(m.u.uFogTail.y)
        .div(m.u.uFogTail.z.sub(m.u.uFogTail.y))
        .clamp(0.0, 1.0)
        .toVar("tail");
      m.v.vFog.assign(
        m.u.uFogTail.x.mul(near).add(float(1.0).sub(m.u.uFogTail.x).mul(tail))
      );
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
    // the three-psx divide: no runtime switch on this path, affine is
    // the only sampling (the varying's z is the clip w it rode out on)
    when: "affine",
    unless: "affineLight",
    fs: (m) => {
      m.s.psxUv = m.v.vAffineUv.xy.div(m.v.vAffineUv.z).toVar("psxUv");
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
    // the three-psx colour chain: the interpolated vertex light, applied
    // per pixel with the material colour — the affineLight chain below
    // is the game model's own (w-packed, un-divided, clamped)
    when: "gouraud",
    unless: "gte3",
    fs: (m) => {
      m.s.color = m.s.tex.xyz.mul(m.u.uColor).mul(m.v.vLight).toVar("color");
    },
  },
  {
    // the gte3 twin (the composer carries the same statement twice —
    // same maths, different feature gate)
    when: "gte3",
    fs: (m) => {
      m.s.color = m.s.tex.xyz.mul(m.u.uColor).mul(m.v.vLight).toVar("color");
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
  {
    // the three-psx fog: a runtime un-fog per material (uNoFog), tinting
    // toward the shared haze — the blend-toward-black variant lands with
    // that family
    when: "fog",
    unless: ["blend", "affineLight"],
    fs: (m) => {
      If(m.u.uNoFog.lessThan(0.5), () => {
        m.s.color.assign(mix(m.s.color, m.u.uFogColor, m.v.vFog));
      });
    },
  },
  {
    // the semi-transparency modes blend against what is already in the
    // framebuffer, so fog must darken toward black, not tint toward
    // haze — a runtime select on uFogToBlack (add/sub set it)
    when: "fog",
    also: "blend",
    fs: (m) => {
      If(m.u.uNoFog.lessThan(0.5), () => {
        m.s.color.assign(
          select(
            m.u.uFogToBlack.greaterThan(0.5),
            m.s.color.mul(float(1.0).sub(m.v.vFog)),
            mix(m.s.color, m.u.uFogColor, m.v.vFog)
          )
        );
      });
    },
  },
  {
    // the three-psx output: colour as-is (no clamp, no NaN guard — the
    // demo never crushes thin triangles), fixed alpha uOpacity * tex.a
    // riding in the material's opacity node (see the assembly tail)
    unless: ["blend", "affineLight"],
    fs: (m) => {
      m.s.outColor = m.s.color;
    },
  },
  {
    // the blend output: the fixed alpha (0.5 for 'half', 1 for add/sub)
    // replaces the texel multiply — the hardware's B/2+F/2 register
    when: "blend",
    unless: "affineLight",
    fs: (m) => {
      m.s.outColor = m.s.color;
    },
  },
];

/**
 * The shared context state, bound live where three reads the value object
 * every frame (colors, vectors, arrays). Plain numbers: a "tsl" context
 * makes its shared numeric entries UNIFORM NODES (UniformNode is
 * { value }-shaped, so the game's per-frame writes — U.uTime.value = t,
 * the input debug toggles — land on the node the graph reads); a plain
 * { value } box still freezes at mint, which is what the static golden
 * pages hand in. `live` bridges per-material boxes the same way (the
 * day/night sunK): the context keeps one node per box and pushes the
 * box's current value into it at each frame boundary.
 */
const liveNum = (
  box: { value: number },
  make: (v: number) => TslNode
): TslNode => {
  const n = box as unknown as TslNode & { isNode?: boolean };
  return n.isNode ? n : make(box.value);
};

const bindShared = (
  m: PsxModel,
  shared: PSXSharedUniforms,
  o: PSXMaterialOptions,
  live?: (box: { value: unknown }) => TslNode
): void => {
  // uTime is a UNIFORM here, not a float() constant: the oracle reads
  // it as one, and a baked constant lets the GLSL compiler fold the
  // wave sines into FMAs the uniform path never forms — 1-ulp argument
  // shifts, silhouette coverage flips. The value is current at mint and
  // the pages render static, so the binding stays true.
  m.u.uTime = liveNum(shared.time, (v) => uniform(v, "float"));
  // uJitter rides the classic snap's MIX weight — a folded constant
  // there invites an FMA the oracle's uniform path never forms (the
  // binding law), so it is a uniform node too
  m.u.uJitter = liveNum(shared.jitter, (v) => uniform(v, "float"));
  // the hold-frame wobble state: the amp is a live Vector3 (the game
  // drives it per scene), the hold-time a frozen scalar at mint
  m.u.uWobbleAmp = uniform(shared.wobbleAmp.value);
  m.u.uWobbleTime = liveNum(shared.wobbleTime, (v) => float(v));
  m.u.uResolution = uniform(shared.resolution.value);
  m.u.uAmbient = uniform(shared.ambient.value);
  m.u.uFogColor = uniform(shared.fogColor.value);
  m.u.uFogNear = liveNum(shared.fogNear, (v) => float(v));
  m.u.uFogFar = liveNum(shared.fogFar, (v) => float(v));
  m.u.uFogTail = uniform(shared.fogTail.value);
  m.u.uGteDir0 = uniform(shared.gteDirs.value[0]);
  m.u.uGteDir1 = uniform(shared.gteDirs.value[1]);
  m.u.uGteDir2 = uniform(shared.gteDirs.value[2]);
  m.u.uGteCol0 = uniform(shared.gteCols.value[0]);
  m.u.uGteCol1 = uniform(shared.gteCols.value[1]);
  m.u.uGteCol2 = uniform(shared.gteCols.value[2]);
  m.u.uFadeArr = uniformArray(shared.fade.value, "float");
  // the three-psx lighting state: the single directional and the point
  // light, all live shared objects (the demo drives setLight/setPoint-
  // Light through the context); ambient and the fog band are bound above
  m.u.uLightDir = uniform(shared.lightDir.value);
  m.u.uLightColor = uniform(shared.lightColor.value);
  m.u.uPointPos = uniform(shared.pointPos.value);
  m.u.uPointColor = uniform(shared.pointColor.value);
  m.u.uPointRange = liveNum(shared.pointRange, (v) => uniform(v, "float"));
  // the game's per-material sun (its own { value } handle) and the
  // runtime affine switch, at the material's own level — exactly
  // material()'s rule: the option wins, else the shared value
  const sunBox = o.sunK ?? shared.sunK;
  m.u.uSunK = liveNum(sunBox, (v) => (live ? live(sunBox) : float(v)));
  m.u.uAffine =
    o.affine === false ? float(0) : liveNum(shared.affine, (v) => float(v));
};

/** What the per-material binding reads back for the assembly tail. */
interface MaterialState {
  blend: PSXMaterialOptions["blend"];
  opacity: number;
}

/** The per-material uniforms — the same values material() assembles. */
const bindMaterial = (m: PsxModel, o: PSXMaterialOptions): MaterialState => {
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
    opacity = 1.0,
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
  // as uTime (the wave sines FMA against it)
  m.u.uWave = uniform(wave, "float");
  // the classic-path per-material pair: the fixed output alpha and the
  // texture repeat, snapshotted the way material() assembles them
  // (uOpacity: { value: opacity }; uRepeat: map.repeat.clone())
  m.u.uOpacity = uniform(opacity, "float");
  m.u.uRepeat = uniform(map ? map.repeat.clone() : new THREE.Vector2(1, 1));
  // the blend-mode pair: B/2+F/2 writes 0.5 into the fixed output alpha;
  // add/sub tint toward black instead of toward the haze
  m.u.uOut = float(blend === "half" ? 0.5 : 1);
  m.u.uFogToBlack = float(blend === "add" || blend === "sub" ? 1 : 0);
  return { blend, opacity };
};

/**
 * The varyings, declared before the flow that fills them (assignment
 * reads as a statement inside the vertex stack). affine is forced true
 * under affineLight (effectiveFeatures), so vAffineUv rides both paths;
 * the packed vUvP/vLitW belong to the game model alone, and the plain
 * vLight/vFog to the three-psx path — perspective-correct, the rasteriser
 * interpolates them the modern way. The fade index is FLAT — an
 * interpolating group index would be a torn index — and the atlas
 * window rect is FLAT too (all four corners of a face carry the same
 * rect, and an interpolating rect would smear across the shared edge
 * between two neighbouring tiles); both gated on the feature.
 */
const declareVaryings = (m: PsxModel): void => {
  const { eff } = m;
  if (eff.affine) {
    m.v.vAffineUv = varying(vec3(0.0, 0.0, 1.0)) as TslNode;
  }
  if (eff.affineLight) {
    m.v.vUvP = varying(vec2(0.0, 0.0)) as TslNode;
    m.v.vLitW = varying(vec4(0.0, 0.0, 0.0, 1.0)) as TslNode;
  } else {
    if (eff.gouraud || eff.gte3) {
      m.v.vLight = varying(vec3(0.0, 0.0, 0.0)) as TslNode;
    }
    if (eff.fog) {
      m.v.vFog = varying(float(0.0)) as TslNode;
    }
  }
  if (eff.fade) {
    m.v.vFade = varying(float(0.0)).setInterpolation("flat") as TslNode;
  }
  if (eff.tile) {
    m.v.vTile = varying(vec4(0.0, 0.0, 1.0, 1.0)).setInterpolation(
      "flat"
    ) as TslNode;
  }
};

/**
 * The TSL equivalent of `PSXContext.material(o)`: the same option sugar,
 * the same feature derivation, the same gated assembly — emitted as node
 * graphs onto a MeshBasicNodeMaterial. Both feature paths are ported:
 * the game model (item 8) and the three-psx path (item 9).
 */
export function psxTslMaterial(
  shared: PSXSharedUniforms,
  o: PSXMaterialOptions = {},
  live?: (box: { value: unknown }) => TslNode
): THREE.MeshBasicNodeMaterial {
  const eff = effectiveFeatures({
    ...DEFAULT_FEATURES,
    ...deriveFeatures(o),
  });
  const m: PsxModel = { u: {}, v: {}, s: {}, o, eff };
  bindShared(m, shared, o, live);
  const { blend, opacity } = bindMaterial(m, o);
  declareVaryings(m);

  const chosenV = VERTEX_CHUNKS.filter((f) => gateOn(f, eff));
  const chosenF = FRAGMENT_CHUNKS.filter((f) => gateOn(f, eff));

  const mat = new THREE.MeshBasicNodeMaterial();
  mat.side = o.doubleSide ? THREE.DoubleSide : THREE.FrontSide;
  mat.transparent = blend !== null || opacity < 1;
  if (blend) {
    // the hardware drew these straight onto the framebuffer (the same
    // draw-state block material() runs): no depth writes, and B-F as
    // dst - src — the PS1's own subtraction order
    mat.depthWrite = false;
    if (blend === "add") {
      mat.blending = THREE.AdditiveBlending;
    } else if (blend === "sub") {
      mat.blending = THREE.CustomBlending;
      mat.blendEquation = THREE.ReverseSubtractEquation;
      mat.blendSrc = THREE.OneFactor;
      mat.blendDst = THREE.OneFactor;
    }
  }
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
  // the fixed alpha: the game model writes its blend-mode constant, the
  // three-psx path its opacity times the sampled texel's alpha (the
  // GLSL's `vec4(color, uOpacity * tex.a)`). The classic one is a
  // DEFERRED Fn: the flow emits the color chain (where the sample
  // chunk fills m.s.tex) before the alpha multiply, so the texture
  // read exists by the time this body runs — at mint it does not yet
  mat.opacityNode =
    eff.affineLight || eff.blend
      ? m.u.uOut
      : (Fn(() => m.u.uOpacity.mul(m.s.tex.a))() as TslNode);
  // the classic uniforms-map shape over the graph's own nodes: the game's
  // live per-material writes (m.uniforms.uColor.value.set(...), the debug
  // uv nudges, hero tints) mutate the very objects the nodes hold, so a
  // write reaches the material exactly like the shared { value } boxes do
  // on the ShaderMaterial path. The frame boundary is the sync point for
  // replaced NUMBER values (the context's live bridges); object values are
  // live by reference either way.
  (mat as unknown as { uniforms: Record<string, TslNode> }).uniforms = m.u;
  return mat;
}
