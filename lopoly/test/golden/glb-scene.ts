// The pair-five geometry: four authored meshes that cover every half of the
// applyToGLTF convention — an unlit textured box, a prelit (vertex-colour
// baked) wall, a tile-window plane, and a fade-group half-blend ghost. The
// code-built oracle (golden page glbcode) materials them explicitly;
// tools/bake-gltf.ts exports the same geometries to glbpair.glb with the
// flags in the MATERIAL names, and the subject page (glbload) recovers the
// look through applyToGLTF alone. If the two pictures agree byte for byte,
// the file format carried everything the convention promises.
import * as THREE from "three";

export interface Authored {
  /** the material name carrying the flags (the glb's only flag channel) */
  name: string;
  geometry: THREE.BufferGeometry;
  position: [number, number, number];
  rotation?: [number, number, number];
}

// the pair-five texture: a deterministic 64×64 swatch page, PSX sampler
// contract on (raw texels, point sampling). The golden oracle binds it
// explicitly; tools/bake-gltf.ts embeds the very same canvas into the glb,
// so the file's map (which applyToGLTF lets win) must recover it pixel for
// pixel — the round trip covers base-colour textures, not just attributes.
export function pageTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  if (g === null) {
    throw new Error("pageTex: no 2d context");
  }
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      g.fillStyle = (x * 3 + y * 5) % 7 < 3 ? "#8a6f4a" : "#5c7a4a";
      g.fillRect(x * 8, y * 8, 8, 8);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// a deterministic light bake: colours as a smooth function of position,
// the way a DCC-tool vertex paint would land
function bakeColors(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 1) {
    c[i * 3] = 0.75 + 0.2 * Math.sin(p.getX(i) * 0.7);
    c[i * 3 + 1] = 0.7 + 0.15 * Math.cos(p.getY(i) * 0.9);
    c[i * 3 + 2] = 0.55;
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}

// the tile window: offset + size, the same rect on every vertex (per-face
// windows are what the attribute is for; one rect proves the channel)
function tileRect(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.attributes.position.count;
  const t = new Float32Array(n * 4);
  for (let i = 0; i < n; i += 1) {
    t[i * 4] = 0.25;
    t[i * 4 + 1] = 0.25;
    t[i * 4 + 2] = 0.5;
    t[i * 4 + 3] = 0.5;
  }
  g.setAttribute("tile", new THREE.BufferAttribute(t, 4));
  return g;
}

// the fade group index per face (the box is non-indexed: whole faces)
function fadeGroup(
  g: THREE.BufferGeometry,
  group: number
): THREE.BufferGeometry {
  const n = g.attributes.position.count;
  g.setAttribute(
    "fade",
    new THREE.BufferAttribute(new Float32Array(n).fill(group), 1)
  );
  return g;
}

export function authored(): Authored[] {
  return [
    {
      name: "keep_unlit",
      geometry: new THREE.BoxGeometry(4, 3, 3),
      position: [0, 1.5, -6],
    },
    {
      name: "wall_prelit",
      geometry: bakeColors(new THREE.PlaneGeometry(8, 5, 2, 1)),
      position: [-6, 2.5, -1],
      rotation: [0, Math.PI / 2.5, 0],
    },
    {
      name: "window_tile",
      geometry: tileRect(new THREE.PlaneGeometry(4, 4)),
      position: [5.5, 2.2, -2],
      rotation: [0, -Math.PI / 3, 0],
    },
    {
      name: "ghost_fade_half",
      geometry: fadeGroup(new THREE.BoxGeometry(2, 2, 2).toNonIndexed(), 1),
      position: [2, 1.4, 2],
    },
  ];
}
