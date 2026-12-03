// The frame graph: scene target -> quantise (the PS1 GPU's own DM[16]
// dither cut to 5 bits, optional underwater sway, HUD composite) -> glow
// (bright-pass, two-blur at half size) -> CRT blit (sharp-bilinear scale,
// scanlines, smear, curvature, vignette, white knee) -> viewport.
//
// Ported from src/engine/ps1.ts's Frame — the GLSL is kept verbatim on
// purpose: the golden harness compares its output against the game's,
// pixel for pixel, so the maths must agree to the last bit-quantise step.
// What the port does change is the skeleton: the renderer may be borrowed
// (as in PSXContext), the resize/window coupling is the caller's, and an
// optional context link propagates the display resolution to materials the
// way the game's single shared uniform table used to.
import * as THREE from "three";
import type { Look } from "./presets.ts";
import { CRT, LOOKS } from "./presets.ts";

/** The hardware's internal picture: 320 wide, 4:3. */
export const RES = new THREE.Vector2(320, 240);

const FULL_VS = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";

// one big triangle over the whole clip space, cheaper than a quad
function fullTri(material: THREE.ShaderMaterial): THREE.Scene {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)
  );
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  const s = new THREE.Scene();
  s.add(m);
  return s;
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
  /** Borrow a renderer (the game's, an R3F one); PSXFrame then never owns it. */
  renderer?: THREE.WebGLRenderer;
  /** Internal picture width when low-res is on (default: the look's). */
  width?: number;
  /** Internal picture height when low-res is on (default: the look's). */
  height?: number;
  /** The context whose materials this frame draws: the internal resolution
   * propagates to its shared uResolution, the way the game's global U did. */
  context?: { shared: { resolution: { value: THREE.Vector2 } } };
  /** The look to boot with: the switches (low-res, quantise, CRT) and the
   * blit constants read from this data record (default LOOKS.hollowmere —
   * exactly the numbers every caller hardcoded before the table existed). */
  look?: Look;
}

export interface FrameView {
  x: number;
  y: number;
  w: number;
  h: number;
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
  readonly quantMat: THREE.ShaderMaterial;
  readonly brightMat: THREE.ShaderMaterial;
  readonly blurMat: THREE.ShaderMaterial;
  readonly blitMat: THREE.ShaderMaterial;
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
  private readonly quantScene: THREE.Scene;
  private readonly brightScene: THREE.Scene;
  private readonly blurScene: THREE.Scene;
  private readonly blitScene: THREE.Scene;
  private readonly blitCamera = new THREE.Camera();
  /** output size in device pixels (the viewport the frame draws into) */
  private readonly out = new THREE.Vector2(RES.x, RES.y);

  constructor({
    renderer,
    canvas,
    width,
    height,
    context,
    look = LOOKS.hollowmere,
  }: FrameOptions & { canvas?: HTMLCanvasElement } = {}) {
    this.renderer =
      renderer ??
      new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true,
      });
    const r = this.renderer;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.setPixelRatio(1);
    r.autoClear = true;
    // the look's internal size unless the caller names one; the CRT
    // constants when the look wears them (the gate is the uCrt flag)
    const size = look.lowRes;
    const w = width ?? size?.[0] ?? RES.x;
    const h = height ?? size?.[1] ?? RES.y;
    this.width = w;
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
    this.size = new THREE.Vector2(w, h);
    this.gameSize = new THREE.Vector2(w, w / this.aspect);

    const rt = (filter: THREE.TextureFilter, depth: boolean) =>
      new THREE.WebGLRenderTarget(w, h, {
        minFilter: filter,
        magFilter: filter,
        depthBuffer: depth,
        generateMipmaps: false,
        colorSpace: THREE.NoColorSpace,
      });
    this.rtScene = rt(THREE.NearestFilter, true);
    this.rtOut = rt(THREE.LinearFilter, false);
    this.quantMat = new THREE.ShaderMaterial({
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
    this.quantScene = fullTri(this.quantMat);

    this.glowSize = new THREE.Vector2(w / 2, h / 2);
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
    // the CRT constants from the look (when the look wears no CRT, the
    // defaults ride in the uniforms inert: the uCrt flag gates them)
    const crt = look.crt ?? CRT;
    this.brightMat = new THREE.ShaderMaterial({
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
    this.blurMat = new THREE.ShaderMaterial({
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
    this.brightScene = fullTri(this.brightMat);
    this.blurScene = fullTri(this.blurMat);

    this.blitMat = new THREE.ShaderMaterial({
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
    this.blitScene = fullTri(this.blitMat);
    this.view = { x: 0, y: 0, w: 1, h: 1 };
    this.setSize(RES.x, RES.y);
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
    const W = Math.max(1, Math.round(width));
    const H = Math.max(1, Math.round(height));
    this.out.set(W, H);
    let w = W;
    let h = Math.round((W * 3) / 4);
    if (h > H) {
      h = H;
      w = Math.round((H * 4) / 3);
    }
    let y = Math.floor((H - h) / 2);
    if (this.tall && H > W) {
      const rs = this.reserve?.() || { top: 0, bottom: 0 };
      const room = H - Math.round(rs.top) - Math.round(rs.bottom);
      if (room > h) {
        h = Math.min(room, Math.round(W * this.tall));
        w = W;
        y = Math.round(rs.bottom) + Math.floor((room - h) / 2);
      }
    }
    this.view = { x: Math.floor((W - w) / 2), y, w, h }; // y counts up from the bottom, as GL's viewport does
    this.aspect = w / h;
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
    const crt = look.crt ?? CRT;
    this.quantize = look.quantize;
    this.crt = look.crt !== null;
    const q = this.quantMat.uniforms;
    q.uQuant.value = this.quantize ? 1 : 0;
    const b = this.blitMat.uniforms;
    b.uThr.value = crt.thr;
    b.uLines.value = crt.lines;
    b.uGlow.value = crt.glow;
    b.uKnee.value = crt.knee;
    b.uWhite.value = crt.white;
    b.uVig.value = crt.vig;
    b.uSat.value = crt.sat;
    b.uSmear.value = crt.smear;
    b.uCurve.value = crt.curve;
    this.brightMat.uniforms.uThr.value = crt.thr;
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

  /** One frame: scene -> quantise -> glow -> CRT -> the view's box. */
  render(scene: THREE.Scene, camera: THREE.Camera): this {
    const { renderer: r } = this;
    r.setRenderTarget(this.rtScene);
    r.setClearColor(0x00_00_00, 1);
    r.render(scene, camera);

    const q = this.quantMat.uniforms;
    q.uQuant.value = this.quantize ? 1 : 0;
    q.uUnder.value = this.underwater || 0;
    q.uTime.value = this.time || 0;
    q.tHud.value = this.hud;
    q.uHud.value = this.hud ? 1 : 0;
    r.setRenderTarget(this.rtOut);
    r.render(this.quantScene, this.blitCamera);

    if (this.crt) {
      this.glowPass();
    }

    const b = this.blitMat.uniforms;
    r.setRenderTarget(null);
    r.setScissorTest(false);
    r.setViewport(0, 0, this.out.x, this.out.y);
    r.setClearColor(0x00_00_00, 1);
    r.clear();
    const v = this.view;
    r.setViewport(v.x, v.y, v.w, v.h);
    b.uOut.value.set(v.w, v.h);
    b.uOff.value.set(v.x, v.y);
    b.uCrt.value = this.crt ? 1 : 0;
    r.autoClear = false;
    r.render(this.blitScene, this.blitCamera);
    r.autoClear = true;
    return this;
  }

  /** the glow: bright parts at half size, blurred across, then down */
  private glowPass(): void {
    const { renderer: r } = this;
    const b = this.blurMat.uniforms;
    r.setRenderTarget(this.glowA);
    r.render(this.brightScene, this.blitCamera);
    b.tSrc.value = this.glowA.texture;
    b.uDir.value.set(1, 0);
    b.uSig.value = 1.8;
    r.setRenderTarget(this.glowB);
    r.render(this.blurScene, this.blitCamera);
    b.tSrc.value = this.glowB.texture;
    b.uDir.value.set(0, 1);
    b.uSig.value = 1.35;
    r.setRenderTarget(this.glowA);
    r.render(this.blurScene, this.blitCamera);
  }

  /** the internal picture as it is before scaling (for stills) */
  readFrame(): { w: number; h: number; px: Uint8Array } {
    const { x: w, y: h } = this.size;
    const px = new Uint8Array(w * h * 4);
    this.renderer.readRenderTargetPixels(this.rtOut, 0, 0, w, h, px);
    return { w, h, px };
  }

  dispose(): void {
    for (const t of [this.rtScene, this.rtOut, this.glowA, this.glowB]) {
      t.dispose();
    }
    for (const m of [
      this.quantMat,
      this.brightMat,
      this.blurMat,
      this.blitMat,
    ]) {
      m.dispose();
    }
  }
}
