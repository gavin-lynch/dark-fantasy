// glTF authoring helpers (D5): name flags, slot renames, draw flags.
import * as THREE from "three";
import type { PSXMaterialOptions } from "../core/shared.ts";

// the blend token, if a name carries one (at most one: half, add, sub)
export function blendFlag(toks: Set<string>): "half" | "add" | "sub" | null {
  for (const b of ["half", "add", "sub"] as const) {
    if (toks.has(b)) {
      return b;
    }
  }
  return null;
}

// authored glTF slots back to the names the chunks read. Every TEXCOORD
// rides as a VEC2 — Blender's importer assumes exactly that and crashes
// on vec4 (io_scene_gltf2 concatenates uv arrays by row), and a format
// the DCC toolchain cannot open is not an interchange format. So the tile
// window ships split — offset in TEXCOORD_1, size in TEXCOORD_2 — and is
// stitched back here; the fade group index rides TEXCOORD_2's successor,
// padded, because the spec gives texture coordinates no scalar form.
export function renameAuthoredSlots(g: THREE.BufferGeometry): void {
  const off = g.getAttribute("uv1");
  const size = g.getAttribute("uv2");
  if (off && size && off.itemSize === 2 && size.itemSize === 2) {
    const n = off.count;
    const four = new Float32Array(n * 4);
    for (let i = 0; i < n; i += 1) {
      four[i * 4] = off.getX(i);
      four[i * 4 + 1] = off.getY(i);
      four[i * 4 + 2] = size.getX(i);
      four[i * 4 + 3] = size.getY(i);
    }
    g.setAttribute("tile", new THREE.BufferAttribute(four, 4));
    g.deleteAttribute("uv1");
    g.deleteAttribute("uv2");
  }
  const f = g.getAttribute("uv3");
  if (f && f.itemSize === 2) {
    const one = new Float32Array(f.count);
    for (let i = 0; i < f.count; i += 1) {
      one[i] = f.getX(i);
    }
    g.setAttribute("fade", new THREE.BufferAttribute(one, 1));
    g.deleteAttribute("uv3");
  }
}

/** The game's per-material draw flags: a decal polygon-offsets into the
 * wall it decorates, and the depth test/write opt-outs. Pure GL state —
 * no shader chunk involved, so they compose with any feature set. */
export function applyDrawFlags(
  m: THREE.Material,
  { decal, depthTest, depthWrite }: PSXMaterialOptions
): void {
  if (decal) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -8 * (typeof decal === "number" ? decal : 1);
  }
  if (depthTest === false) {
    m.depthTest = false;
  }
  if (depthWrite === false) {
    m.depthWrite = false;
  }
}
