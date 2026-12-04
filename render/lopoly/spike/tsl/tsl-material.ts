// The D2 gate spike (docs/psx-engine-design.md): the game model's hardest
// shader chunks, ported from lopoly's GLSL composer to three's TSL. Three
// chunks decide whether `@psx/tsl` is a backend or a someday —
//   1. the affine `uv·w` varying (clip-space w packed per vertex, divided
//      per pixel, with the runtime uAffine switch and the vUvP fallback),
//   2. per-vertex GTE lighting (three dir lights, the sun scaled by uSunK,
//      the ambient floor, the degenerate-normal guard, lit+fog repacked
//      with w so the rasteriser's interpolation carries the swim),
//   3. FADE's flat-interpolated group index and the 4×4 ordered dither,
// plus the affineLight path's binary vertex snap (they share the clip
// chain, so porting one without the other would prove less than it looks).
//
// No shader string appears here: the material is a MeshBasicNodeMaterial
// driven entirely through node graphs — the contract a real backend
// adapter would have to honour. Operation order follows the GLSL chunks
// statement for statement, because the parity bar is byte-identical
// pixels, not eyeballs.
import * as THREE from "three/webgpu";
import {
  Fn,
  If,
  array,
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  float,
  mat3,
  mix,
  modelWorldMatrix,
  normalLocal,
  positionLocal,
  screenCoordinate,
  select,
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
import type { PSXSharedUniforms } from "../../src/context.ts";

/** The per-material half of the game-model contract (PSXMaterialOptions
 * restricted to what these chunks read; the defaults are `material()`'s). */
export interface NodeMaterialOptions {
  map?: THREE.Texture | null;
  color?: THREE.ColorRepresentation;
  unlit?: boolean;
  noFog?: boolean;
  scroll?: [number, number];
  uvOff?: [number, number];
  /** the GTE per-material ambient floor (the option sugar calls `amb`) */
  amb?: number;
  prelit?: boolean;
  fade?: boolean;
  /** the fixed output alpha (the blend token's uOut) */
  out?: number;
  /** fog darkens toward black instead of tinting (the add/sub modes) */
  fogToBlack?: boolean;
  /** false = the per-material affine opt-out (uAffine 0 for this material) */
  affine?: boolean;
  /** false = trust the texture's own filtering, as `material()` does */
  filter?: boolean;
}

// the PS1's screen-door matrix, the same 16 values the FADE chunk ships
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * The TSL equivalent of `psx.material({ features: { affineLight: true },
 * fade })`. Context state binds by reference where three's uniforms read
 * it live (colors, vectors, arrays); plain numbers freeze at creation — a
 * full backend adapter would mint references the way material() does, the
 * spike only renders one fixed moment.
 */
export function psxNodeMaterial(
  shared: PSXSharedUniforms,
  o: NodeMaterialOptions = {}
): THREE.MeshBasicNodeMaterial {
  const {
    map = null,
    color = 0xff_ff_ff,
    unlit = false,
    noFog = false,
    scroll = [0, 0],
    uvOff = [0, 0],
    amb = 0,
    prelit = false,
    fade = false,
    out = 1,
    fogToBlack = false,
    affine,
    filter = true,
  } = o;

  if (map && filter) {
    // the PS1 filtered nothing and did not decode colour: the same
    // contract material() applies (the node path gets no such sugar)
    map.magFilter = THREE.NearestFilter;
    map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.NoColorSpace;
    map.needsUpdate = true;
  }

  // shared context state, bound live where three reads it every frame
  const uAmbient = uniform(shared.ambient.value);
  const uFogColor = uniform(shared.fogColor.value);
  const uFogNear = float(shared.fogNear.value);
  const uFogFar = float(shared.fogFar.value);
  const uFogTail = uniform(shared.fogTail.value);
  const uResolution = uniform(shared.resolution.value);
  const uGteDir = shared.gteDirs.value.map((d) => uniform(d));
  const uGteCol = shared.gteCols.value.map((c) => uniform(c));
  const uFadeArr = uniformArray(shared.fade.value, "float");
  // frozen scalars (the page sets context state before minting materials)
  const uTime = float(shared.time.value);
  const uJitter = float(shared.jitter.value);
  const uSunK = float(shared.sunK.value);
  const uAffine = float(affine === false ? 0 : shared.affine.value);
  // per-material uniforms
  const uColor = uniform(new THREE.Color(color));
  const uScroll = uniform(new THREE.Vector2(scroll[0], scroll[1]));
  const uUvOff = uniform(new THREE.Vector2(uvOff[0], uvOff[1]));
  const uAmbFloor = float(amb);
  const uOut = float(out);
  const uFogToBlack = float(fogToBlack ? 1 : 0);
  const uUnlit = float(unlit ? 1 : 0);
  const uPrelit = float(prelit ? 1 : 0);
  const uNoFog = float(noFog ? 1 : 0);

  // the varyings, declared before the flow that fills them; assignment
  // reads as statements inside the vertex stack (assign needs a stack)
  const vAffineUv = varying(vec3(0.0, 0.0, 1.0));
  const vUvP = varying(vec2(0.0, 0.0));
  const vLitW = varying(vec4(0.0, 0.0, 0.0, 1.0));
  // flat: an interpolating group index would be a torn index
  const vFade = fade ? varying(float(0.0)).setInterpolation("flat") : null;

  // ---------- the vertex stage, in the chunks' own order ----------
  // the clip chain is built once and shared by the varyings: VarNodes are
  // cached per builder, so the varyings read the same `clip` the output
  // position is (the GLSL chunks compute it once too)
  const vertex = Fn(() => {
    // vec3 pos = position; (the wobble chunk is off in this feature set)
    // vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    // vec4 clip = projectionMatrix * viewMatrix * worldPos;
    const worldPos = modelWorldMatrix
      .mul(vec4(positionLocal, 1.0))
      .toVar("worldPos");
    const clip = cameraProjectionMatrix
      .mul(cameraViewMatrix)
      .mul(worldPos)
      .toVar("clip");
    // the game's snap: binary (uSnap is 0 or 1, never a mix), guarded
    // against clip.w <= 0 — vertices behind the camera must not divide
    If(uJitter.greaterThan(0.5).and(clip.w.greaterThan(0.0)), () => {
      const grid = uResolution.mul(0.5).toVar("grid");
      clip.xy.assign(
        clip.xy.div(clip.w).mul(grid).add(0.5).floor().div(grid).mul(clip.w)
      );
    });

    // vec2 uv2 = uv + uScroll * uTime + uUvOff;
    const uv2 = uv().add(uScroll.mul(uTime)).add(uUvOff).toVar("uv2");
    // vAffineUv = vec3(uv2 * clip.w, clip.w); vUvP = uv2;
    vAffineUv.assign(vec3(uv2.mul(clip.w), clip.w));
    vUvP.assign(uv2);

    // the GTE block: back colour plus three directionals (the sun scaled
    // by the shared uSunK), floored per material, with the
    // degenerate-normal guard the game needs when the snap crushes thin
    // triangles. Directions point toward the light, as on the hardware.
    const gteNormal = mat3(modelWorldMatrix)
      .mul(normalLocal)
      .toVar("gteNormal");
    const safe = select(
      gteNormal.dot(gteNormal).greaterThan(1e-10),
      gteNormal.normalize(),
      vec3(0.0, 1.0, 0.0)
    ).toVar("safeNormal");
    const litGte = uAmbient
      .add(safe.dot(uGteDir[0]).max(0.0).mul(uGteCol[0]).mul(uSunK))
      .add(safe.dot(uGteDir[1]).max(0.0).mul(uGteCol[1]))
      .add(safe.dot(uGteDir[2]).max(0.0).mul(uGteCol[2]))
      .max(vec3(uAmbFloor))
      .toVar("litGte");
    // uUnlit first, then prelit: the spike authors no vertex colours, so
    // the prelit branch is vec3(1) — the same value the GLSL #else emits
    const lit = select(
      uUnlit.greaterThan(0.5),
      vec3(1.0),
      select(uPrelit.greaterThan(0.5), vec3(1.0), litGte)
    ).toVar("lit");

    // the game's fog: linear screen depth (-vp.z), a near band plus a
    // long thin tail; then lit and fog ride to the fragment packed with w
    const viewDepth = cameraViewMatrix
      .mul(worldPos)
      .z.mul(-1.0)
      .toVar("viewDepth");
    const near = viewDepth
      .sub(uFogNear)
      .div(uFogFar.sub(uFogNear))
      .clamp(0.0, 1.0)
      .toVar("near");
    const tail = viewDepth
      .sub(uFogTail.y)
      .div(uFogTail.z.sub(uFogTail.y))
      .clamp(0.0, 1.0)
      .toVar("tail");
    const fog = select(
      uNoFog.greaterThan(0.5),
      float(0.0),
      uFogTail.x.mul(near).add(float(1.0).sub(uFogTail.x).mul(tail))
    );
    vLitW.assign(vec4(lit, fog).mul(clip.w));

    // the occlusion fade: the group index read out of the shared array,
    // once per face (int(fade + 0.5): the attribute is never negative).
    // SPIKE FINDING: the generic element(arr, i) proxy emits raw name[i]
    // — wrong for uniform arrays, whose floats live one-per-vec4 slot. The
    // correct door is the node's own .element(i), which formats the padded
    // slot to the declared element type (the GLSL fallback's dim error
    // proved the padding; .element handles it on both builders).
    if (vFade) {
      const fadeAttr = attribute("fade", "float");
      vFade.assign(
        select(
          fadeAttr.greaterThan(0.5),
          uFadeArr.element(fadeAttr.add(0.5).floor().toInt()),
          float(0.0)
        )
      );
    }
    return clip;
  })();

  // ---------- the fragment stage ----------
  const m = new THREE.MeshBasicNodeMaterial();
  m.transparent = out < 1; // the blend modes write a fixed alpha, not 1
  m.vertexNode = vertex;

  m.colorNode = Fn(() => {
    // the dissolve proper: a 4x4 ordered dither (the PS1's screen-door
    // semi-transparency), decided before anything is sampled so
    // faded-out pixels cost no texture read
    if (vFade) {
      // SPIKE FINDING: TSL's screenCoordinate is the WebGPU convention
      // (y down: viewportHeight - gl_FragCoord.y); the GLSL chunks index
      // the dither table by raw gl_FragCoord (y up). Flip back — this
      // spelling is identical on both builders.
      const fragYUp = vec2(
        screenCoordinate.x,
        viewportSize.y.sub(screenCoordinate.y)
      );
      const q = fragYUp.mod(4.0);
      // ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0)): the fragment centres
      // are exact half-steps, truncation and floor agree on these
      const cell = q.x.toInt().add(q.y.toInt().mul(4));
      const matrix = array(BAYER.map((v) => float(v)));
      If(vFade.greaterThan(0.0), () => {
        vFade.mul(16.0).greaterThan(matrix.element(cell).add(0.5)).discard();
      });
    }
    // the divide, at runtime: uAffine is a uniform switched globally, so
    // both sampling paths live in one shader
    const psxUv = select(
      uAffine.greaterThan(0.5),
      vAffineUv.xy.div(vAffineUv.z),
      vUvP
    ).toVar("psxUv");
    const tex = map ? texture(map, psxUv) : vec4(1.0);
    // the PS1's "colour 0 is see-through": the fixed 0.3 threshold
    tex.a.lessThan(0.3).discard();
    // undo the w the GTE never applied, per pixel — the same divide the
    // affine uv already does
    const lf = vLitW.div(vAffineUv.z);
    const colorOut = tex.rgb.mul(uColor).mul(lf.rgb).toVar("color");
    colorOut.assign(
      select(
        uFogToBlack.greaterThan(0.5),
        colorOut.mul(float(1.0).sub(lf.a)),
        // SPIKE FINDING: the .mix(other, ratio) chain emits its arguments
        // rotated (mix(other, ratio, receiver)) — the free function is the
        // honest spelling of the GLSL chunks' mix(color, fog, t)
        mix(colorOut, uFogColor, lf.a)
      )
    );
    // the game's output: the clamp to display range (the model carries
    // 2x lighting headroom) and the NaN guard (thin triangles squeezed
    // by the snap), then the fixed blend alpha
    const clamped = colorOut.clamp(0.0, 1.0).toVar("clamped");
    return select(clamped.equal(clamped), clamped, vec3(0.0));
  })();
  m.opacityNode = uOut;
  return m;
}
