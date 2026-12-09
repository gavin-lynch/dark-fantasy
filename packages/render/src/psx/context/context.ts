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
import { uniform } from "../compose/tsl/nodes.ts";
import type { PsxNodeMaterial, TslNode } from "../compose/tsl/material.ts";
import { psxTslMaterial } from "../compose/tsl/material.ts";
import type { PSXMaterialOptions, PSXSharedUniforms } from "../core/shared.ts";
import type { Features } from "../core/features.ts";
import type { DitherMode, Look, ScaleMode } from "../presets/looks.ts";
import { DITHER_MODES, LOOKS } from "../presets/looks.ts";
import { PSXBlit } from "./blit.ts";
import { applyDrawFlags, blendFlag, renameAuthoredSlots } from "./gltf.ts";
import { glMaterial } from "./material-gl.ts";
import { createSharedUniforms } from "./state.ts";

export { deriveFeatures } from "../core/shared.ts";
export type {
  PSXMaterialOptions,
  PSXSharedUniforms,
} from "../core/shared.ts";
export {
  applyDrawFlags,
  renameAuthoredSlots,
  toAuthoredSlots,
} from "./gltf.ts";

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
  /** The look to boot with (default LOOKS.period): composes the snap,
   * affine-uv and wobble settings below into one data record. Explicit
   * `wobbleHoldFps` still wins over the look's. Hosts pass any named
   * Look when they want title-specific CRT/fog dressing. */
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
export type PSXMaterial = THREE.ShaderMaterial | PsxNodeMaterial;

/** Live picture switches the context owns (docs D6); frame owns the rest. */
export type ContextFeatureName = "snap" | "affine";
export type ContextFeatures = Record<ContextFeatureName, boolean>;

export class PSXContext {
  readonly renderer: THREE.WebGLRenderer;
  /** True if this instance created (and should dispose) the renderer. */
  readonly ownsRenderer: boolean;
  /** the material backend the context mints for (PSXOptions.backend) */
  readonly backend: "gl" | "tsl";
  readonly shared: PSXSharedUniforms;
  /** the simple pipeline render() draws through (hosts without PSXFrame) */
  readonly blit: PSXBlit;

  wobbleHoldFps: number;

  constructor({
    renderer,
    canvas,
    width = 320,
    height = 240,
    dither = 1.0,
    ditherMode = DITHER_MODES["Bayer 4x4"],
    colorBits = 5,
    scaleMode = "fit",
    look = LOOKS.period,
    wobbleHoldFps = look.wobble.holdFps,
    bloom = 0,
    bloomThreshold = 0.6,
    contrast = 1.0,
    saturation = 1.0,
    backend = "gl",
  }: PSXOptions = {}) {
    this.wobbleHoldFps = wobbleHoldFps;
    this.backend = backend;

    let outputWidth: number;
    let outputHeight: number;
    if (renderer) {
      this.renderer = renderer;
      this.ownsRenderer = false;
      const size = renderer.getSize(new THREE.Vector2());
      outputWidth = size.x;
      outputHeight = size.y;
    } else {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
      this.renderer.setPixelRatio(1);
      this.ownsRenderer = true;
      outputWidth = this.renderer.domElement.width;
      outputHeight = this.renderer.domElement.height;
    }

    // the whole point of D1: this state hangs off the instance, not the module
    this.shared = createSharedUniforms(width, height, look, backend);
    this.blit = new PSXBlit({
      width,
      height,
      resolution: this.shared.resolution,
      dither,
      ditherMode,
      colorBits,
      bloom,
      bloomThreshold,
      contrast,
      saturation,
      scaleMode,
      outputWidth,
      outputHeight,
    });
  }

  /** the blit's low-res scene target */
  get target(): THREE.WebGLRenderTarget {
    return this.blit.target;
  }

  /** the blit pass material (dither, colour depth, bloom, grade uniforms) */
  get blitMaterial(): THREE.ShaderMaterial {
    return this.blit.material;
  }

  get scaleMode(): ScaleMode {
    return this.blit.scaleMode;
  }

  set scaleMode(mode: ScaleMode) {
    this.blit.scaleMode = mode;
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
    this.blit.outputWidth = width;
    this.blit.outputHeight = height;
    if (this.ownsRenderer) {
      this.renderer.setSize(width, height);
    }
    return this;
  }

  /** Set the INTERNAL render resolution (e.g. 320x240). */
  setResolution(width: number, height: number): this {
    this.blit.target.setSize(width, height);
    this.shared.resolution.value.set(width, height);
    return this;
  }

  setColorBits(bits: number): this {
    this.blit.setColorBits(bits);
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
    let node = this.liveNodes.get(box);
    if (!node) {
      node = uniform(box.value, "float") as unknown as TslNode;
      this.liveNodes.set(box, node);
      this.liveSyncs.push([node as TslNode & { value: unknown }, box]);
    }
    return node;
  };

  /** Push the live boxes into their nodes. The frame boundary is the
   * load-bearing moment (PSXFrame.renderAsync calls this before its
   * first pass): between frames, bind groups rebuild and the value
   * ships; mid-frame writes arrive too late for the built bindings
   * (the pair-ten law). */
  sync(): this {
    for (const [node, box] of this.liveSyncs) {
      node.value = box.value;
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
    const direction = Array.isArray(dir) ? new THREE.Vector3(...dir) : dir;
    this.shared.lightDir.value.copy(direction).normalize();
    this.shared.lightColor.value.set(color);
    this.shared.ambient.value.set(ambient);
    return this;
  }

  setPointLight(
    pos: THREE.Vector3 | [number, number, number],
    color: THREE.ColorRepresentation,
    range: number
  ): this {
    const position = Array.isArray(pos) ? new THREE.Vector3(...pos) : pos;
    this.shared.pointPos.value.copy(position);
    this.shared.pointColor.value.set(color);
    this.shared.pointRange.value = range;
    return this;
  }

  /** Aspect ratio the scene camera should use for the current scale mode. */
  get viewAspect(): number {
    return this.blit.viewAspect(this.resolution);
  }

  /**
   * GTE directional light `i` (0 = the sun: its colour is scaled by the
   * shared `sunK`, so a day/night cycle drives one number). `dir` points
   * toward the light. Slots left unset stay black — they add nothing.
   */
  setGteLight(
    slot: number,
    dir: THREE.Vector3 | [number, number, number],
    color: THREE.ColorRepresentation,
    scale = 1
  ): this {
    const direction = Array.isArray(dir) ? new THREE.Vector3(...dir) : dir;
    this.shared.gteDirs.value[slot].copy(direction).normalize();
    const col = new THREE.Color(color);
    this.shared.gteCols.value[slot].set(
      col.r * scale,
      col.g * scale,
      col.b * scale
    );
    return this;
  }

  /** the GTE back colour (ambient), scaled by k — the game's setAmbient */
  setGteAmbient(color: THREE.ColorRepresentation, scale = 1): this {
    const col = new THREE.Color(color);
    this.shared.ambient.value.set(col.r * scale, col.g * scale, col.b * scale);
    return this;
  }

  /** Raise or lower fade group `i` (0..23): 0 solid, 1 gone. Shared state —
   * one call moves every material that opted into the fade chunk, which is
   * how the game dissolves whole occluding walls as the player walks. */
  setFade(group: number, level: number): this {
    this.shared.fade.value[group] = level;
    return this;
  }

  /**
   * Switch the context's picture knobs to a named look (LOOKS): snap,
   * affine uv and the hold-frame wobble, all live — shared uniforms reach
   * every material minted from this context. The look's fog SHAPE is boot
   * data for the consumer (it owns the fog colour and calls setFog); the
   * frame's CRT/quantise/low-res half is applied by PSXFrame.setLook.
   * Live per-switch flips (debug keys, menus) go through setFeature.
   */
  setLook(look: Look): this {
    this.shared.jitter.value = look.snap ? 1 : 0;
    this.shared.affine.value = look.affine ? 1 : 0;
    this.shared.wobbleAmp.value.set(...look.wobble.amp);
    this.wobbleHoldFps = look.wobble.holdFps;
    return this;
  }

  /**
   * Flip one runtime picture switch (D6): the game owns keys/menus/URL;
   * the context owns the uniforms. Unknown names are a type error.
   */
  setFeature(name: ContextFeatureName, value: boolean): this {
    if (name === "snap") {
      this.shared.jitter.value = value ? 1 : 0;
    } else {
      this.shared.affine.value = value ? 1 : 0;
    }
    return this;
  }

  /** Readable snapshot of the context's live picture switches (D6). */
  features(): ContextFeatures {
    return {
      snap: this.shared.jitter.value > 0.5,
      affine: this.shared.affine.value > 0.5,
    };
  }

  /** Create a PSX material bound to this context, assembled from feature
   * chunks. Each sugar option switches on its gated chunk; explicit
   * `features` entries still win (docs/psx-engine-design.md D3). */
  material(opts: PSXMaterialOptions = {}): PSXMaterial {
    if (this.backend === "tsl") {
      // the same option sugar, feature derivation and assembly order,
      // emitted as node graphs (compose/tsl/material.ts); the draw flags are
      // base-Material state, the blend block rides inside the emitter
      const mat = psxTslMaterial(this.shared, opts, this.live);
      applyDrawFlags(mat, opts);
      return mat;
    }
    return glMaterial(this.shared, opts);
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
    opts: {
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
      const map = src?.map ?? opts.map ?? null;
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
        features: opts.features,
      });
    });
    return this;
  }

  /** Render one frame. `time` (seconds) drives scroll/wobble animation. */
  render(scene: THREE.Scene, camera: THREE.Camera, time = 0): this {
    this.sync();
    this.shared.time.value = time;
    this.shared.wobbleTime.value =
      Math.floor(time * this.wobbleHoldFps) / this.wobbleHoldFps;

    this.blit.draw(this.renderer, scene, camera, this.resolution);
    return this;
  }

  dispose(): void {
    this.blit.dispose();
    if (this.ownsRenderer) {
      this.renderer.dispose();
    }
  }
}
