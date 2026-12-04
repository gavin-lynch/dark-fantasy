// The PSX rendering context — everything on the instance, nothing on the
// module. One context owns the low-res pipeline, the post pass, and the
// shared lighting/fog state that every material minted through `.material()`
// responds to (uniforms are handed out by reference: a context update
// reaches every material at once, with no globals to collide between
// canvases, tests, or a game's two views).
//
// Ported from three-psx (MIT, codedgar) as the instance skeleton the design
// calls for (docs/psx-engine-design.md D1); the shaders now come from the
// chunk composer (D3) rather than fixed strings.
import * as THREE from "three";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import { uniform } from "three/tsl";
import type { TslNode } from "./backends/tsl.ts";
import { psxTslMaterial } from "./backends/tsl.ts";
import { deriveFeatures } from "./shared.ts";
import type { PSXMaterialOptions, PSXSharedUniforms } from "./shared.ts";

import type { Features } from "./shaders.ts";
import {
  composeBlitFragment,
  composeBlitVertex,
  composeFragment,
  composeVertex,
  DEFAULT_BLIT,
  DEFAULT_FEATURES,
} from "./shaders.ts";
import type { DitherMode, Look, ScaleMode } from "./presets.ts";
import { DITHER_MODES, LOOKS } from "./presets.ts";

export { deriveFeatures } from "./shared.ts";
export type {
  PSXMaterialOptions,
  PSXSharedUniforms,
} from "./shared.ts";

export interface PSXOptions {
  /** Bring your own renderer (e.g. from React Three Fiber). */
  renderer?: THREE.WebGLRenderer;
  /** Or a canvas to create one on. If neither is given, a canvas is created (not appended). */
  canvas?: HTMLCanvasElement;
  /** Internal render width (default 320). */
  width?: number;
  /** Internal render height (default 240). */
  height?: number;
  dither?: number;
  ditherMode?: DitherMode;
  colorBits?: number;
  scaleMode?: ScaleMode;
  /** The look to boot with (default LOOKS.hollowmere): composes the snap,
   * affine-uv and wobble settings below into one data record. Explicit
   * `wobbleHoldFps` still wins over the look's. */
  look?: Look;
  /** Vertex-wobble update rate ("hold frames"); the look's is 15. */
  wobbleHoldFps?: number;
  bloom?: number;
  bloomThreshold?: number;
  contrast?: number;
  saturation?: number;
  /** The material backend (roadmap item 11): "gl" mints chunk-composed
   * ShaderMaterials, "tsl" mints the same feature model as node graphs
   * through @psx/tsl (MeshBasicNodeMaterials) — for a WebGPURenderer,
   * native or on its WebGL fallback. The choice is permanent: materials
   * mint through the context, and the frame's pass graph is built at
   * construction with it. */
  backend?: "gl" | "tsl";
}

/** What material() hands back: a ShaderMaterial on "gl", the node
 * material with its uniforms view (the assembled nodes, attached by
 * psxTslMaterial) on "tsl". Both { value }-shaped: the game's live
 * uniform writes are backend-blind. */
export type PSXMaterial =
  | THREE.ShaderMaterial
  | (MeshBasicNodeMaterial & { uniforms: Record<string, TslNode> });

// the blend token, if a name carries one (at most one: half, add, sub)
function blendFlag(toks: Set<string>): "half" | "add" | "sub" | null {
  for (const b of ["half", "add", "sub"] as const) {
    if (toks.has(b)) {
      return b;
    }
  }
  return null;
}

// authored glTF slots back to the names the chunks read. Every TEXCOORD
// rides as a VEC2 — Blender's importer assumes exactly that and crashes
// on vec4 (io_scene_gltf2 concatenates uv arrays by row), and a format
// the DCC toolchain cannot open is not an interchange format. So the tile
// window ships split — offset in TEXCOORD_1, size in TEXCOORD_2 — and is
// stitched back here; the fade group index rides TEXCOORD_2's successor,
// padded, because the spec gives texture coordinates no scalar form.
export function renameAuthoredSlots(g: THREE.BufferGeometry): void {
  const off = g.getAttribute("uv1");
  const size = g.getAttribute("uv2");
  if (off && size && off.itemSize === 2 && size.itemSize === 2) {
    const n = off.count;
    const four = new Float32Array(n * 4);
    for (let i = 0; i < n; i += 1) {
      four[i * 4] = off.getX(i);
      four[i * 4 + 1] = off.getY(i);
      four[i * 4 + 2] = size.getX(i);
      four[i * 4 + 3] = size.getY(i);
    }
    g.setAttribute("tile", new THREE.BufferAttribute(four, 4));
    g.deleteAttribute("uv1");
    g.deleteAttribute("uv2");
  }
  const f = g.getAttribute("uv3");
  if (f && f.itemSize === 2) {
    const one = new Float32Array(f.count);
    for (let i = 0; i < f.count; i += 1) {
      one[i] = f.getX(i);
    }
    g.setAttribute("fade", new THREE.BufferAttribute(one, 1));
    g.deleteAttribute("uv3");
  }
}

/** The game's per-material draw flags: a decal polygon-offsets into the
 * wall it decorates, and the depth test/write opt-outs. Pure GL state —
 * no shader chunk involved, so they compose with any feature set. */
export function applyDrawFlags(
  m: THREE.Material,
  { decal, depthTest, depthWrite }: PSXMaterialOptions
): void {
  if (decal) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -8 * (typeof decal === "number" ? decal : 1);
  }
  if (depthTest === false) {
    m.depthTest = false;
  }
  if (depthWrite === false) {
    m.depthWrite = false;
  }
}

export class PSXContext {
  readonly renderer: THREE.WebGLRenderer;
  /** True if this instance created (and should dispose) the renderer. */
  readonly ownsRenderer: boolean;
  /** the material backend the context mints for (PSXOptions.backend) */
  readonly backend: "gl" | "tsl";
  readonly shared: PSXSharedUniforms;
  readonly target: THREE.WebGLRenderTarget;
  readonly blitMaterial: THREE.ShaderMaterial;

  scaleMode: ScaleMode;
  wobbleHoldFps: number;

  private readonly blitScene = new THREE.Scene();
  private readonly blitCamera = new THREE.OrthographicCamera(
    -1,
    1,
    1,
    -1,
    0,
    1
  );
  private outputWidth = 0;
  private outputHeight = 0;

  constructor({
    renderer,
    canvas,
    width = 320,
    height = 240,
    dither = 1.0,
    ditherMode = DITHER_MODES["Bayer 4x4"],
    colorBits = 5,
    scaleMode = "fit",
    look = LOOKS.hollowmere,
    wobbleHoldFps = look.wobble.holdFps,
    bloom = 0,
    bloomThreshold = 0.6,
    contrast = 1.0,
    saturation = 1.0,
    backend = "gl",
  }: PSXOptions = {}) {
    this.scaleMode = scaleMode;
    this.wobbleHoldFps = wobbleHoldFps;
    this.backend = backend;

    if (renderer) {
      this.renderer = renderer;
      this.ownsRenderer = false;
      const size = renderer.getSize(new THREE.Vector2());
      this.outputWidth = size.x;
      this.outputHeight = size.y;
    } else {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
      this.renderer.setPixelRatio(1);
      this.ownsRenderer = true;
      this.outputWidth = this.renderer.domElement.width;
      this.outputHeight = this.renderer.domElement.height;
    }

    // the whole point of D1: this state hangs off the instance, not the module
    this.shared = {
      resolution: { value: new THREE.Vector2(width, height) },
      time: { value: 0 },
      wobbleTime: { value: 0 },
      // the look's picture knobs: snap and affine are the runtime 1/0 the
      // shaders branch on; the wobble amp is the hold-frame crackle
      wobbleAmp: { value: new THREE.Vector3(...look.wobble.amp) },
      jitter: { value: look.snap ? 1 : 0 },
      ambient: { value: new THREE.Color(0x40_40_50) },
      lightColor: { value: new THREE.Color(0xff_ff_ff) },
      lightDir: { value: new THREE.Vector3(-0.5, -1, -0.3).normalize() },
      pointPos: { value: new THREE.Vector3() },
      pointColor: { value: new THREE.Color(0xff_c3_6a) },
      pointRange: { value: 0 },
      fogColor: { value: new THREE.Color(0x00_00_00) },
      fogNear: { value: 4 },
      fogFar: { value: 24 },
      // (share of the near fog, tail start, tail end): with no tail the
      // near band carries everything, which is the plain three-psx fog
      fogTail: { value: new THREE.Vector3(1, 1000, 2000) },
      gteDirs: {
        value: [
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(0, 1, 0),
        ],
      },
      gteCols: {
        value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
      },
      sunK: { value: 1 },
      affine: { value: look.affine ? 1 : 0 },
      fade: { value: new Array<number>(24).fill(0) },
    };
    if (backend === "tsl") {
      // live numeric shared state: a UniformNode IS a { value } box, so
      // handing out nodes for the number entries lets the game's
      // per-frame writes (U.uTime.value = t, the input snap/affine
      // toggles) land on the node the material graph reads. Object and
      // array entries need nothing: the bindings hold the same objects
      // and the game mutates them in place.
      const num = (v: number): { value: number } =>
        uniform(v, "float") as unknown as { value: number };
      this.shared.time = num(0);
      this.shared.wobbleTime = num(0);
      this.shared.jitter = num(look.snap ? 1 : 0);
      this.shared.pointRange = num(0);
      this.shared.fogNear = num(4);
      this.shared.fogFar = num(24);
      this.shared.sunK = num(1);
      this.shared.affine = num(look.affine ? 1 : 0);
    }

    this.target = new THREE.WebGLRenderTarget(width, height, {
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
      depthBuffer: true,
    });

    this.blitMaterial = new THREE.ShaderMaterial({
      vertexShader: composeBlitVertex(),
      fragmentShader: composeBlitFragment(DEFAULT_BLIT),
      uniforms: {
        uScene: { value: this.target.texture },
        uResolution: this.shared.resolution,
        uDither: { value: dither },
        uDitherScale: { value: 1.0 },
        uDitherMode: { value: ditherMode },
        uColorLevels: { value: 2 ** colorBits - 1 },
        uBloom: { value: bloom },
        uBloomThreshold: { value: bloomThreshold },
        uContrast: { value: contrast },
        uSaturation: { value: saturation },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.blitScene.add(
      new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blitMaterial)
    );
  }

  /** Canvas element (append it yourself when the context created the renderer). */
  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  get resolution(): THREE.Vector2 {
    return this.shared.resolution.value;
  }

  /** Set the OUTPUT size in pixels (canvas size, not internal resolution). */
  setSize(width: number, height: number): this {
    this.outputWidth = width;
    this.outputHeight = height;
    if (this.ownsRenderer) {
      this.renderer.setSize(width, height);
    }
    return this;
  }

  /** Set the INTERNAL render resolution (e.g. 320x240). */
  setResolution(width: number, height: number): this {
    this.target.setSize(width, height);
    this.shared.resolution.value.set(width, height);
    return this;
  }

  setColorBits(bits: number): this {
    this.blitMaterial.uniforms.uColorLevels.value = 2 ** bits - 1;
    return this;
  }

  /** one node per live per-material { value } box (the day/night sunK
   * handle): minted on first use, the same box always yields the same
   * node, sync() pushes the box's current value into it */
  private readonly liveNodes = new WeakMap<{ value: unknown }, TslNode>();
  private readonly liveSyncs: [
    TslNode & { value: unknown },
    { value: unknown },
  ][] = [];

  live = (box: { value: unknown }): TslNode => {
    let n = this.liveNodes.get(box);
    if (!n) {
      n = uniform(box.value, "float") as unknown as TslNode;
      this.liveNodes.set(box, n);
      this.liveSyncs.push([n as TslNode & { value: unknown }, box]);
    }
    return n;
  };

  /** Push the live boxes into their nodes. The frame boundary is the
   * load-bearing moment (PSXFrame.renderAsync calls this before its
   * first pass): between frames, bind groups rebuild and the value
   * ships; mid-frame writes arrive too late for the built bindings
   * (the pair-ten law). */
  sync(): this {
    for (const [n, box] of this.liveSyncs) {
      n.value = box.value;
    }
    return this;
  }

  /**
   * Fog: the near depth cue (near..far), and optionally a long thin tail
   * ({ a, near, far }) — the near band only reaches `a`, the rest builds to
   * the tail's end, so distant hills fade in layers (the game's landscape).
   */
  setFog(
    color: THREE.ColorRepresentation,
    near: number,
    far: number,
    tail?: { a: number; near: number; far: number } | null
  ): this {
    this.shared.fogColor.value.set(color);
    this.shared.fogNear.value = near;
    this.shared.fogFar.value = far;
    if (tail) {
      this.shared.fogTail.value.set(tail.a, tail.near, tail.far);
    } else {
      this.shared.fogTail.value.set(1, 1000, 2000);
    }
    return this;
  }

  setLight(
    dir: THREE.Vector3 | [number, number, number],
    color: THREE.ColorRepresentation,
    ambient: THREE.ColorRepresentation
  ): this {
    const d = Array.isArray(dir) ? new THREE.Vector3(...dir) : dir;
    this.shared.lightDir.value.copy(d).normalize();
    this.shared.lightColor.value.set(color);
    this.shared.ambient.value.set(ambient);
    return this;
  }

  setPointLight(
    pos: THREE.Vector3 | [number, number, number],
    color: THREE.ColorRepresentation,
    range: number
  ): this {
    const p = Array.isArray(pos) ? new THREE.Vector3(...pos) : pos;
    this.shared.pointPos.value.copy(p);
    this.shared.pointColor.value.set(color);
    this.shared.pointRange.value = range;
    return this;
  }

  /** Aspect ratio the scene camera should use for the current scale mode. */
  get viewAspect(): number {
    const res = this.resolution;
    if (this.scaleMode === "stretch") {
      return this.outputWidth / Math.max(1, this.outputHeight);
    }
    if (this.scaleMode === "integer") {
      return res.x / res.y;
    }
    return 4 / 3; // 'fit': every PS1 video mode displayed at 4:3
  }

  /**
   * GTE directional light `i` (0 = the sun: its colour is scaled by the
   * shared `sunK`, so a day/night cycle drives one number). `dir` points
   * toward the light. Slots left unset stay black — they add nothing.
   */
  setGteLight(
    i: number,
    dir: THREE.Vector3 | [number, number, number],
    color: THREE.ColorRepresentation,
    k = 1
  ): this {
    const d = Array.isArray(dir) ? new THREE.Vector3(...dir) : dir;
    this.shared.gteDirs.value[i].copy(d).normalize();
    const c = new THREE.Color(color);
    this.shared.gteCols.value[i].set(c.r * k, c.g * k, c.b * k);
    return this;
  }

  /** the GTE back colour (ambient), scaled by k — the game's setAmbient */
  setGteAmbient(color: THREE.ColorRepresentation, k = 1): this {
    const c = new THREE.Color(color);
    this.shared.ambient.value.set(c.r * k, c.g * k, c.b * k);
    return this;
  }

  /** Raise or lower fade group `i` (0..23): 0 solid, 1 gone. Shared state —
   * one call moves every material that opted into the fade chunk, which is
   * how the game dissolves whole occluding walls as the player walks. */
  setFade(i: number, v: number): this {
    this.shared.fade.value[i] = v;
    return this;
  }

  /**
   * Switch the context's picture knobs to a named look (LOOKS): snap,
   * affine uv and the hold-frame wobble, all live — shared uniforms reach
   * every material minted from this context. The look's fog SHAPE is boot
   * data for the consumer (it owns the fog colour and calls setFog); the
   * frame's CRT/quantise/low-res half is applied by PSXFrame.setLook.
   */
  setLook(look: Look): this {
    this.shared.jitter.value = look.snap ? 1 : 0;
    this.shared.affine.value = look.affine ? 1 : 0;
    this.shared.wobbleAmp.value.set(...look.wobble.amp);
    this.wobbleHoldFps = look.wobble.holdFps;
    return this;
  }

  /** the context-wide uniforms, handed out by reference: one context update
   * reaches every material at once (entries whose chunk is compiled out are
   * simply unused — three drops them at link) */
  private contextUniforms(): Record<string, THREE.IUniform> {
    const s = this.shared;
    return {
      uTime: s.time,
      uResolution: s.resolution,
      uJitter: s.jitter,
      uWobbleAmp: s.wobbleAmp,
      uWobbleTime: s.wobbleTime,
      uAmbient: s.ambient,
      uLightColor: s.lightColor,
      uLightDir: s.lightDir,
      uPointPos: s.pointPos,
      uPointColor: s.pointColor,
      uPointRange: s.pointRange,
      uFogColor: s.fogColor,
      uFogNear: s.fogNear,
      uFogFar: s.fogFar,
      uFogTail: s.fogTail,
      // the GTE path's state (harmless when the chunk is compiled out)
      uGteDir: s.gteDirs,
      uGteCol: s.gteCols,
      uFade: s.fade,
    };
  }

  /** Create a PSX material bound to this context, assembled from feature
   * chunks. Each sugar option switches on its gated chunk; explicit
   * `features` entries still win (docs/psx-engine-design.md D3). */
  material(o: PSXMaterialOptions = {}): PSXMaterial {
    if (this.backend === "tsl") {
      // the same option sugar, feature derivation and assembly order,
      // emitted as node graphs (backends/tsl.ts); the draw flags are
      // base-Material state, the blend block rides inside the emitter
      const m = psxTslMaterial(this.shared, o, this.live);
      applyDrawFlags(m, o);
      return m;
    }
    const {
      map = null,
      color = 0xff_ff_ff,
      unlit = false,
      noFog = false,
      opacity = 1.0,
      scroll = [0, 0],
      wave = 0,
      doubleSide = false,
      blend = null,
      amb = 0,
      prelit = false,
      vertexColors = false,
      alphaTest,
      uvOff,
      sunK,
      affine,
      filter = true,
    } = o;
    if (map && filter) {
      // the PS1 filtered nothing and did not decode colour: nearest texels,
      // no mipmaps, no sRGB (the blit pass does no re-encode either)
      map.magFilter = THREE.NearestFilter;
      map.minFilter = THREE.NearestFilter;
      map.generateMipmaps = false;
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;
      map.colorSpace = THREE.NoColorSpace;
      map.needsUpdate = true;
    }

    const active: Features = { ...DEFAULT_FEATURES, ...deriveFeatures(o) };
    const m = new THREE.ShaderMaterial({
      vertexShader: composeVertex(active),
      fragmentShader: composeFragment(active),
      transparent: opacity < 1 || blend !== null,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      // the prelit mode reads three's USE_COLOR vertex attribute
      vertexColors: prelit || vertexColors,
      uniforms: {
        uMap: { value: map },
        uUseMap: { value: !!map },
        uColor: { value: new THREE.Color(color) },
        uUnlit: { value: unlit },
        uNoFog: { value: noFog },
        uOpacity: { value: opacity },
        uScroll: { value: new THREE.Vector2(...scroll) },
        uWave: { value: wave },
        uRepeat: {
          value: map ? map.repeat.clone() : new THREE.Vector2(1, 1),
        },
        // the blend-mode pair: B/2+F/2 writes 0.5 into the fixed output
        // alpha; add/sub tint toward black instead of toward the haze
        uOut: { value: blend === "half" ? 0.5 : 1 },
        uFogToBlack: { value: blend === "add" || blend === "sub" ? 1 : 0 },
        uAmbFloor: { value: amb },
        uPrelit: { value: prelit ? 1 : 0 },
        uAlphaTest: { value: alphaTest ?? 0.5 },
        uUvOff: { value: new THREE.Vector2(...(uvOff ?? [0, 0])) },
        // the game's per-material sun (its own { value } handle, driven by
        // the day/night cycle) and the runtime affine switch
        uSunK: sunK ?? this.shared.sunK,
        uAffine: affine === false ? { value: 0 } : this.shared.affine,
        // shared by reference — context updates propagate to every material
        ...this.contextUniforms(),
      },
    });
    if (blend) {
      // the hardware drew these straight onto the framebuffer: no depth
      // writes (transparent things never occluded), and B-F as
      // dst - src — the PS1's own subtraction order
      m.depthWrite = false;
      if (blend === "add") {
        m.blending = THREE.AdditiveBlending;
      } else if (blend === "sub") {
        m.blending = THREE.CustomBlending;
        m.blendEquation = THREE.ReverseSubtractEquation;
        m.blendSrc = THREE.OneFactor;
        m.blendDst = THREE.OneFactor;
      }
    }
    applyDrawFlags(m, o);
    return m;
  }

  /**
   * Replace every mesh material under `root` with a PSX material, honoring
   * name flags authored in the DCC tool (e.g. Blender material names):
   * `*_unlit`, `*_nofog`, `*_cutout` (double-sided alpha cutout) — the
   * three-psx convention — extended with this library's feature unions:
   * `*_prelit` (vertex colours ARE the light; bake them in COLOR_0),
   * `*_tile` (atlas windows; a vec4 offset/size per face), `*_fade` (the
   * occlusion fade groups; a scalar per face), `*_half`/`*_add`/`*_sub`
   * (the PS1 blending modes). Flags are whole `_`-separated tokens, so a
   * material called `textile_wall` does not read as `tile`.
   *
   * glTF has no custom attribute semantics, so the per-face attributes
   * ride documented texture-coordinate slots — all VEC2, the shape
   * Blender's importer assumes — and are renamed back here: TEXCOORD_1
   * (offset) + TEXCOORD_2 (size) -> `tile`, TEXCOORD_3 (group index,
   * padded) -> `fade`. COLOR_0 arrives as `color` on its own.
   */
  applyToGLTF(
    root: THREE.Object3D,
    o: {
      /** texture for every rebound material (authored geometry-only files;
       * a material's own map from the file wins when there is one) */
      map?: THREE.Texture | null;
      /** the feature set to mint with (e.g. {affineLight: true} for the
       * game model); defaults to the library's own, as material() does */
      features?: Partial<Features>;
    } = {}
  ): this {
    root.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) {
        return;
      }
      const mesh = child as THREE.Mesh;
      const src = mesh.material as THREE.MeshStandardMaterial | undefined;
      const name = src?.name ?? "";
      const toks = new Set<string>(name.split("_"));
      renameAuthoredSlots(mesh.geometry);
      const map = src?.map ?? o.map ?? null;
      if (map) {
        // the PSX contract for any sampled map: raw texels, point
        // sampling. A map from the file arrives tagged sRGB with
        // mipmap-linear filtering by the loader — this is a renderer of
        // authored bytes, so every map (ours or the file's) is normalised
        map.magFilter = THREE.NearestFilter;
        map.minFilter = THREE.NearestFilter;
        map.generateMipmaps = false;
        map.colorSpace = THREE.NoColorSpace;
      }
      mesh.material = this.material({
        map,
        color: map ? 0xff_ff_ff : (src?.color ?? 0xff_ff_ff),
        doubleSide: toks.has("cutout"),
        unlit: toks.has("unlit"),
        noFog: toks.has("nofog"),
        prelit: toks.has("prelit"),
        tile: toks.has("tile"),
        fade: toks.has("fade"),
        blend: blendFlag(toks),
        features: o.features,
      });
    });
    return this;
  }

  private viewport(): [number, number, number, number] {
    const cw = this.outputWidth;
    const ch = this.outputHeight;
    const res = this.resolution;

    if (this.scaleMode === "integer") {
      const k = Math.max(1, Math.floor(Math.min(cw / res.x, ch / res.y)));
      const w = res.x * k;
      const h = res.y * k;
      return [(cw - w) / 2, (ch - h) / 2, w, h];
    }
    if (this.scaleMode === "fit") {
      const aspect = 4 / 3;
      let w = cw;
      let h = w / aspect;
      if (h > ch) {
        h = ch;
        w = h * aspect;
      }
      return [(cw - w) / 2, (ch - h) / 2, w, h];
    }
    return [0, 0, cw, ch];
  }

  /** Render one frame. `time` (seconds) drives scroll/wobble animation. */
  render(scene: THREE.Scene, camera: THREE.Camera, time = 0): this {
    this.sync();
    this.shared.time.value = time;
    this.shared.wobbleTime.value =
      Math.floor(time * this.wobbleHoldFps) / this.wobbleHoldFps;

    const r = this.renderer;
    // setRenderTarget applies the target's own viewport in raw texels;
    // setViewport would take CSS pixels and scale by pixelRatio, which under
    // a borrowed renderer (dpr > 1, say R3F's) overshoots the target and
    // captures only its lower-left corner
    r.setRenderTarget(this.target);
    r.render(scene, camera);

    r.setRenderTarget(null);
    r.setViewport(0, 0, this.outputWidth, this.outputHeight);
    r.clear();
    r.setViewport(...this.viewport());
    r.render(this.blitScene, this.blitCamera);
    return this;
  }

  dispose(): void {
    this.target.dispose();
    this.blitMaterial.dispose();
    if (this.ownsRenderer) {
      this.renderer.dispose();
    }
  }
}
