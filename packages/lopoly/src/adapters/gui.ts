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
  const { uniforms } = psx.blitMaterial;
  const { shared } = psx;

  const state = {
    resolution:
      Object.keys(RESOLUTION_PRESETS).find((key) => {
        const [w, h] = RESOLUTION_PRESETS[key];
        return (
          w === shared.resolution.value.x && h === shared.resolution.value.y
        );
      }) ?? "320x240",
    colorDepth:
      Object.keys(COLOR_DEPTHS).find(
        (key) => 2 ** COLOR_DEPTHS[key] - 1 === uniforms.uColorLevels.value
      ) ?? "15-bit (PS1)",
    ditherMode:
      Object.keys(DITHER_MODES).find(
        (key) =>
          DITHER_MODES[key as keyof typeof DITHER_MODES] ===
          uniforms.uDitherMode.value
      ) ?? "Bayer 4x4",
    wobble: shared.wobbleAmp.value.x,
  };

  const render = gui.addFolder("Render Presets");
  render
    .add(state, "resolution", Object.keys(RESOLUTION_PRESETS))
    .onChange((preset: string) => {
      const [w, h] = RESOLUTION_PRESETS[preset];
      psx.setResolution(w, h);
    });
  render
    .add(state, "colorDepth", Object.keys(COLOR_DEPTHS))
    .name("color depth")
    .onChange((depth: string) => {
      psx.setColorBits(COLOR_DEPTHS[depth]);
    });
  render.add(psx, "scaleMode", SCALE_MODES).name("upscale");

  const dither = gui.addFolder("Color Dithering");
  dither
    .add(state, "ditherMode", Object.keys(DITHER_MODES))
    .name("algorithm")
    .onChange((mode: string) => {
      uniforms.uDitherMode.value =
        DITHER_MODES[mode as keyof typeof DITHER_MODES];
    });
  dither.add(uniforms.uDither, "value", 0, 2).name("strength");
  dither.add(uniforms.uDitherScale, "value", 1, 8, 1).name("scale");

  const vertex = gui.addFolder("Vertex FX");
  vertex.add(shared.jitter, "value", 0, 1).name("screen snapping");
  vertex
    .add(state, "wobble", 0, 0.1)
    .name("wobble amount")
    .onChange((v: number) => {
      shared.wobbleAmp.value.setScalar(v);
    });
  vertex.add(psx, "wobbleHoldFps", 1, 60, 1).name("wobble hold fps");

  const post = gui.addFolder("Post FX");
  post.add(uniforms.uBloom, "value", 0, 1.5).name("bloom");
  post.add(uniforms.uBloomThreshold, "value", 0, 1).name("bloom threshold");
  post.add(uniforms.uContrast, "value", 0.5, 1.6).name("contrast");
  post.add(uniforms.uSaturation, "value", 0, 2).name("saturation");

  const fog = gui.addFolder("Fog & Light");
  fog.add(shared.fogNear, "value", 0, 100).name("fog near");
  fog.add(shared.fogFar, "value", 1, 400).name("fog far");
  fog
    .addColor({ c: `#${shared.fogColor.value.getHexString()}` }, "c")
    .name("fog color")
    .onChange((hex: string) => shared.fogColor.value.set(hex));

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
