// The material contract both backends assemble from: the shared-state
// record (one per PSXContext) and the per-material options, plus the
// sugar→features derivation. A leaf module (no cycle: context.ts and
// compose/tsl/material.ts both stand on it, neither on the other's types).
import type * as THREE from "three";
import type { Features } from "./features.ts";

/** Per-instance uniforms shared by every material created from one context. */
export interface PSXSharedUniforms {
  resolution: { value: THREE.Vector2 };
  time: { value: number };
  wobbleTime: { value: number };
  wobbleAmp: { value: THREE.Vector3 };
  jitter: { value: number };
  ambient: { value: THREE.Color };
  lightColor: { value: THREE.Color };
  lightDir: { value: THREE.Vector3 };
  pointPos: { value: THREE.Vector3 };
  pointColor: { value: THREE.Color };
  pointRange: { value: number };
  fogColor: { value: THREE.Color };
  fogNear: { value: number };
  fogFar: { value: number };
  fogTail: { value: THREE.Vector3 };
  /** the GTE model's three directionals (slot 0 is the sun, scaled by
   * sunK); directions point toward the light, the hardware's convention */
  gteDirs: { value: THREE.Vector3[] };
  gteCols: { value: THREE.Vector3[] };
  sunK: { value: number };
  /** the game's runtime affine switch (uniforms.uAffine): 1 = the GTE's warped
   * uv, 0 = perspective-correct — both live in the compiled shader */
  affine: { value: number };
  /** one level per fade group (0..23): 0 solid .. 1 fully dissolved */
  fade: { value: number[] };
}

export interface PSXMaterialOptions {
  /** Texture; forced to nearest filtering, repeat wrap, no color-space decode. */
  map?: THREE.Texture | null;
  color?: THREE.ColorRepresentation;
  /** Skip gouraud lighting (signs, sky, baked-bright surfaces). */
  unlit?: boolean;
  /** Skip fog (sky domes, painted backdrops). */
  noFog?: boolean;
  /** < 1 enables transparency. */
  opacity?: number;
  /** UV scroll speed [u, v] per second (water, rain). */
  scroll?: [number, number];
  /** World-space sway amplitude in units (water, grass); needs
   * `features.wave`. */
  wave?: number;
  /** Render both faces (cutout foliage, flags). */
  doubleSide?: boolean;
  /**
   * PS1 semi-transparency, ported from the game's hardware model:
   * 'half' = B/2+F/2, 'add' = B+F, 'sub' = B-F. Implies transparent with
   * no depth write; 'add'/'sub' fog toward black (nothing to haze against).
   */
  blend?: "half" | "add" | "sub" | null;
  /** GTE per-material ambient floor: the darkest a lit surface may go. */
  amb?: number;
  /** The game model's prelit mode: vertex colours *are* the light (level
   * geometry baked in the DCC tool). Needs `features.affineLight`. */
  prelit?: boolean;
  /** Ship a vertex-colour attribute without prelit mode (tinted meshes). */
  vertexColors?: boolean;
  /** This surface participates in the occlusion fade: it needs a `fade`
   * attribute (the group index per face) and `features.fade`. */
  fade?: boolean;
  /** This surface windows its uv into an atlas tile: it needs a `tile`
   * attribute vec4 (offset, size) per face. Implies `features.tile`
   * (and affine uv, which the tile chunk itself forces on). */
  tile?: boolean;
  /** Use the uniform cutout threshold instead of three-psx's fixed 0.3
   * (the game's "colour 0 is see-through", authored per material). */
  alphaTest?: number;
  /** The game's per-material sun: a live { value } the day/night cycle
   * drives, for materials that track it; default is the shared sunK. */
  sunK?: { value: number };
  /** false: this material samples perspective-correct even under the
   * game model (the game's per-material affine opt-out). */
  affine?: boolean;
  /** false: trust the texture's own filtering (the game authors CLUT
   * pages with ClampToEdge skies and hand-set nearest; default true
   * forces the PS1's nearest+repeat). */
  filter?: boolean;
  /** Per-material uv offset [u, v], added under the scroll term. Given, it
   * switches on the uvOff chunk; mutate `uniforms.uUvOff.value` per frame. */
  uvOff?: [number, number];
  /** The game's decal flag: polygon-offsets the face into the wall it
   * decorates (no z-fight at the low-res depth buffer). `true` = the
   * game's full offset, a number scales it (thicker surfaces sink deeper). */
  decal?: boolean | number;
  /** Skip the depth test entirely (the game's always-on-top HUD decals,
   * paired with renderOrder). */
  depthTest?: boolean;
  /** Skip the depth write (transient things that must not occlude). */
  depthWrite?: boolean;
  /** Compile the material without features (defaults: all of them). */
  features?: Partial<Features>;
}

/** Which gated chunks the sugar options switch on. An explicit `features`
 * entry is merged last, so callers can always turn a chunk on or off.
 * Exported for the TSL backend (compose/tsl/material.ts): the same sugar must
 * derive the same feature set both backends assemble from. */
export function deriveFeatures({
  blend,
  wave,
  fade,
  tile,
  alphaTest,
  uvOff,
  features,
}: PSXMaterialOptions): Partial<Features> {
  return {
    ...(blend ? { blend: true } : {}),
    ...(wave === undefined || wave <= 0 ? {} : { wave: true }),
    ...(fade ? { fade: true } : {}),
    ...(tile ? { tile: true } : {}),
    ...(alphaTest === undefined ? {} : { alphaTest: true }),
    ...(uvOff === undefined ? {} : { uvOff: true }),
    ...features,
  };
}
