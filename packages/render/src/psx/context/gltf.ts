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

// the names the chunks read out to the authored glTF slots: the bakes' half of
// the round trip renameAuthoredSlots (below) undoes on load
export function toAuthoredSlots(geometry: THREE.BufferGeometry): void {
  const t = geometry.getAttribute("tile");
  if (t) {
    const n = t.count;
    const o2 = new Float32Array(n * 2);
    const s2 = new Float32Array(n * 2);
    for (let i = 0; i < n; i += 1) {
      o2[i * 2] = t.getX(i);
      o2[i * 2 + 1] = t.getY(i);
      s2[i * 2] = t.getZ(i);
      s2[i * 2 + 1] = t.getW(i);
    }
    geometry.setAttribute("uv1", new THREE.BufferAttribute(o2, 2));
    geometry.setAttribute("uv2", new THREE.BufferAttribute(s2, 2));
    geometry.deleteAttribute("tile");
  }
  const f = geometry.getAttribute("fade");
  if (f) {
    const two = new Float32Array(f.count * 2);
    for (let i = 0; i < f.count; i += 1) {
      two[i * 2] = f.getX(i);
    }
    geometry.setAttribute("uv3", new THREE.BufferAttribute(two, 2));
    geometry.deleteAttribute("fade");
  }
}

// authored glTF slots back to the names the chunks read. Every TEXCOORD
// rides as a VEC2 — Blender's importer assumes exactly that and crashes
// on vec4 (io_scene_gltf2 concatenates uv arrays by row), and a format
// the DCC toolchain cannot open is not an interchange format. So the tile
// window ships split — offset in TEXCOORD_1, size in TEXCOORD_2 — and is
// stitched back here; the fade group index rides TEXCOORD_2's successor,
// padded, because the spec gives texture coordinates no scalar form.
export function renameAuthoredSlots(geometry: THREE.BufferGeometry): void {
  const off = geometry.getAttribute("uv1");
  const size = geometry.getAttribute("uv2");
  if (off && size && off.itemSize === 2 && size.itemSize === 2) {
    const { count } = off;
    const four = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      four[i * 4] = off.getX(i);
      four[i * 4 + 1] = off.getY(i);
      four[i * 4 + 2] = size.getX(i);
      four[i * 4 + 3] = size.getY(i);
    }
    geometry.setAttribute("tile", new THREE.BufferAttribute(four, 4));
    geometry.deleteAttribute("uv1");
    geometry.deleteAttribute("uv2");
  }
  const fadeAttr = geometry.getAttribute("uv3");
  if (fadeAttr && fadeAttr.itemSize === 2) {
    const one = new Float32Array(fadeAttr.count);
    for (let i = 0; i < fadeAttr.count; i += 1) {
      one[i] = fadeAttr.getX(i);
    }
    geometry.setAttribute("fade", new THREE.BufferAttribute(one, 1));
    geometry.deleteAttribute("uv3");
  }
}

/** The game's per-material draw flags: a decal polygon-offsets into the
 * wall it decorates, and the depth test/write opt-outs. Pure GL state —
 * no shader chunk involved, so they compose with any feature set. */
export function applyDrawFlags(
  material: THREE.Material,
  { decal, depthTest, depthWrite }: PSXMaterialOptions
): void {
  if (decal) {
    material.polygonOffset = true;
    material.polygonOffsetFactor = -2;
    material.polygonOffsetUnits = -8 * (typeof decal === "number" ? decal : 1);
  }
  if (depthTest === false) {
    material.depthTest = false;
  }
  if (depthWrite === false) {
    material.depthWrite = false;
  }
}
