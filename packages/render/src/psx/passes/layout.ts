// The frame's geometry: where the picture sits in the output box, and the half-size glow targets. Pure sizing, kept
// apart from PSXFrame's pass scheduling so it can be tested without a renderer.
import * as THREE from "three";
import type { FrameView } from "./graph.ts";

/**
 * The output box (device pixels) and where the 4:3 picture sits inside it: the largest 4:3 that fits, centred
 * (black bars, like a 4:3 TV); held upright with `tall` set it grows taller toward that height:width, centred in
 * what `reserve` keeps clear. y counts up from the bottom, as GL's viewport does.
 */
export function fitView(
  outW: number,
  outH: number,
  tall: number,
  reserve: (() => { top: number; bottom: number }) | null
): FrameView {
  let viewW = outW;
  let viewH = Math.round((outW * 3) / 4);
  if (viewH > outH) {
    viewH = outH;
    viewW = Math.round((outH * 4) / 3);
  }
  let y = Math.floor((outH - viewH) / 2);
  if (tall && outH > outW) {
    const reserved = reserve?.() || { top: 0, bottom: 0 };
    const room = outH - Math.round(reserved.top) - Math.round(reserved.bottom);
    if (room > viewH) {
      viewH = Math.min(room, Math.round(outW * tall));
      viewW = outW;
      y = Math.round(reserved.bottom) + Math.floor((room - viewH) / 2);
    }
  }
  return { x: Math.floor((outW - viewW) / 2), y, w: viewW, h: viewH };
}

/** a glow target: half the internal picture, linear, no depth */
export function glowTarget(size: THREE.Vector2): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(size.x, size.y, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
    colorSpace: THREE.NoColorSpace,
  });
}
