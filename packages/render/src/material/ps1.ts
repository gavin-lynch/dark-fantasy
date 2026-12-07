// The PS1 renderer — now a thin adapter over lopoly (docs/psx-engine-design.md,
// migration). Every feature lives in loploy/: the chunk-composed shaders, the
// instance context, the CLUT authoring, the frame graph. This file keeps the
// game's exact API — mat's MatOpts semantics, the live U uniform table, the
// Frame lifecycle — so the 21 files importing it change not at all.
//
// What replaced what: U is a view over the context's shared uniforms (the
// same objects the game mutated before, so a write reaches every material);
// mat maps MatOpts onto PSXContext.material's options + gated features;
// Frame extends PSXFrame and keeps resize()'s window coupling. The engine's
// shaders, the CLUT maths and the pass graph are each proven byte-identical
// to what this file used to contain (lopoly/test: parity, clut, golden).
import * as THREE from "three";
import { PSXContext, PSXFrame, RES, LOOKS } from "../psx/index.ts";
import type {
  ContextFeatureName,
  ContextFeatures,
  Look,
} from "../psx/index.ts";

THREE.ColorManagement.enabled = false; // work in plain 0..1 display values, like the hardware

export {
  CRT,
  RES,
  LOOKS,
  ps1Texture,
  rng,
} from "../psx/index.ts";
export type {
  ContextFeatureName,
  ContextFeatures,
  Look,
} from "../psx/index.ts";
// lopoly's glTF-slot renamer, bridged for the level loader (the one auditable
// src→lopoly door stays this file)
export { renameAuthoredSlots } from "../psx/index.ts";

export function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43_758.5453;
  return s - Math.floor(s);
}

// The context is lazy: materials mint through it, but in tests this module
// loads headless — creating a WebGLRenderer at import time would throw. The
// context's own renderer never draws anything in the game's path (the frame
// owns the real one); uniforms are renderer-independent, so sharing them
// across the two is exactly how the game's global U always worked.
let ctx: PSXContext | null = null;
let door: "gl" | "tsl" | null = null;

/** The `?gpu=` door (roadmap item 11): gpu=tsl mints every material
 * through lopoly's TSL backend and the frame runs on native WebGPU.
 * core() reads the URL itself — the context is lazy, and an explicit
 * setter could run after a module-level material minted the first one.
 * setGPUBackend stays for tests and hosts without a URL. */
export function setGPUBackend(b: "gl" | "tsl"): void {
  if (ctx) {
    throw new Error("ps1: the GPU backend is fixed once materials mint");
  }
  door = b;
}

function backend(): "gl" | "tsl" {
  if (door) {
    return door;
  }
  return typeof location !== "undefined" &&
    new URLSearchParams(location.search).get("gpu") === "tsl"
    ? "tsl"
    : "gl";
}

function core(): PSXContext {
  if (!ctx) {
    ctx = new PSXContext({ width: RES.x, height: RES.y, backend: backend() });
  }
  return ctx;
}

// Shared uniforms (the same objects in every material, so one change reaches
// all of them): a live view over the context's shared state.
export const U = {
  get uRes() {
    return core().shared.resolution;
  }, // the snap grid is the frame's own pixel grid
  get uSnap() {
    return core().shared.jitter;
  },
  get uAffine() {
    return core().shared.affine;
  },
  get uTime() {
    return core().shared.time;
  },
  get uFogColor() {
    return core().shared.fogColor;
  },
  get uFogNear() {
    return core().shared.fogNear;
  },
  get uFogFar() {
    return core().shared.fogFar;
  },
  get uFogTail() {
    return core().shared.fogTail;
  }, // (share of the near fog, tail start, tail end): far hills fade in layers
  get uAmbient() {
    return core().shared.ambient;
  }, // the GTE "back colour"
  get uLightDir() {
    return core().shared.gteDirs;
  },
  get uLightCol() {
    return core().shared.gteCols;
  },
  get uFade() {
    return core().shared.fade;
  }, // per fade group: 0 solid .. 1 gone (walls and roofs that get in the way)
};

// lights: directions point toward the light
export function setLight(
  slot: number,
  dir: THREE.Vector3,
  color: THREE.ColorRepresentation,
  intensity = 1
) {
  core().setGteLight(slot, dir, color, intensity);
}
export function setAmbient(color: THREE.ColorRepresentation, intensity = 1) {
  core().setGteAmbient(color, intensity);
}
// fog: a near depth cue (near..far), and optionally a long thin tail beyond it ({ a, near, far }: the near fog only
// reaches a, the rest builds slowly out to the tail's end), so distant hills and mountains fade in layers
export function setFog(
  color: THREE.ColorRepresentation,
  near: number,
  far: number,
  tail: { a: number; near: number; far: number } | null = null
) {
  core().setFog(color, near, far, tail);
}

/** D6: game UI maps onto context switches; do not poke U.uSnap / U.uAffine. */
export function setFeature(name: ContextFeatureName, value: boolean) {
  return core().setFeature(name, value);
}
export function features(): ContextFeatures {
  return core().features();
}

// One material for every surface.
//  mode: 'lit' (GTE lights, default), 'prelit' (vertex colours are the light), 'unlit'
//  blend: null | 'half' (B/2 + F/2) | 'add' (B + F) | 'sub' (B - F)
export interface MatOpts {
  color?: THREE.ColorRepresentation;
  intensity?: number;
  unlit?: boolean;
  mode?: "lit" | "prelit" | "unlit";
  blend?: "half" | "add" | "sub" | null;
  opacity?: number | null;
  additive?: boolean;
  map?: THREE.Texture | null;
  amb?: number;
  sunK?: { value: number };
  fog?: boolean;
  uvOff?: THREE.Vector2;
  decal?: boolean | number;
  alphaTest?: number;
  wave?: number;
  scroll?: [number, number];
  affine?: boolean;
  tiled?: boolean;
  fade?: boolean;
  side?: THREE.Side;
  vertexColors?: boolean;
  depthTest?: boolean;
  depthWrite?: boolean;
}

function matMode(opts: MatOpts) {
  if (opts.unlit || opts.mode === "unlit") {
    return 2;
  }
  return opts.mode === "prelit" ? 0 : 1;
}

function matBlend(opts: MatOpts) {
  const blend = opts.blend ?? null;
  if (blend !== null) {
    return blend;
  }
  if (opts.opacity !== null && opts.opacity !== undefined && opts.opacity < 1) {
    return "half";
  }
  return opts.additive ? "add" : blend;
}

export function mat(opts: MatOpts = {}) {
  const mode = matMode(opts);
  const blend = matBlend(opts);
  const col = new THREE.Color(opts.color ?? "#ffffff");
  const intensity = opts.intensity ?? 1;
  // the game's own model: affineLight + the uniform cutout (the game has
  // no fixed 0.3 path); its textures arrive pre-authored, so no filtering
  const base = core().material({
    map: opts.map ?? null,
    filter: false,
    color: new THREE.Color(
      col.r * intensity,
      col.g * intensity,
      col.b * intensity
    ),
    unlit: mode === 2,
    prelit: mode === 0,
    vertexColors: !!opts.vertexColors,
    noFog: opts.fog === false,
    blend,
    amb: opts.amb ?? 0,
    sunK: opts.sunK ?? { value: 1 },
    scroll: opts.scroll ?? [0, 0],
    wave: opts.wave ?? 0,
    alphaTest: opts.alphaTest ?? 0.5,
    fade: !!opts.fade,
    tile: !!opts.tiled,
    affine: opts.affine,
    decal: opts.decal,
    depthTest: opts.depthTest,
    depthWrite: opts.depthWrite,
    features: { affineLight: true },
  });
  const material = Object.assign(base, {
    setColor(color: THREE.ColorRepresentation, scale = 1) {
      const parsed = new THREE.Color(color);
      base.uniforms.uColor.value.set(
        parsed.r * scale,
        parsed.g * scale,
        parsed.b * scale
      );
    },
  });
  material.side = opts.side ?? THREE.FrontSide;
  // keep the options the material was minted with: the level export
  // (tools/bake-level.ts) files them in the glb's material extras, and
  // loading one back rebuilds the very same material — the lossless
  // channel for the game's own authored content (name flags stay the
  // convention for DCC files, see lopoly's applyToGLTF)
  material.userData.psx = { ...opts, map: undefined };
  return material;
}
/** the game's material, as mat() mints it */
export type Mat = ReturnType<typeof mat>;
/** a mesh wearing one */
export type MatMesh = THREE.Mesh<THREE.BufferGeometry, Mat>;

// ---------- textures ----------
export function canvasTex(
  width: number,
  height: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  { repeat = true } = {}
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) {
    throw new Error("canvasTex: no 2d canvas context");
  }
  draw(g, width, height);
  return texFromCanvas(canvas, repeat);
}
export function texFromCanvas(canvas: HTMLCanvasElement, repeat = false) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  const wrap = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.wrapS = wrap;
  texture.wrapT = wrap;
  texture.colorSpace = THREE.NoColorSpace;
  texture.userData.g = canvas.getContext("2d");
  return texture;
}

// ---------- the frame: 320x240 scene -> 15-bit dither + HUD -> scaled to the window ----------
// the pass graph lives in lopoly (proven byte-identical by the golden
// harness); this keeps the host lifecycle: a canvas in, window-driven
// resize, setFeature toggles. The look (LOOKS) is data — default
// LOOKS.period; the host picks a named look at construction.
/** the live Frame (the game makes exactly one; pages without a DOM query
 * — the golden door — read the rtOut census through this handle) */
export let lastFrame: Frame | null = null;

export class Frame extends PSXFrame {
  /** in-flight WebGPU pass chains: a tick may not overlap its own
   * render targets (the bind-at-first-use laws) */
  private inflight = 0;

  constructor(canvas: HTMLCanvasElement, look: Look = LOOKS.period) {
    const context = core();
    context.setLook(look);
    super({ canvas, context, look, backend: context.backend });
    lastFrame = this;
    this.resize();
  }

  /** the window's own box, CSS px x devicePixelRatio (the game's resize) */
  resize() {
    this.resizeWindow();
  }

  /** The game's sync RAF entry stands on both backends: classic renders
   * inline, tsl chains its passes and drops a tick while one is in
   * flight (the GPU serialises anyway; skipping keeps latency honest) */
  render(scene: THREE.Scene, camera: THREE.Camera): this {
    if (this.backend !== "tsl") {
      return super.render(scene, camera);
    }
    if (this.inflight < 1) {
      this.inflight += 1;
      this.renderAsync(scene, camera)
        .catch((e) => {
          console.error("lopoly frame:", e);
        })
        .finally(() => {
          this.inflight -= 1;
        });
    }
    return this;
  }
}
