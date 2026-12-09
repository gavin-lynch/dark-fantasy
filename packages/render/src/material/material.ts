import "../color.ts";
import * as THREE from "three";
import { psxContext } from "./context.ts";

// One material for every surface.
//  mode: 'lit' (GTE lights, default), 'prelit' (vertex colours are the light), 'unlit'
//  blend: null | 'half' (B/2 + F/2) | 'add' (B + F) | 'sub' (B - F)
export interface MatOpts {
  color?: THREE.ColorRepresentation;
  intensity?: number;
  unlit?: boolean;
  mode?: "lit" | "prelit" | "unlit";
  blend?: "half" | "add" | "sub" | null;
  opacity?: number | null;
  additive?: boolean;
  map?: THREE.Texture | null;
  amb?: number;
  sunK?: { value: number };
  fog?: boolean;
  uvOff?: THREE.Vector2;
  decal?: boolean | number;
  alphaTest?: number;
  wave?: number;
  scroll?: [number, number];
  affine?: boolean;
  tiled?: boolean;
  fade?: boolean;
  side?: THREE.Side;
  vertexColors?: boolean;
  depthTest?: boolean;
  depthWrite?: boolean;
}

function matMode(opts: MatOpts) {
  if (opts.unlit || opts.mode === "unlit") {
    return 2;
  }
  return opts.mode === "prelit" ? 0 : 1;
}

function matBlend(opts: MatOpts) {
  const blend = opts.blend ?? null;
  if (blend !== null) {
    return blend;
  }
  if (opts.opacity !== null && opts.opacity !== undefined && opts.opacity < 1) {
    return "half";
  }
  return opts.additive ? "add" : blend;
}

export function mat(opts: MatOpts = {}) {
  const mode = matMode(opts);
  const blend = matBlend(opts);
  const col = new THREE.Color(opts.color ?? "#ffffff");
  const intensity = opts.intensity ?? 1;
  // the game's own model: affineLight + the uniform cutout (the game has
  // no fixed 0.3 path); its textures arrive pre-authored, so no filtering
  const base = psxContext().material({
    map: opts.map ?? null,
    filter: false,
    color: new THREE.Color(
      col.r * intensity,
      col.g * intensity,
      col.b * intensity
    ),
    unlit: mode === 2,
    prelit: mode === 0,
    vertexColors: !!opts.vertexColors,
    noFog: opts.fog === false,
    blend,
    amb: opts.amb ?? 0,
    sunK: opts.sunK ?? { value: 1 },
    scroll: opts.scroll ?? [0, 0],
    wave: opts.wave ?? 0,
    alphaTest: opts.alphaTest ?? 0.5,
    fade: !!opts.fade,
    tile: !!opts.tiled,
    affine: opts.affine,
    decal: opts.decal,
    depthTest: opts.depthTest,
    depthWrite: opts.depthWrite,
    features: { affineLight: true },
  });
  const material = Object.assign(base, {
    /** the texture it was minted with, whichever backend holds it */
    texture: opts.map ?? null,
    setColor(color: THREE.ColorRepresentation, scale = 1) {
      const parsed = new THREE.Color(color);
      base.uniforms.uColor.value.set(
        parsed.r * scale,
        parsed.g * scale,
        parsed.b * scale
      );
    },
  });
  material.side = opts.side ?? THREE.FrontSide;
  // keep the options the material was minted with: the level export
  // (tools/bake-level.ts) files them in the glb's material extras, and
  // loading one back rebuilds the very same material — the lossless
  // channel for the game's own authored content (name flags stay the
  // convention for DCC files, see lopoly's applyToGLTF)
  material.userData.psx = { ...opts, map: undefined };
  return material;
}
/** the game's material, as mat() mints it */
export type Mat = ReturnType<typeof mat>;
/** a mesh wearing one */
export type MatMesh = THREE.Mesh<THREE.BufferGeometry, Mat>;
