// The context's shared state: the uniform objects every material minted
// through one context holds by reference, so one write reaches them all
// (docs D1: this state hangs off the instance, never the module).
import * as THREE from "three";
import { uniform } from "../compose/tsl/nodes.ts";
import type { PSXSharedUniforms } from "../core/shared.ts";
import type { Look } from "../presets/looks.ts";

/** A fresh shared-uniform table for one context. On "tsl" the numeric
 * entries are uniform nodes (a UniformNode IS a { value } box), so the
 * host's per-frame writes land on the node the material graph reads. */
export function createSharedUniforms(
  width: number,
  height: number,
  look: Look,
  backend: "gl" | "tsl"
): PSXSharedUniforms {
  const shared: PSXSharedUniforms = {
    resolution: { value: new THREE.Vector2(width, height) },
    time: { value: 0 },
    wobbleTime: { value: 0 },
    // the look's picture knobs: snap and affine are the runtime 1/0 the
    // shaders branch on; the wobble amp is the hold-frame crackle
    wobbleAmp: { value: new THREE.Vector3(...look.wobble.amp) },
    jitter: { value: look.snap ? 1 : 0 },
    ambient: { value: new THREE.Color(0x40_40_50) },
    lightColor: { value: new THREE.Color(0xff_ff_ff) },
    lightDir: { value: new THREE.Vector3(-0.5, -1, -0.3).normalize() },
    pointPos: { value: new THREE.Vector3() },
    pointColor: { value: new THREE.Color(0xff_c3_6a) },
    pointRange: { value: 0 },
    fogColor: { value: new THREE.Color(0x00_00_00) },
    fogNear: { value: 4 },
    fogFar: { value: 24 },
    // (share of the near fog, tail start, tail end): with no tail the
    // near band carries everything, which is the plain three-psx fog
    fogTail: { value: new THREE.Vector3(1, 1000, 2000) },
    gteDirs: {
      value: [
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, 1, 0),
      ],
    },
    gteCols: {
      value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    },
    sunK: { value: 1 },
    affine: { value: look.affine ? 1 : 0 },
    fade: { value: new Array<number>(24).fill(0) },
  };
  if (backend === "tsl") {
    // live numeric shared state: a UniformNode IS a { value } box, so
    // handing out nodes for the number entries lets the game's
    // per-frame writes (uniforms.uTime.value = t, the input snap/affine
    // toggles) land on the node the material graph reads. Object and
    // array entries need nothing: the bindings hold the same objects
    // and the game mutates them in place.
    const num = (v: number): { value: number } =>
      uniform(v, "float") as unknown as { value: number };
    shared.time = num(0);
    shared.wobbleTime = num(0);
    shared.jitter = num(look.snap ? 1 : 0);
    shared.pointRange = num(0);
    shared.fogNear = num(4);
    shared.fogFar = num(24);
    shared.sunK = num(1);
    shared.affine = num(look.affine ? 1 : 0);
  }
  return shared;
}

/** the context-wide uniforms, handed out by reference: one context update
 * reaches every material at once (entries whose chunk is compiled out are
 * simply unused — three drops them at link) */
export function contextUniforms(
  shared: PSXSharedUniforms
): Record<string, THREE.IUniform> {
  return {
    uTime: shared.time,
    uResolution: shared.resolution,
    uJitter: shared.jitter,
    uWobbleAmp: shared.wobbleAmp,
    uWobbleTime: shared.wobbleTime,
    uAmbient: shared.ambient,
    uLightColor: shared.lightColor,
    uLightDir: shared.lightDir,
    uPointPos: shared.pointPos,
    uPointColor: shared.pointColor,
    uPointRange: shared.pointRange,
    uFogColor: shared.fogColor,
    uFogNear: shared.fogNear,
    uFogFar: shared.fogFar,
    uFogTail: shared.fogTail,
    // the GTE path's state (harmless when the chunk is compiled out)
    uGteDir: shared.gteDirs,
    uGteCol: shared.gteCols,
    uFade: shared.fade,
  };
}
