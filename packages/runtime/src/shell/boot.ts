// Boot: what every title does before its world exists. Rapier's WebAssembly
// is loaded, the page's canvas gets the PSX frame in the title's look, and
// there is a scene and a camera to fill. ready() fades the page's loading
// card once the first frame is drawn (safe to call every frame).

import * as THREE from "three";
import { Frame } from "@df/render/material/frame.ts";
import type { Look } from "@df/render/material/psx.ts";
import { initPhysics } from "@df/sim/rapier.ts";

export interface BootOpts {
  /** the title's look (CRT, fog shape); absent, the frame's default */
  look?: Look;
  /** the canvas, by selector (default "#c") */
  canvas?: string;
  /** the loading card, by selector (default "#boot") */
  loading?: string;
  /** the camera's far plane (default 1600) */
  far?: number;
}

export async function boot(opts: BootOpts = {}) {
  await initPhysics();
  const canvas = document.querySelector<HTMLCanvasElement>(opts.canvas ?? "#c");
  if (!canvas) {
    throw new Error(`boot: the page has no ${opts.canvas ?? "#c"} canvas`);
  }
  const frame = new Frame(canvas, opts.look);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, 4 / 3, 0.15, opts.far ?? 1600);
  let loading = document.querySelector<HTMLElement>(opts.loading ?? "#boot");
  const ready = () => {
    if (!loading) {
      return;
    }
    const card = loading;
    card.style.opacity = "0";
    setTimeout(() => card.remove(), 400);
    loading = null;
  };
  return { canvas, frame, scene, camera, ready };
}
