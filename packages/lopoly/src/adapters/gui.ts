// The tuning panel (ported from three-psx's gui.ts): every knob is just a
// live handle on the context — the blit uniforms, the shared table, the
// instance's scale/wobble state — so it works on any PSXContext, the cube
// example, a game demo, or the game itself once the adapter lands.
// Requires lil-gui (a dev/peer dependency; the browser pages map it in the
// importmap, so the library itself never hard-depends on it).
import GUI from "lil-gui";
import type { PSXContext } from "../context/context.ts";
import {
  COLOR_DEPTHS,
  DITHER_MODES,
  RESOLUTION_PRESETS,
  SCALE_MODES,
} from "../presets/looks.ts";

export interface PSXGuiOptions {
  title?: string;
  /** Keyboard key that toggles panel visibility ('' disables). Default 'h'. */
  toggleKey?: string;
}

export function createPSXGui(
  psx: PSXContext,
  { title = "PSX", toggleKey = "h" }: PSXGuiOptions = {}
): GUI {
  const gui = new GUI({ title });
  const u = psx.blitMaterial.uniforms;
  const s = psx.shared;

  const state = {
    resolution:
      Object.keys(RESOLUTION_PRESETS).find((k) => {
        const [w, h] = RESOLUTION_PRESETS[k];
        return w === s.resolution.value.x && h === s.resolution.value.y;
      }) ?? "320x240",
    colorDepth:
      Object.keys(COLOR_DEPTHS).find(
        (k) => 2 ** COLOR_DEPTHS[k] - 1 === u.uColorLevels.value
      ) ?? "15-bit (PS1)",
    ditherMode:
      Object.keys(DITHER_MODES).find(
        (k) =>
          DITHER_MODES[k as keyof typeof DITHER_MODES] === u.uDitherMode.value
      ) ?? "Bayer 4x4",
    wobble: s.wobbleAmp.value.x,
  };

  const render = gui.addFolder("Render Presets");
  render
    .add(state, "resolution", Object.keys(RESOLUTION_PRESETS))
    .onChange((k: string) => {
      const [w, h] = RESOLUTION_PRESETS[k];
      psx.setResolution(w, h);
    });
  render
    .add(state, "colorDepth", Object.keys(COLOR_DEPTHS))
    .name("color depth")
    .onChange((k: string) => {
      psx.setColorBits(COLOR_DEPTHS[k]);
    });
  render.add(psx, "scaleMode", SCALE_MODES).name("upscale");

  const dither = gui.addFolder("Color Dithering");
  dither
    .add(state, "ditherMode", Object.keys(DITHER_MODES))
    .name("algorithm")
    .onChange((k: string) => {
      u.uDitherMode.value = DITHER_MODES[k as keyof typeof DITHER_MODES];
    });
  dither.add(u.uDither, "value", 0, 2).name("strength");
  dither.add(u.uDitherScale, "value", 1, 8, 1).name("scale");

  const vertex = gui.addFolder("Vertex FX");
  vertex.add(s.jitter, "value", 0, 1).name("screen snapping");
  vertex
    .add(state, "wobble", 0, 0.1)
    .name("wobble amount")
    .onChange((v: number) => {
      s.wobbleAmp.value.setScalar(v);
    });
  vertex.add(psx, "wobbleHoldFps", 1, 60, 1).name("wobble hold fps");

  const post = gui.addFolder("Post FX");
  post.add(u.uBloom, "value", 0, 1.5).name("bloom");
  post.add(u.uBloomThreshold, "value", 0, 1).name("bloom threshold");
  post.add(u.uContrast, "value", 0.5, 1.6).name("contrast");
  post.add(u.uSaturation, "value", 0, 2).name("saturation");

  const fog = gui.addFolder("Fog & Light");
  fog.add(s.fogNear, "value", 0, 100).name("fog near");
  fog.add(s.fogFar, "value", 1, 400).name("fog far");
  fog
    .addColor({ c: `#${s.fogColor.value.getHexString()}` }, "c")
    .name("fog color")
    .onChange((c: string) => s.fogColor.value.set(c));

  if (toggleKey) {
    window.addEventListener("keydown", (e) => {
      const hidden = (gui as unknown as { _hidden: boolean })._hidden;
      if (e.key === toggleKey) {
        gui.show(hidden);
      }
    });
  }

  return gui;
}
