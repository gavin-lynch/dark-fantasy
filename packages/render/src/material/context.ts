// The shared PSX context behind every material: minted lazily (on first
// use, so headless imports never touch a renderer), on the GPU backend the
// page asked for, and the scene-wide state it owns: GTE lights, fog and the
// hardware feature switches.
import "../color.ts";
import type * as THREE from "three";
import { PSXContext, RES } from "./psx.ts";
import type { ContextFeatureName, ContextFeatures } from "./psx.ts";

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

/** the one PSXContext every material, uniform and frame shares, minted on first use */
export function psxContext(): PSXContext {
  if (!ctx) {
    ctx = new PSXContext({ width: RES.x, height: RES.y, backend: backend() });
  }
  return ctx;
}

// lights: directions point toward the light
export function setLight(
  slot: number,
  dir: THREE.Vector3,
  color: THREE.ColorRepresentation,
  intensity = 1
) {
  psxContext().setGteLight(slot, dir, color, intensity);
}
export function setAmbient(color: THREE.ColorRepresentation, intensity = 1) {
  psxContext().setGteAmbient(color, intensity);
}
// fog: a near depth cue (near..far), and optionally a long thin tail beyond it ({ a, near, far }: the near fog only
// reaches a, the rest builds slowly out to the tail's end), so distant hills and mountains fade in layers
export function setFog(
  color: THREE.ColorRepresentation,
  near: number,
  far: number,
  tail: { a: number; near: number; far: number } | null = null
) {
  psxContext().setFog(color, near, far, tail);
}

/** D6: game UI maps onto context switches; do not poke uniforms.uSnap / uniforms.uAffine. */
export function setFeature(name: ContextFeatureName, value: boolean) {
  return psxContext().setFeature(name, value);
}
export function features(): ContextFeatures {
  return psxContext().features();
}
