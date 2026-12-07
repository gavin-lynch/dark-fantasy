// @psx/tsl — the TSL backend (docs/psx-engine-design.md D2): the same
// chunk tables the GLSL prints (shaders/material.ts), lowered to node
// graphs by ir/tsl.ts instead. The same `effectiveFeatures`/`gateOn`
// predicates choose the same chunks in the same order, and the graph keeps
// the GLSL's operation order, because the acceptance bar is identical
// pixels (golden pairs eight and nine own the eye). What lives here is the
// part only a node material has: binding the uniforms as nodes, the
// builtins the chunks read, and the draw state. Frame passes live in
// passes/tsl/.
import type { IUniform } from "three";
import * as THREE from "three/webgpu";
import {
  Fn,
  attribute,
  buffer,
  cameraProjectionMatrix,
  cameraViewMatrix,
  float,
  instanceIndex,
  modelWorldMatrix,
  positionGeometry,
  uniform,
  uniformArray,
  uv,
  setNode,
} from "./nodes.ts";
import type { Features } from "../../core/features.ts";
import { DEFAULT_FEATURES, effectiveFeatures } from "../../core/features.ts";
import type {
  PSXMaterialOptions,
  PSXSharedUniforms,
} from "../../core/shared.ts";
import { deriveFeatures } from "../../core/shared.ts";
import { TslLowering } from "../../ir/tsl.ts";
import { FRAGMENT, VERTEX } from "../../shaders/material.ts";

import type { TslNode } from "./nodes.ts";

export type { TslNode } from "./nodes.ts";

/** the TSL backend's material: the graph's own nodes under the classic
 * uniforms-map shape */
export type PsxNodeMaterial = THREE.MeshBasicNodeMaterial & {
  uniforms: Record<string, TslNode & IUniform>;
};

/** bound uniforms by schema name (uGteDir/uGteCol: one node per element) */
type Bound = Record<string, TslNode | TslNode[]>;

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
const modelMatrixNode = (eff: Features): TslNode => {
  if (!eff.instancing) {
    return modelWorldMatrix;
  }
  return Fn((builder: { object: THREE.Object3D }) => {
    const mesh = builder.object as THREE.InstancedMesh;
    const matrices = buffer(mesh.instanceMatrix.array, "mat4", mesh.count);
    return modelWorldMatrix.mul(matrices.element(instanceIndex));
  })();
};

/**
 * The shared context state, bound live where three reads the value object
 * every frame (colors, vectors, arrays). Plain numbers: a "tsl" context
 * makes its shared numeric entries UNIFORM NODES (UniformNode is
 * { value }-shaped, so the game's per-frame writes — uniforms.uTime.value = t,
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
  const node = box as unknown as TslNode & { isNode?: boolean };
  return node.isNode ? node : make(box.value);
};

const bindShared = (
  u: Bound,
  shared: PSXSharedUniforms,
  opts: PSXMaterialOptions,
  live?: (box: { value: unknown }) => TslNode
): void => {
  // uTime is a UNIFORM here, not a float() constant: the oracle reads
  // it as one, and a baked constant lets the GLSL compiler fold the
  // wave sines into FMAs the uniform path never forms — 1-ulp argument
  // shifts, silhouette coverage flips. The value is current at mint and
  // the pages render static, so the binding stays true.
  u.uTime = liveNum(shared.time, (v) => uniform(v, "float"));
  // uJitter rides the classic snap's MIX weight — a folded constant
  // there invites an FMA the oracle's uniform path never forms (the
  // binding law), so it is a uniform node too
  u.uJitter = liveNum(shared.jitter, (v) => uniform(v, "float"));
  // the hold-frame wobble state: the amp is a live Vector3 (the game
  // drives it per scene), the hold-time a frozen scalar at mint
  u.uWobbleAmp = uniform(shared.wobbleAmp.value);
  u.uWobbleTime = liveNum(shared.wobbleTime, (v) => float(v));
  u.uResolution = uniform(shared.resolution.value);
  u.uAmbient = uniform(shared.ambient.value);
  u.uFogColor = uniform(shared.fogColor.value);
  u.uFogNear = liveNum(shared.fogNear, (v) => float(v));
  u.uFogFar = liveNum(shared.fogFar, (v) => float(v));
  u.uFogTail = uniform(shared.fogTail.value);
  u.uGteDir = shared.gteDirs.value.map((d) => uniform(d));
  u.uGteCol = shared.gteCols.value.map((c) => uniform(c));
  u.uFade = uniformArray(shared.fade.value, "float");
  // the three-psx lighting state: the single directional and the point
  // light, all live shared objects (the demo drives setLight/setPoint-
  // Light through the context); ambient and the fog band are bound above
  u.uLightDir = uniform(shared.lightDir.value);
  u.uLightColor = uniform(shared.lightColor.value);
  u.uPointPos = uniform(shared.pointPos.value);
  u.uPointColor = uniform(shared.pointColor.value);
  u.uPointRange = liveNum(shared.pointRange, (v) => uniform(v, "float"));
  // the game's per-material sun (its own { value } handle) and the
  // runtime affine switch, at the material's own level — exactly
  // material()'s rule: the option wins, else the shared value
  const sunBox = opts.sunK ?? shared.sunK;
  u.uSunK = liveNum(sunBox, (v) => (live ? live(sunBox) : float(v)));
  u.uAffine =
    opts.affine === false ? float(0) : liveNum(shared.affine, (v) => float(v));
};

/** What the per-material binding reads back for the assembly tail. */
interface MaterialState {
  blend: PSXMaterialOptions["blend"];
  opacity: number;
}

/** The per-material uniforms — the same values material() assembles. */
const bindMaterial = (u: Bound, opts: PSXMaterialOptions): MaterialState => {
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
  } = opts;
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
  u.uColor = uniform(new THREE.Color(color));
  u.uScroll = uniform(new THREE.Vector2(scroll[0], scroll[1]));
  u.uUvOff = uniform(new THREE.Vector2(uvOff[0], uvOff[1]));
  u.uAmbFloor = float(amb);
  u.uUnlit = float(unlit ? 1 : 0);
  u.uPrelit = float(prelit ? 1 : 0);
  u.uNoFog = float(noFog ? 1 : 0);
  u.uAlphaTest = float(alphaTest ?? 0.5);
  // the water swell amplitude: a per-material UNIFORM, as material()
  // assembles it (uWave: { value: wave }) — same fold-structure rule
  // as uTime (the wave sines FMA against it)
  u.uWave = uniform(wave, "float");
  // the classic-path per-material pair: the fixed output alpha and the
  // texture repeat, snapshotted the way material() assembles them
  // (uOpacity: { value: opacity }; uRepeat: map.repeat.clone())
  u.uOpacity = uniform(opacity, "float");
  u.uRepeat = uniform(map ? map.repeat.clone() : new THREE.Vector2(1, 1));
  // the blend-mode pair: B/2+F/2 writes 0.5 into the fixed output alpha;
  // add/sub tint toward black instead of toward the haze
  u.uOut = float(blend === "half" ? 0.5 : 1);
  u.uFogToBlack = float(blend === "add" || blend === "sub" ? 1 : 0);
  return { blend, opacity };
};

/**
 * The TSL equivalent of `PSXContext.material(o)`: the same option sugar,
 * the same feature derivation, the same gated assembly — emitted as node
 * graphs onto a MeshBasicNodeMaterial.
 */
export function psxTslMaterial(
  shared: PSXSharedUniforms,
  opts: PSXMaterialOptions = {},
  live?: (box: { value: unknown }) => TslNode
): PsxNodeMaterial {
  const eff = effectiveFeatures({
    ...DEFAULT_FEATURES,
    ...deriveFeatures(opts),
  });
  const u: Bound = {};
  bindShared(u, shared, opts, live);
  const { blend, opacity } = bindMaterial(u, opts);
  const lowering = new TslLowering({
    eff,
    uniforms: u,
    // uUseMap is known at mint (this family never swaps a material between
    // mapped and flat), so the sample keeps one side
    statics: { uUseMap: Boolean(opts.map) },
    textures: { uMap: opts.map ?? null },
    // the prelit branch reads the vertex colour attribute, the GLSL's
    // #ifdef USE_COLOR form (material() sets vertexColors for prelit
    // materials). The NodeMaterial's own vertexColors flag stays OFF:
    // three's common chain multiplies vertexColor into the colorNode
    // result, and our colorNode already applies the colour AS LIGHT.
    defines: { USE_COLOR: Boolean(opts.prelit) },
    builtins: {
      // the RAW attributes, not the positionLocal/normalLocal varyings: for
      // an InstancedMesh three's common chain rewrites those to
      // instanceMatrix·position, which would apply the instance matrix
      // twice under the composite model matrix
      position: () => positionGeometry,
      normal: () => attribute("normal", "vec3") as TslNode,
      color: () => attribute("color", "vec3") as TslNode,
      uv: () => uv(),
      modelMatrix: () => modelMatrixNode(eff),
      projectionMatrix: () => cameraProjectionMatrix,
      viewMatrix: () => cameraViewMatrix,
    },
  });

  const mat = new THREE.MeshBasicNodeMaterial();
  mat.side = opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide;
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
  setNode(
    mat,
    "vertexNode",
    Fn(() => {
      lowering.stage(VERTEX);
      return lowering.position;
    })()
  );
  setNode(
    mat,
    "colorNode",
    Fn(() => {
      lowering.stage(FRAGMENT);
      return lowering.color;
    })()
  );
  // the fixed alpha: the game model writes its blend-mode constant, the
  // three-psx path its opacity times the sampled texel's alpha. The latter
  // is deferred: the colour graph builds first and creates the sample the
  // alpha multiplies
  setNode(mat, "opacityNode", lowering.alphaNode(FRAGMENT));
  // the classic uniforms-map shape over the graph's own nodes: the game's
  // live per-material writes (m.uniforms.uColor.value.set(...), the debug
  // uv nudges, hero tints) mutate the very objects the nodes hold, so a
  // write reaches the material exactly like the shared { value } boxes do
  // on the ShaderMaterial path. The frame boundary is the sync point for
  // replaced NUMBER values (the context's live bridges); object values are
  // live by reference either way.
  return Object.assign(mat, {
    uniforms: Object.fromEntries(
      Object.entries(u).filter(([, node]) => !Array.isArray(node))
    ) as Record<string, TslNode & IUniform>,
  });
}
