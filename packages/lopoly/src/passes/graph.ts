// The frame graph: scene target -> quantise (the PS1 GPU's own DM[16]
// dither cut to 5 bits, optional underwater sway, HUD composite) -> glow
// (bright-pass, two-blur at half size) -> CRT blit (sharp-bilinear scale,
// scanlines, smear, curvature, vignette, white knee) -> viewport.
//
// Ported from src/engine/ps1.ts's Frame — the GLSL is kept verbatim on
// purpose: the golden harness compares its output against the game's,
// pixel for pixel, so the maths must agree to the last bit-quantise step.
// What the port does change is the skeleton: the renderer may be borrowed
// (as in PSXContext), the resize/window coupling is the caller's, an
// optional context link propagates the display resolution to materials the
// way the game's single shared uniform table used to, and `backend: "tsl"`
// swaps every pass program for its @psx/tsl-frame node-graph twin
// (roadmap item 10; renderAsync is the entry point there).
import * as THREE from "three";
import { WebGPURenderer } from "three/webgpu";
import type { Look } from "../presets/looks.ts";
import { CRT, LOOKS } from "../presets/looks.ts";
import {
  tslBlitPass,
  tslBlurPass,
  tslBrightPass,
  tslPrimePass,
  tslQuantPass,
} from "./tsl/frame.ts";

/** The hardware's internal picture: 320 wide, 4:3. */
export const RES = new THREE.Vector2(320, 240);

const FULL_VS = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";

// one big triangle over the whole clip space, cheaper than a quad
function fullTri(material: THREE.Material): THREE.Scene {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)
  );
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  return scene;
}

const QUANT_FS = /* glsl */ `
uniform sampler2D tScene; uniform sampler2D tHud; uniform float uHud; uniform vec2 uRes; uniform float uQuant; uniform float uUnder; uniform float uTime;
// the PS1 GPU's dither table (added to 8-bit colour before it is cut to 5 bits)
const float DM[16] = float[16](-4.0, 0.0, -3.0, 1.0,  2.0, -2.0, 3.0, -1.0,  -3.0, 1.0, -4.0, 0.0,  3.0, -1.0, 2.0, -2.0);
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 suv = uv;
  if (uUnder > 0.5) suv.x += sin(uv.y * 26.0 + uTime * 2.3) * 0.0045 + sin(uv.y * 9.0 - uTime * 1.1) * 0.002;   // under water the picture sways
  vec3 c = texture2D(tScene, suv).rgb;
  if (uUnder > 0.5) c = c * vec3(0.5, 0.82, 0.95) + vec3(0.0, 0.035, 0.06);
  if (uQuant > 0.5) {
    ivec2 p = ivec2(gl_FragCoord.xy);
    int py = (int(uRes.y) - 1 - p.y) & 3;
    vec3 c8 = floor(c * 255.0 + 0.5) + DM[py * 4 + (p.x & 3)];
    c = clamp(floor(c8 / 8.0), 0.0, 31.0) / 31.0;
  }
  if (uHud > 0.5) { vec4 h = texture2D(tHud, uv); c = mix(c, h.rgb, h.a); }
  gl_FragColor = vec4(c, 1.0);
}`;

const BRIGHT_FS = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uRes; uniform float uThr;
void main() { vec3 c = texture2D(tSrc, gl_FragCoord.xy / uRes).rgb; gl_FragColor = vec4(max(c - uThr, 0.0) / (1.0 - uThr), 1.0); }`;

const BLUR_FS = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uRes; uniform vec2 uDir; uniform float uSig;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes; vec3 s = vec3(0.0); float ws = 0.0;
  for (int i = -4; i <= 4; i += 1) { float w = exp(-float(i * i) / (2.0 * uSig * uSig)); s += texture2D(tSrc, uv + uDir * float(i) / uRes).rgb * w; ws += w; }
  gl_FragColor = vec4(s / ws, 1.0);
}`;

const BLIT_FS = /* glsl */ `
uniform sampler2D tSrc; uniform sampler2D tGlow; uniform vec2 uSrc; uniform vec2 uGame; uniform vec2 uOut; uniform vec2 uOff; uniform float uCrt;
uniform float uLines; uniform float uGlow; uniform float uKnee; uniform float uWhite; uniform float uVig; uniform float uSat; uniform float uSmear; uniform float uCurve;
// "sharp bilinear": whole-pixel blocks, with a one-pixel blend only at block edges, so a
// non-integer scale still gives evenly sized pixels (q: 0..1 across the picture)
vec3 sharp(vec2 q) {
  vec2 texel = q * uSrc;
  vec2 sc = max(floor(uOut / uSrc), vec2(1.0));
  vec2 tf = floor(texel), s = fract(texel) - 0.5;
  vec2 rr = 0.5 - 0.5 / sc;
  vec2 f = (s - clamp(s, -rr, rr)) * sc + 0.5;
  return texture2D(tSrc, (tf + f) / uSrc).rgb;
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  vec2 q = (gl_FragCoord.xy - uOff) / uOut;
  if (uCrt < 0.5) { gl_FragColor = vec4(sharp(q), 1.0); return; }
  // the tube bulges, so the picture (scanlines and all) bows in toward its edges. Scaled so the middle of each
  // edge stays put (nothing the HUD draws by an edge is lost): only the corners roll off, softly
  vec2 uv = q * 2.0 - 1.0;
  float A = uOut.x / uOut.y, r2 = uv.x * uv.x * A * A + uv.y * uv.y;
  vec2 cv = uv * (1.0 + uCurve * 0.5 * r2) / vec2(1.0 + uCurve * 0.5 * A * A, 1.0 + uCurve * 0.5);
  vec2 soft = max(vec2(0.006, 0.008), 2.5 / uOut);
  float edge = (1.0 - smoothstep(1.0 - soft.x, 1.0, abs(cv.x))) * (1.0 - smoothstep(1.0 - soft.y, 1.0, abs(cv.y)));
  if (edge <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  q = cv * 0.5 + 0.5;
  vec3 c = sharp(q);
  // composite smear: the colour (not the brightness) runs sideways over about a pixel, landing a hair right,
  // and runs a little hot
  vec3 sm = vec3(0.0); float ws = 0.0;
  for (int i = -2; i <= 2; i += 1) { float w = exp(-float(i * i) / (2.0 * uSmear * uSmear)); sm += texture2D(tSrc, q + vec2((float(i) - 0.44) / uGame.x, 0.0)).rgb * w; ws += w; }
  sm /= ws;
  c = vec3(luma(c)) + (sm - vec3(luma(sm))) * uSat;
  c += uGlow * texture2D(tGlow, q).rgb;                          // the lights glow
  // a scanline for each of the game's rows, a bright row swelling over its gap; faded out where the rows are
  // too few pixels tall to hold one cleanly
  float lines = uLines * smoothstep(1.6, 3.0, uOut.y / uGame.y);
  float depth = lines * (1.0 - 0.55 * clamp(luma(c), 0.0, 1.0));
  c *= (1.0 - depth * (0.5 + 0.5 * cos(6.2831853 * fract(q.y * uGame.y)))) / (1.0 - lines * 0.30);
  c *= clamp(1.0 - uVig * (cv.x * cv.x * cv.y * cv.y * 0.6 + dot(cv, cv) * 0.25), 0.0, 1.0);   // darker corners
  float sh = uWhite - uKnee; c = mix(c, uKnee + sh * tanh((c - uKnee) / sh), step(uKnee, c));      // whites ease off, never clip
  gl_FragColor = vec4(c * edge, 1.0);
}`;

export interface FrameOptions {
  /** Borrow a renderer (the game's, an R3F one); PSXFrame then never owns
   * it. A "tsl" frame runs on either renderer species: native WebGPU, or
   * the WebGL2 fallback (the golden pair-ten bar) — the pass graph is
   * written once for both (see the binding laws in passes/tsl/frame). */
  renderer?: THREE.WebGLRenderer | WebGPURenderer;
  /** Internal picture width when low-res is on (default: the look's). */
  width?: number;
  /** Internal picture height when low-res is on (default: the look's). */
  height?: number;
  /** The context whose materials this frame draws: the internal resolution
   * propagates to its shared uResolution, the way the game's global U did;
   * a "tsl" context's live per-material boxes ride along through sync(),
   * called at every awaited frame boundary. */
  context?: {
    shared: { resolution: { value: THREE.Vector2 } };
    sync?: () => unknown;
  };
  /** The look to boot with: the switches (low-res, quantise, CRT) and the
   * blit constants read from this data record (default LOOKS.period —
   * hardware-faithful; hosts pass a named title look when they want one). */
  look?: Look;
  /** The material backend for the frame passes (item 10): "tsl" emits
   * node graphs through @psx/tsl-frame and demands renderAsync() (the
   * WebGPURenderer's sync render() is fire-and-forget); passes then
   * bind at construction and every glow texture is written only before
   * its first sampler bind (the pair-ten triage: canvas-first binds
   * read empty, later rewrites are invisible to built bind groups). */
  backend?: "gl" | "tsl";
}

export interface FrameView {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Live picture switches the frame owns (docs D6); context owns snap/affine. */
export type FrameFeatureName = "quantize" | "lowRes" | "crt";
export type FrameFeatures = Record<FrameFeatureName, boolean>;

/** The pair-eleven v-flip law, per DAWN BACKEND DIALECT — measured, then
 * corrected, by two machines: attachments store TOP-DOWN on Metal
 * (40 px when flipped, 140,826 mirror-class when not), and the first
 * Linux CI run (Dawn/SwiftShader-**Vulkan**) mirrored 149,812 under the
 * Metal law — the Vulkan dialect stores bottom-up like GL, so it needs
 * NO flip. The earlier attempt MEASURED the store order at boot with a
 * scissor-cleared 1x2 target; that probe got Metal wrong: three
 * normalises the scissor rect AND the readback's row order away from
 * raw texture storage, so it measured two conventions I had to assume
 * instead of the one thing I wanted to know. The adapter's own
 * description is the ground truth (Dawn names its backend there:
 * "Metal"/"D3D12" for the top-down dialects, "Vulkan" for bottom-up);
 * unknown descriptions keep the Metal-era law, the one with a golden
 * pair behind it. */
/** adapter, patiently: loaded SwiftShader runners answer requestAdapter
 * with null INTERMITTENTLY (the CI pair-eleven skipped while its own
 * adapter print succeeded minutes earlier), and a null here would
 * silently default the flip law to Metal's — recursion because the
 * harness lint (noAwaitInLoops) shaped every wait in this codebase */
async function retryAdapter(
  gpu:
    | {
        requestAdapter?: () => Promise<unknown>;
      }
    | undefined,
  tries: number
): Promise<{ info?: Record<string, string> } | null> {
  const adapter = (await gpu?.requestAdapter?.()) as {
    info?: Record<string, string>;
  } | null;
  if (adapter || tries <= 0) {
    return adapter;
  }
  await new Promise((resolve) => {
    setTimeout(resolve, 200);
  });
  return retryAdapter(gpu, tries - 1);
}

async function dialectFlip(): Promise<boolean> {
  const gpu = (
    globalThis as unknown as {
      navigator?: {
        gpu?: {
          requestAdapter?: () => Promise<{
            info?: {
              description?: string;
              vendor?: string;
              architecture?: string;
              device?: string;
            };
          } | null>;
        };
      };
    }
  ).navigator?.gpu;
  // the adapter is intermittently NULL on loaded SwiftShader runners
  // (the CI's pair-eleven skip despite the same browser printing its
  // info moments before), and a null here would silently default the
  // law to Metal's — retry like the pages do, and only then decide
  const adapter = await retryAdapter(gpu, 5);
  // every field, not just description: Dawn often leaves description
  // empty and states the truth in vendor/architecture/device (the
  // runner's adapter POST shows which field SwiftShader lands in)
  const info = adapter?.info;
  const desc =
    `${info?.description ?? ""} ${info?.vendor ?? ""} ${info?.architecture ?? ""} ${info?.device ?? ""}`.toLowerCase();
  return !/vulkan|swiftshader|llvmpipe/.test(desc);
}

export class PSXFrame {
  readonly renderer: THREE.WebGLRenderer;
  readonly size: THREE.Vector2;
  readonly gameSize: THREE.Vector2;
  readonly glowSize: THREE.Vector2;
  readonly rtScene: THREE.WebGLRenderTarget;
  readonly rtOut: THREE.WebGLRenderTarget;
  readonly glowA: THREE.WebGLRenderTarget;
  readonly glowB: THREE.WebGLRenderTarget;
  /** the four pass materials/states: built in the constructor on "gl",
   * on the FIRST awaited frame on "tsl" (buildTslPasses — the graph's
   * sample-flip law depends on the backend init() chooses) */
  quantMat!: THREE.Material;
  brightMat!: THREE.Material;
  blurMat!: THREE.Material;
  blitMat!: THREE.Material;
  /** the passes' uniform boxes — ShaderMaterial.uniforms on "gl", the
   * node objects themselves on "tsl" (both { value }-shaped, so the
   * pass loop's writes are backend-blind) */
  quantState!: Record<string, THREE.IUniform>;
  brightState!: Record<string, THREE.IUniform>;
  blurState!: Record<string, THREE.IUniform>;
  blitState!: Record<string, THREE.IUniform>;
  /** the "gl" | "tsl" backend the passes were built for */
  readonly backend: "gl" | "tsl";
  /** tsl-only: third glow target (the V blur lands here, sampled by
   * the blit once, after its RT-pass prime) and the prime pass */
  readonly glowC: THREE.WebGLRenderTarget | null = null;
  private readonly glowPrime: THREE.WebGLRenderTarget | null = null;
  private readonly primeScene: THREE.Scene | null = null;
  private readonly blurVScene: THREE.Scene | null = null;
  private readonly blurVMat: THREE.Material | null = null;
  /** tsl: the sampled attachments' isRenderTargetTexture has been set
   * for the backend init() chose (first awaited frame, before any bind) */
  private tslTargetsBound = false;
  /** setLook ran before the tsl state records existed: replay after
   * build (1 = pending; a number — biome's field-flow analysis reads a
   * boolean latch across methods as constant) */
  private lookPending = 0;
  view: FrameView;
  /** the picture's shape (width / height); the internal picture follows it */
  aspect: number;
  /** 320x240 (off: the viewport's own resolution, to compare) */
  lowRes: boolean;
  /** 15-bit colour + the hardware dither */
  quantize: boolean;
  crt: boolean;
  hud: THREE.Texture | null;
  /** seconds, for the underwater sway */
  time: number;
  /** > 0.5: the picture sways and blues-green */
  underwater: number;
  /** held upright (a phone): the picture may grow taller than 4:3 up to
   * this height:width (1 = square; 0: off) */
  tall: number;
  /** CSS px a taller picture keeps clear above/below (touch controls) */
  reserve: (() => { top: number; bottom: number }) | null;

  private readonly width: number;
  private readonly context: FrameOptions["context"];
  /** the look the frame last received: a setLook before the tsl build
   * is replayed by buildTslPasses (the state records did not exist yet) */
  private lastLook: Look;
  quantScene!: THREE.Scene;
  brightScene!: THREE.Scene;
  blurScene!: THREE.Scene;
  blitScene!: THREE.Scene;
  private readonly blitCamera = new THREE.Camera();
  /** output size in device pixels (the viewport the frame draws into) */
  private readonly out = new THREE.Vector2(RES.x, RES.y);

  constructor({
    renderer,
    canvas,
    width,
    height,
    context,
    look = LOOKS.period,
    backend = "gl",
  }: FrameOptions & { canvas?: HTMLCanvasElement } = {}) {
    this.renderer = (renderer ??
      (backend === "tsl"
        ? // item 11: a tsl frame owns a WebGPURenderer by default — the
          // node graph needs it (WebGPURenderer never draws a legacy
          // ShaderMaterial, and the classic renderer never draws node
          // materials); init awaits inside renderAsync
          new WebGPURenderer({
            canvas,
            antialias: false,
            powerPreference: "high-performance",
          })
        : new THREE.WebGLRenderer({
            canvas,
            antialias: false,
            alpha: false,
            powerPreference: "high-performance",
            preserveDrawingBuffer: true,
          }))) as THREE.WebGLRenderer;
    const activeRenderer = this.renderer;
    this.backend = backend;
    activeRenderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    activeRenderer.setPixelRatio(1);
    activeRenderer.autoClear = true;
    // the look's internal size unless the caller names one; the CRT
    // constants when the look wears them (the gate is the uCrt flag)
    const size = look.lowRes;
    const internalW = width ?? size?.[0] ?? RES.x;
    const internalH = height ?? size?.[1] ?? RES.y;
    this.width = internalW;
    this.context = context;
    this.lowRes = size !== null;
    this.quantize = look.quantize;
    this.crt = look.crt !== null;
    this.hud = null;
    this.time = 0;
    this.underwater = 0;
    this.tall = 1.0;
    this.reserve = null;
    this.aspect = 4 / 3;
    this.size = new THREE.Vector2(internalW, internalH);
    this.gameSize = new THREE.Vector2(internalW, internalW / this.aspect);

    const makeTarget = (
      filter: THREE.MagnificationTextureFilter,
      depth: boolean
    ) =>
      new THREE.WebGLRenderTarget(internalW, internalH, {
        minFilter: filter,
        magFilter: filter,
        depthBuffer: depth,
        generateMipmaps: false,
        colorSpace: THREE.NoColorSpace,
      });
    this.rtScene = makeTarget(THREE.NearestFilter, true);
    this.rtOut = makeTarget(THREE.LinearFilter, false);
    this.lastLook = look;
    if (backend !== "tsl") {
      const quantMat = new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: this.rtScene.texture },
          tHud: { value: null },
          uHud: { value: 0 },
          uRes: { value: this.size },
          uQuant: { value: 1 },
          uUnder: { value: 0 },
          uTime: { value: 0 },
        },
        vertexShader: FULL_VS,
        fragmentShader: QUANT_FS,
        depthTest: false,
        depthWrite: false,
      });
      this.quantMat = quantMat;
      this.quantState = quantMat.uniforms;
      this.quantScene = fullTri(this.quantMat);
    }

    this.glowSize = new THREE.Vector2(internalW / 2, internalH / 2);
    const grt = () =>
      new THREE.WebGLRenderTarget(this.glowSize.x, this.glowSize.y, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
        colorSpace: THREE.NoColorSpace,
      });
    this.glowA = grt();
    this.glowB = grt();
    // the tsl pass graph defers to buildTslPasses (first awaited frame):
    // its sample-flip law depends on the backend init() chooses, and the
    // glow ring (bright→A, H blur A→B, V blur B→C) plus the
    // isRenderTargetTexture decision ride the same knowledge
    if (backend !== "tsl") {
      // the CRT constants from the look (when the look wears no CRT, the
      // defaults ride in the uniforms inert: the uCrt flag gates them)
      const crt = look.crt ?? CRT;
      const brightMat = new THREE.ShaderMaterial({
        uniforms: {
          tSrc: { value: this.rtOut.texture },
          uRes: { value: this.glowSize },
          uThr: { value: crt.thr },
        },
        vertexShader: FULL_VS,
        fragmentShader: BRIGHT_FS,
        depthTest: false,
        depthWrite: false,
      });
      this.brightMat = brightMat;
      this.brightState = brightMat.uniforms;
      const blurMat = new THREE.ShaderMaterial({
        uniforms: {
          tSrc: { value: null },
          uRes: { value: this.glowSize },
          uDir: { value: new THREE.Vector2(1, 0) },
          uSig: { value: 1.8 },
        },
        vertexShader: FULL_VS,
        fragmentShader: BLUR_FS,
        depthTest: false,
        depthWrite: false,
      });
      this.blurMat = blurMat;
      this.blurState = blurMat.uniforms;
      const blitMat = new THREE.ShaderMaterial({
        uniforms: {
          tSrc: { value: this.rtOut.texture },
          tGlow: { value: this.glowA.texture },
          uSrc: { value: this.size },
          uGame: { value: this.gameSize },
          uOut: { value: new THREE.Vector2(1, 1) },
          uOff: { value: new THREE.Vector2() },
          uCrt: { value: 1 },
          uLines: { value: crt.lines },
          uGlow: { value: crt.glow },
          uKnee: { value: crt.knee },
          uWhite: { value: crt.white },
          uVig: { value: crt.vig },
          uSat: { value: crt.sat },
          uSmear: { value: crt.smear },
          uCurve: { value: crt.curve },
        },
        vertexShader: FULL_VS,
        fragmentShader: BLIT_FS,
        depthTest: false,
        depthWrite: false,
      });
      this.blitMat = blitMat;
      this.blitState = blitMat.uniforms;
    }
    if (backend !== "tsl") {
      this.brightScene = fullTri(this.brightMat);
      this.blurScene = fullTri(this.blurMat);
      this.blitScene = fullTri(this.blitMat);
    }
    this.view = { x: 0, y: 0, w: 1, h: 1 };
    this.setSize(RES.x, RES.y);
  }

  /** The tsl pass graph, built once when the backend is known: the four
   * node materials, their scenes, the ring's third target and the prime
   * pass. `native` (true on Dawn, false on the WebGL2 fallback) settles
   * the sampled attachments' isRenderTargetTexture: OFF on the fallback
   * (its isFlipY builder compensation mirrors away from the oracle), ON
   * on native (the flag's other job: telling the texture utils an
   * attachment has no image to upload — a false there
   * copyExternalImageToTexture's a null source and the pass dies).
   * `flip` chooses the pair-ten raw-sample law or the pair-eleven
   * v-flip law — measured by probeFlip, never assumed (the first Linux
   * CI run: the Metal-era law mirrors the SwiftShader store). */
  private buildTslPasses(native: boolean, flip: boolean): void {
    const look = this.lastLook;
    const crt = look.crt ?? CRT;
    const quant = tslQuantPass(this.size, this.rtScene.texture, flip);
    this.quantMat = quant.material;
    this.quantState = quant.state as unknown as Record<string, THREE.IUniform>;
    this.quantScene = fullTri(this.quantMat);
    const glowC = new THREE.WebGLRenderTarget(
      this.glowSize.x,
      this.glowSize.y,
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
        colorSpace: THREE.NoColorSpace,
      }
    );
    (this as unknown as { glowC: THREE.WebGLRenderTarget }).glowC = glowC;
    const bright = tslBrightPass(
      this.glowSize,
      this.rtOut.texture,
      crt.thr,
      flip
    );
    this.brightMat = bright.material;
    this.brightState = bright.state as unknown as Record<
      string,
      THREE.IUniform
    >;
    const blurH = tslBlurPass(
      this.glowSize,
      this.glowA.texture,
      1,
      0,
      1.8,
      flip
    );
    this.blurMat = blurH.material;
    this.blurState = blurH.state as unknown as Record<string, THREE.IUniform>;
    const blurV = tslBlurPass(
      this.glowSize,
      this.glowB.texture,
      0,
      1,
      1.35,
      flip
    );
    (this as unknown as { blurVScene: THREE.Scene }).blurVScene = fullTri(
      blurV.material
    );
    (this as unknown as { blurVMat: THREE.Material }).blurVMat = blurV.material;
    const blit = tslBlitPass(
      this.rtOut.texture,
      glowC.texture,
      this.size,
      this.gameSize,
      crt,
      this.crt,
      flip
    );
    this.blitMat = blit.material;
    this.blitState = blit.state as unknown as Record<string, THREE.IUniform>;
    const prime = tslPrimePass(glowC.texture);
    (this as unknown as { primeScene: THREE.Scene }).primeScene = fullTri(
      prime.material
    );
    (this as unknown as { glowPrime: THREE.WebGLRenderTarget }).glowPrime =
      new THREE.WebGLRenderTarget(1, 1, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        generateMipmaps: false,
        colorSpace: THREE.NoColorSpace,
      });
    this.brightScene = fullTri(this.brightMat);
    this.blurScene = fullTri(this.blurMat);
    this.blitScene = fullTri(this.blitMat);
    for (const tgt of [
      this.rtScene,
      this.rtOut,
      this.glowA,
      this.glowB,
      glowC,
    ]) {
      tgt.texture.isRenderTargetTexture = native;
    }
    // a setLook before the build had no state records to write: replay it
    if (this.lookPending > 0) {
      this.lookPending = 0;
      this.setLook(look);
    }
  }

  /** Canvas element (append it yourself when the frame created the renderer). */
  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /**
   * The output box, in device pixels, and where the 4:3 picture sits inside
   * it: the largest 4:3 that fits, centred (black bars, like a 4:3 TV); held
   * upright it grows taller toward square, centred in what `reserve` keeps.
   */
  setSize(width: number, height: number): this {
    const outW = Math.max(1, Math.round(width));
    const outH = Math.max(1, Math.round(height));
    this.out.set(outW, outH);
    let viewW = outW;
    let viewH = Math.round((outW * 3) / 4);
    if (viewH > outH) {
      viewH = outH;
      viewW = Math.round((outH * 4) / 3);
    }
    let y = Math.floor((outH - viewH) / 2);
    if (this.tall && outH > outW) {
      const reserved = this.reserve?.() || { top: 0, bottom: 0 };
      const room =
        outH - Math.round(reserved.top) - Math.round(reserved.bottom);
      if (room > viewH) {
        viewH = Math.min(room, Math.round(outW * this.tall));
        viewW = outW;
        y = Math.round(reserved.bottom) + Math.floor((room - viewH) / 2);
      }
    }
    this.view = { x: Math.floor((outW - viewW) / 2), y, w: viewW, h: viewH }; // y counts up from the bottom, as GL's viewport does
    this.aspect = viewW / viewH;
    this.setLow(this.lowRes);
    return this;
  }

  /** The window's own box, CSS px x devicePixelRatio — the game's resize(). */
  resizeWindow(): this {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(window.innerWidth * dpr);
    const h = Math.round(window.innerHeight * dpr);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${window.innerWidth}px`;
    this.renderer.domElement.style.height = `${window.innerHeight}px`;
    return this.setSize(w, h);
  }

  /** Switch the whole picture to a named look (LOOKS): the three switches,
   * the blit constants and the internal size all move together — tuning
   * and A/B-ing a look is editing the table, never this code path. */
  setLook(look: Look): this {
    this.lastLook = look;
    if (this.backend === "tsl" && !this.tslTargetsBound) {
      // the state records ride in the pass graph, which builds on the
      // first awaited frame: take the switches now, replay the writes
      // then (buildTslPasses)
      this.quantize = look.quantize;
      this.crt = look.crt !== null;
      this.lookPending = 1;
      return this;
    }
    const crt = look.crt ?? CRT;
    this.quantize = look.quantize;
    this.crt = look.crt !== null;
    const quant = this.quantState;
    quant.uQuant.value = this.quantize ? 1 : 0;
    const blit = this.blitState;
    blit.uLines.value = crt.lines;
    blit.uGlow.value = crt.glow;
    blit.uKnee.value = crt.knee;
    blit.uWhite.value = crt.white;
    blit.uVig.value = crt.vig;
    blit.uSat.value = crt.sat;
    blit.uSmear.value = crt.smear;
    blit.uCurve.value = crt.curve;
    this.brightState.uThr.value = crt.thr;
    return this.setLow(look.lowRes !== null);
  }

  /** Low-res: the internal picture is the fixed width (320) whatever the
   * window; off: the viewport's own, capped, so you can compare. */
  setLow(on: boolean): this {
    this.lowRes = on;
    const w = on ? this.width : Math.min(this.view.w, 1600);
    const h = Math.round(w / this.aspect);
    this.size.set(w, h);
    this.rtScene.setSize(w, h);
    this.rtOut.setSize(w, h);
    // the game's rows and columns (320 wide), whatever the resolution
    this.gameSize.set(this.width, this.width / this.aspect);
    this.glowSize.set(this.width / 2, Math.round(this.width / 2 / this.aspect));
    this.glowA.setSize(this.glowSize.x, this.glowSize.y);
    this.glowB.setSize(this.glowSize.x, this.glowSize.y);
    if (this.context) {
      this.context.shared.resolution.value.set(w, h);
    }
    return this;
  }

  /**
   * Flip one frame picture switch (D6 companion to PSXContext.setFeature):
   * quantise / CRT / low-res. The game maps keys; this owns the pass state.
   */
  setFeature(name: FrameFeatureName, value: boolean): this {
    if (name === "quantize") {
      this.quantize = value;
    } else if (name === "crt") {
      this.crt = value;
    } else {
      this.setLow(value);
    }
    return this;
  }

  /** Readable snapshot of the frame's live picture switches (D6). */
  features(): FrameFeatures {
    return {
      quantize: this.quantize,
      lowRes: this.lowRes,
      crt: this.crt,
    };
  }

  /** One frame: scene -> quantise -> glow -> CRT -> the view's box. */
  render(scene: THREE.Scene, camera: THREE.Camera): this {
    if (this.backend === "tsl") {
      // the pass graph is not even built until the first awaited frame,
      // and the sync renderer call chains fire-and-forget there — the
      // awaited entry is the only honest one
      throw new Error("PSXFrame: the tsl backend renders via renderAsync()");
    }
    const { renderer } = this;
    renderer.setRenderTarget(this.rtScene);
    renderer.setClearColor(0x00_00_00, 1);
    renderer.render(scene, camera);

    const quant = this.quantState;
    quant.uQuant.value = this.quantize ? 1 : 0;
    quant.uUnder.value = this.underwater || 0;
    quant.uTime.value = this.time || 0;
    quant.tHud.value = this.hud;
    quant.uHud.value = this.hud ? 1 : 0;
    renderer.setRenderTarget(this.rtOut);
    renderer.render(this.quantScene, this.blitCamera);

    if (this.crt) {
      this.glowPass();
    }

    const blit = this.blitState;
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, this.out.x, this.out.y);
    renderer.setClearColor(0x00_00_00, 1);
    renderer.clear();
    const { view } = this;
    renderer.setViewport(view.x, view.y, view.w, view.h);
    blit.uOut.value.set(view.w, view.h);
    blit.uOff.value.set(view.x, view.y);
    blit.uCrt.value = this.crt ? 1 : 0;
    renderer.autoClear = false;
    renderer.render(this.blitScene, this.blitCamera);
    renderer.autoClear = true;
    return this;
  }

  /** The WebGPU preamble, once per frame entry: init (guarded — r180's
   * init() THROWS when the caller already initialised, hence the private
   * flag) and the frame-boundary push of the live per-material boxes.
   * First awaited frame also decides the sampled attachments'
   * isRenderTargetTexture for the backend init() chose: OFF on the
   * WebGL2 fallback (pair-ten's compensation law — it binds GL-native
   * bottom-up), ON on native WebGPU (the flag's other job: telling the
   * texture utils an attachment has no image to upload — a false there
   * copyExternalImageToTexture's a null source and the pass dies). */
  private async prepTsl(
    renderer: THREE.WebGLRenderer & {
      isWebGPURenderer?: boolean;
      init?: () => Promise<unknown>;
      backend?: { isWebGLBackend?: boolean };
      _initialized?: boolean;
      coordinateSystem?: unknown;
    }
  ): Promise<void> {
    if (!renderer.isWebGPURenderer) {
      return;
    }
    if (renderer._initialized === false) {
      await renderer.init?.();
    }
    // the identity blit camera is base THREE.Camera — r180 gives it no
    // updateProjectionMatrix, and WebGPURenderer calls exactly that the
    // first time a camera's coordinateSystem differs from the renderer's
    // (the native run died there). The blit program derives everything
    // from screenCoordinate, never the projection; adopting the
    // renderer's system up front skips the branch on both backends
    if (renderer.coordinateSystem !== undefined) {
      this.blitCamera.coordinateSystem = renderer.coordinateSystem;
    }
    // the live boxes (the day/night sunK) push their values into their
    // nodes at EVERY frame boundary: between frames a rebuilt bind group
    // ships the write, mid-frame it is too late (the pair-ten law)
    this.context?.sync?.();
    if (this.backend === "tsl" && !this.tslTargetsBound) {
      this.tslTargetsBound = true;
      // the pass graph builds HERE, not in the constructor: init() has
      // now chosen the backend, and the graph's sample-flip and
      // isRenderTargetTexture laws are per-backend (buildTslPasses).
      // The flip law is a property of the Dawn backend DIALECT, not of
      // WebGPU: Metal stores attachments top-down, and the first Linux
      // CI run (Dawn/SwiftShader-Vulkan) mirrored 149,812 of 215,680 px
      // under the Metal-era assumption — so native MEASURES the store
      // order (dialectFlip) instead of trusting one machine's law. The
      // fallback's raw-sample law is pair-ten's proven constant.
      const native = !renderer.backend?.isWebGLBackend;
      this.buildTslPasses(native, native ? await dialectFlip() : false);
    }
  }

  /** One frame, every pass awaited (required on the "tsl" backend:
   * the WebGPURenderer's sync render() is fire-and-forget — chained
   * passes would complete out of order and the blit would read an
   * empty rtOut). The classic backend may use either entry point. */
  async renderAsync(scene: THREE.Scene, camera: THREE.Camera): Promise<this> {
    const renderer = this.renderer as unknown as THREE.WebGLRenderer & {
      renderAsync: (s: THREE.Scene, c: THREE.Camera) => Promise<void>;
      isWebGPURenderer?: boolean;
      init?: () => Promise<unknown>;
      backend?: { isWebGLBackend?: boolean };
      _initialized?: boolean;
    };
    await this.prepTsl(renderer);
    renderer.setRenderTarget(this.rtScene);
    renderer.setClearColor(0x00_00_00, 1);
    await renderer.renderAsync(scene, camera);

    const quant = this.quantState;
    quant.uQuant.value = this.quantize ? 1 : 0;
    quant.uUnder.value = this.underwater || 0;
    quant.uTime.value = this.time || 0;
    // on "tsl" a null value throws at the node builder's first compile
    // (texture() demands a real THREE.Texture; the fallback tolerates
    // nulls and stays as-is) — the 1x1 dummy stays bound, gated by uHud
    if (this.hud || this.backend !== "tsl") {
      quant.tHud.value = this.hud;
    }
    quant.uHud.value = this.hud ? 1 : 0;
    renderer.setRenderTarget(this.rtOut);
    await renderer.renderAsync(this.quantScene, this.blitCamera);

    if (this.crt) {
      if (this.backend === "tsl") {
        // each material draws once, targets are written before their
        // first sampler bind, and the blit's glow sampler is primed on
        // an RT pass (see the FrameOptions.backend note)
        renderer.setRenderTarget(this.glowA);
        await renderer.renderAsync(this.brightScene, this.blitCamera);
        renderer.setRenderTarget(this.glowB);
        await renderer.renderAsync(this.blurScene, this.blitCamera);
        renderer.setRenderTarget(this.glowC ?? this.glowA);
        await renderer.renderAsync(
          this.blurVScene ?? this.blurScene,
          this.blitCamera
        );
        if (this.glowPrime && this.primeScene) {
          // bind the glow texture's sampler on an RT pass, after the V
          // blur wrote it: the canvas blit's own first bind of a fresh
          // target reads empty (the pair-ten bisect)
          renderer.setRenderTarget(this.glowPrime);
          await renderer.renderAsync(this.primeScene, this.blitCamera);
        }
      } else {
        await this.glowPassAsync(renderer);
      }
    }

    const blit = this.blitState;
    const { view } = this;
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, this.out.x, this.out.y);
    renderer.setClearColor(0x00_00_00, 1);
    renderer.clear();
    // the view box in the backend's own y-terms: bottom-origin through
    // on the classic WebGLRenderer, top-origin (flipped by the
    // WebGLBackend) on the common one — both must reach gl.viewport as
    // (x, H - h - y_top) === (x, y_bottom)
    renderer.setViewport(
      view.x,
      this.backend === "tsl" ? this.out.y - view.h - view.y : view.y,
      view.w,
      view.h
    );
    blit.uOut.value.set(view.w, view.h);
    blit.uOff.value.set(view.x, view.y);
    blit.uCrt.value = this.crt ? 1 : 0;
    renderer.autoClear = false;
    await renderer.renderAsync(this.blitScene, this.blitCamera);
    renderer.autoClear = true;
    return this;
  }

  /** the classic-path glow chain (tSrc swaps between the two blurs —
   * live on the WebGLRenderer, where binds resolve at draw time) */
  private async glowPassAsync(
    renderer: THREE.WebGLRenderer & {
      renderAsync: (s: THREE.Scene, c: THREE.Camera) => Promise<void>;
    }
  ): Promise<void> {
    const blur = this.blurState;
    renderer.setRenderTarget(this.glowA);
    await renderer.renderAsync(this.brightScene, this.blitCamera);
    blur.tSrc.value = this.glowA.texture;
    blur.uDir.value.set(1, 0);
    blur.uSig.value = 1.8;
    renderer.setRenderTarget(this.glowB);
    await renderer.renderAsync(this.blurScene, this.blitCamera);
    blur.tSrc.value = this.glowB.texture;
    blur.uDir.value.set(0, 1);
    blur.uSig.value = 1.35;
    renderer.setRenderTarget(this.glowA);
    await renderer.renderAsync(this.blurScene, this.blitCamera);
  }

  /** the glow: bright parts at half size, blurred across, then down */
  private glowPass(): void {
    const { renderer } = this;
    const blur = this.blurState;
    renderer.setRenderTarget(this.glowA);
    renderer.render(this.brightScene, this.blitCamera);
    blur.tSrc.value = this.glowA.texture;
    blur.uDir.value.set(1, 0);
    blur.uSig.value = 1.8;
    renderer.setRenderTarget(this.glowB);
    renderer.render(this.blurScene, this.blitCamera);
    blur.tSrc.value = this.glowB.texture;
    blur.uDir.value.set(0, 1);
    blur.uSig.value = 1.35;
    renderer.setRenderTarget(this.glowA);
    renderer.render(this.blurScene, this.blitCamera);
  }

  /** the internal picture as it is before scaling (for stills) */
  readFrame(): { w: number; h: number; px: Uint8Array } {
    const { x: w, y: h } = this.size;
    const px = new Uint8Array(w * h * 4);
    this.renderer.readRenderTargetPixels(this.rtOut, 0, 0, w, h, px);
    return { w, h, px };
  }

  dispose(): void {
    for (const target of [
      this.rtScene,
      this.rtOut,
      this.glowA,
      this.glowB,
      ...(this.glowC ? [this.glowC] : []),
      ...(this.glowPrime ? [this.glowPrime] : []),
    ]) {
      target.dispose();
    }
    for (const material of [
      this.quantMat,
      this.brightMat,
      this.blurMat,
      this.blitMat,
      ...(this.blurVMat ? [this.blurVMat] : []),
    ]) {
      material.dispose();
    }
  }
}
