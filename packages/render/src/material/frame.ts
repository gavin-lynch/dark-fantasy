import "../color.ts";
import type * as THREE from "three";
import { psxContext } from "./context.ts";
import { LOOKS, PSXFrame } from "./psx.ts";
import type { Look } from "./psx.ts";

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
    const context = psxContext();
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
