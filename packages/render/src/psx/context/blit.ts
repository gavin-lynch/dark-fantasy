// The context's own simple pipeline, for hosts that skip PSXFrame: the
// scene into a low-res target, then one blit pass (dither, colour depth,
// bloom, grade) scaled into the output by the scale mode. The game draws
// through PSXFrame and never uses it.
import * as THREE from "three";
import {
  composeBlitFragment,
  composeBlitVertex,
  DEFAULT_BLIT,
} from "../compose/glsl/compose.ts";
import type { DitherMode, ScaleMode } from "../presets/looks.ts";

export interface PSXBlitOptions {
  width: number;
  height: number;
  /** the context's shared resolution box (the blit reads it by reference) */
  resolution: { value: THREE.Vector2 };
  dither: number;
  ditherMode: DitherMode;
  colorBits: number;
  bloom: number;
  bloomThreshold: number;
  contrast: number;
  saturation: number;
  scaleMode: ScaleMode;
  outputWidth: number;
  outputHeight: number;
}

export class PSXBlit {
  readonly target: THREE.WebGLRenderTarget;
  readonly material: THREE.ShaderMaterial;
  scaleMode: ScaleMode;
  outputWidth: number;
  outputHeight: number;

  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(opts: PSXBlitOptions) {
    this.scaleMode = opts.scaleMode;
    this.outputWidth = opts.outputWidth;
    this.outputHeight = opts.outputHeight;
    this.target = new THREE.WebGLRenderTarget(opts.width, opts.height, {
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
      depthBuffer: true,
    });
    this.material = new THREE.ShaderMaterial({
      vertexShader: composeBlitVertex(),
      fragmentShader: composeBlitFragment(DEFAULT_BLIT),
      uniforms: {
        uScene: { value: this.target.texture },
        uResolution: opts.resolution,
        uDither: { value: opts.dither },
        uDitherScale: { value: 1.0 },
        uDitherMode: { value: opts.ditherMode },
        uColorLevels: { value: 2 ** opts.colorBits - 1 },
        uBloom: { value: opts.bloom },
        uBloomThreshold: { value: opts.bloomThreshold },
        uContrast: { value: opts.contrast },
        uSaturation: { value: opts.saturation },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.scene.add(
      new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material)
    );
  }

  setColorBits(bits: number): void {
    this.material.uniforms.uColorLevels.value = 2 ** bits - 1;
  }

  /** Aspect ratio the scene camera should use for the current scale mode. */
  viewAspect(res: THREE.Vector2): number {
    if (this.scaleMode === "stretch") {
      return this.outputWidth / Math.max(1, this.outputHeight);
    }
    if (this.scaleMode === "integer") {
      return res.x / res.y;
    }
    return 4 / 3; // 'fit': every PS1 video mode displayed at 4:3
  }

  private viewport(res: THREE.Vector2): [number, number, number, number] {
    const outW = this.outputWidth;
    const outH = this.outputHeight;

    if (this.scaleMode === "integer") {
      const scale = Math.max(
        1,
        Math.floor(Math.min(outW / res.x, outH / res.y))
      );
      const w = res.x * scale;
      const h = res.y * scale;
      return [(outW - w) / 2, (outH - h) / 2, w, h];
    }
    if (this.scaleMode === "fit") {
      const aspect = 4 / 3;
      let w = outW;
      let h = w / aspect;
      if (h > outH) {
        h = outH;
        w = h * aspect;
      }
      return [(outW - w) / 2, (outH - h) / 2, w, h];
    }
    return [0, 0, outW, outH];
  }

  /** the scene into the low-res target, then the blit into the output */
  draw(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    res: THREE.Vector2
  ): void {
    // setRenderTarget applies the target's own viewport in raw texels;
    // setViewport would take CSS pixels and scale by pixelRatio, which under
    // a borrowed renderer (dpr > 1, say R3F's) overshoots the target and
    // captures only its lower-left corner
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);

    renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, this.outputWidth, this.outputHeight);
    renderer.clear();
    renderer.setViewport(...this.viewport(res));
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
  }
}
